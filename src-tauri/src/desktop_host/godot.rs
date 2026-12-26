use super::{language, select_path, AppHandle, Path, PathBuf, Result, WebviewWindow};

pub(super) struct Project {
    pub file: PathBuf,
    pub tool: PathBuf,
    pub name: String,
}

// Only a native dialog or the local host can grant a path. Opening this
// view never registers the folder, creates .viento or acquires a World lock.
pub(super) async fn choose(app: &AppHandle, window: WebviewWindow) -> Result<Option<Project>> {
    if !cfg!(target_os = "linux") {
        return Err("Godot preview requires Linux.".into());
    }
    let lang = language(app);
    let parent = window.clone();
    let Some(file) = select_path(app, move || {
        rfd::AsyncFileDialog::new()
            .set_parent(&parent)
            .set_title(lang.text(
                "选择 project.godot",
                "Choose project.godot",
                "project.godot を選択",
            ))
            .add_filter("Godot", &["godot"])
            .pick_file()
    })
    .await?
    else {
        return Ok(None);
    };
    let valid = file.file_name().is_some_and(|name| name == "project.godot")
        && file.symlink_metadata().is_ok_and(|info| info.is_file());
    if !valid {
        return Err(lang
            .text(
                "请选择工程根目录中的 project.godot。",
                "Choose project.godot in the project folder.",
                "プロジェクトの project.godot を選択してください。",
            )
            .into());
    }
    let name = file
        .parent()
        .and_then(Path::file_name)
        .and_then(|part| part.to_str())
        .unwrap_or("Godot")
        .to_owned();
    let tool = match std::env::var_os("VIENTO_GODOT_BIN").map(PathBuf::from) {
        Some(path) if path.is_absolute() && path.is_file() => path,
        _ => {
            let selected = select_path(app, move || {
                rfd::AsyncFileDialog::new()
                    .set_parent(&window)
                    .set_title(lang.text(
                        "选择可信的 Godot 4 可执行文件（取消则仅查看）",
                        "Choose a trusted Godot 4 executable or cancel to browse only",
                        "信頼できる Godot 4 実行ファイルを選択（キャンセルで閲覧のみ）",
                    ))
                    .pick_file()
            })
            .await?;
            selected.unwrap_or_default()
        }
    };
    Ok(Some(Project { file, tool, name }))
}
