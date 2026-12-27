//! A Linux-only, in-memory handoff. The scoped directory contains only Unix
//! socket names. The sidecar validates the slot and generates the bytes.
use super::{Content, PreparedExport};
use crate::workspace::Result;
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::{Read, Write},
    os::unix::{fs::PermissionsExt, net::UnixStream},
    path::Path,
    sync::Arc,
    time::Duration,
};
use tempfile::TempDir;
use uuid::Uuid;

const MAX_BYTES: u64 = 72 * 1024;
const INVALID: &str = "Invalid playtest save handoff.";

pub fn session_directory() -> Option<Arc<TempDir>> {
    tempfile::Builder::new()
        .prefix("viento-")
        .permissions(fs::Permissions::from_mode(0o700))
        .tempdir()
        .ok()
        .map(Arc::new)
}

// No filename, directory or socket address is supplied by the webview.
// Bound both the lifetime and the size before displaying a native picker.
pub fn receive(
    session: &TempDir,
    root: &Path,
    preview_data: &Path,
    request: &str,
    revision: &str,
    file_name: &str,
) -> Result<PreparedExport> {
    if Uuid::parse_str(request).map(|v| v.to_string()).as_deref() != Ok(request) {
        return Err(INVALID.into());
    }
    let path = session.path().join(&request[..12]);
    let mut stream = UnixStream::connect(path).map_err(|_| INVALID)?;
    let timeout = Some(Duration::from_secs(5));
    stream.set_read_timeout(timeout).map_err(|_| INVALID)?;
    stream.set_write_timeout(timeout).map_err(|_| INVALID)?;
    stream.write_all(request.as_bytes()).map_err(|_| INVALID)?;
    let mut bytes = Vec::new();
    stream
        .take(MAX_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|_| INVALID)?;
    validate(&bytes, revision, file_name)?;
    Ok(PreparedExport {
        root: root.canonicalize().map_err(|_| INVALID)?,
        content: Content::Progress {
            bytes,
            protected: preview_data.canonicalize().map_err(|_| INVALID)?,
        },
    })
}

fn validate(bytes: &[u8], revision: &str, name: &str) -> Result<()> {
    if bytes.len() as u64 > MAX_BYTES
        || bytes.is_empty()
        || format!("sha256:{:x}", Sha256::digest(bytes)) != revision
    {
        return Err(INVALID.into());
    }
    let doc: serde_json::Value = serde_json::from_slice(bytes).map_err(|_| INVALID)?;
    let slot = doc["profile"]["slotId"].as_str().ok_or(INVALID)?;
    if doc["format"] != "viento-game-progress-transfer"
        || doc["schemaVersion"] != 1
        || slot.len() > 32
        || !slot.starts_with(|ch: char| ch.is_ascii_lowercase())
        || !slot
            .bytes()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'-')
        || name != format!("viento-{slot}-{}.viento-progress.json", &revision[7..19])
    {
        return Err(INVALID.into());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::export::save_prepared_export;
    use std::os::unix::{fs::symlink, net::UnixListener};

    fn transfer(slot: &str) -> (Vec<u8>, String, String) {
        let bytes = (serde_json::json!({
            "format": "viento-game-progress-transfer",
            "schemaVersion": 1, "profile": { "slotId": slot },
            "entries": [{"key": "title","value": "星空🌠"}]
        })
        .to_string()
            + "\n")
            .into_bytes();
        let digest = format!("sha256:{:x}", Sha256::digest(&bytes));
        let name = format!("viento-{slot}-{}.viento-progress.json", &digest[7..19]);
        (bytes, digest, name)
    }

    #[test]
    fn accepts_only_the_expected_file_name_size_and_digest() {
        let (bytes, revision, name) = transfer("level-1");
        validate(&bytes, &revision, &name).unwrap();
        assert!(validate(&bytes[..bytes.len() - 1], &revision, &name).is_err());
        assert!(validate(&bytes, "short", &name).is_err());
        assert!(validate(&bytes, &revision, "wrong.json").is_err());
        for slot in ["", "../other", "saved.json", "Long", &"x".repeat(33)] {
            let (bad, revision, name) = transfer(slot);
            assert!(validate(&bad, &revision, &name).is_err());
        }
        let mut too_large = bytes;
        too_large.resize(MAX_BYTES as usize + 1, b' ');
        let digest = format!("sha256:{:x}", Sha256::digest(&too_large));
        let name = format!("viento-level-1-{}.viento-progress.json", &digest[7..19]);
        assert!(validate(&too_large, &digest, &name).is_err());
    }

    #[test]
    fn one_bounded_socket_read_owns_the_exact_bytes_until_native_confirmation() {
        let session = session_directory().unwrap();
        assert_eq!(
            fs::metadata(session.path()).unwrap().permissions().mode() & 0o777,
            0o700
        );
        let temp = tempfile::tempdir().unwrap();
        let project = temp.path().join("project");
        let preview = temp.path().join("preview-data");
        fs::create_dir(&project).unwrap();
        fs::create_dir(&preview).unwrap();
        let socket_id = Uuid::new_v4().to_string();
        let socket_path = session.path().join(&socket_id[..12]);
        let listener = UnixListener::bind(&socket_path).unwrap();
        let (expected, revision, name) = transfer("test");
        let sent = expected.clone();
        let request = socket_id.clone();
        let writer = std::thread::spawn(move || {
            let (mut client, _) = listener.accept().unwrap();
            let mut id = [0; 36];
            client.read_exact(&mut id).unwrap();
            assert_eq!(&id, request.as_bytes());
            client.write_all(&sent[..9]).unwrap();
            client.write_all(&sent[9..]).unwrap();
        });
        let export = receive(&session, &project, &preview, &socket_id, &revision, &name).unwrap();
        writer.join().unwrap();
        assert!(receive(&session, &project, &preview, &socket_id, &revision, &name).is_err());
        assert!(receive(&session, &project, &preview, "bad", &revision, &name).is_err());
        drop(session);
        assert!(!socket_path.exists());
        let output = temp.path().join("玩家存档.json");
        fs::write(&output, b"old").unwrap();
        save_prepared_export(export, &output).unwrap();
        assert_eq!(fs::read(output).unwrap(), expected);
        for directory in [project, preview] {
            assert_eq!(fs::read_dir(directory).unwrap().count(), 0);
        }
    }

    #[test]
    fn cancelled_and_forbidden_choices_leave_prior_saves_intact() {
        let temp = tempfile::tempdir().unwrap();
        let root = temp.path().join("project");
        let protected = temp.path().join("preview-data");
        fs::create_dir(&root).unwrap();
        fs::create_dir(&protected).unwrap();
        let indirect = temp.path().join("alias");
        symlink(&protected, &indirect).unwrap();
        let make = || PreparedExport {
            root: root.canonicalize().unwrap(),
            content: Content::Progress {
                bytes: transfer("test").0,
                protected: protected.canonicalize().unwrap(),
            },
        };
        for directory in [&root, &protected, &indirect] {
            let target = directory.join("existing.json");
            fs::write(&target, b"previous").unwrap();
            drop(make());
            assert_eq!(fs::read(&target).unwrap(), b"previous");
            assert!(save_prepared_export(make(), &target).is_err());
            assert_eq!(fs::read(&target).unwrap(), b"previous");
            assert_eq!(fs::read_dir(directory).unwrap().count(), 1);
        }
    }
}
