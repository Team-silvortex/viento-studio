//! Saved assembly reviews. Only stable identities, titles and fingerprints
//! cross this boundary. A comparison never grants access to either snapshot.
#![forbid(unsafe_code)]

use crate::{lowercase_uuid as uuid, CoreError, PROTOCOL_VERSION};
use serde::de::{Error, MapAccess, Visitor};
use serde::{Deserialize, Deserializer, Serialize};
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet};
use std::fmt;

const MEMBERS: usize = 32;
const PAGE_ROWS: usize = 16;
const PAGE_BYTES: usize = 4096;

fn invalid() -> CoreError {
    CoreError {
        error_code: "build_scene_changes_invalid",
        message: "Invalid assembly review comparison.",
    }
}

fn invalid_offset() -> CoreError {
    CoreError {
        error_code: "build_scene_offset_invalid",
        message: "Invalid scene comparison offset.",
    }
}

fn digest(s: &str) -> bool {
    s.len() == 64 && s.bytes().all(|c| matches!(c, b'0'..=b'9' | b'a'..=b'f'))
}

fn revision(s: &str) -> bool {
    s.strip_prefix("sha256:").is_some_and(digest)
}

fn title(s: &str) -> bool {
    // Match the author contract (UTF-16 length and ECMAScript trim).
    s.encode_utf16().count() <= 160
        && !s.chars().any(|c| c < ' ')
        && s.chars()
            .any(|c| c == '\u{85}' || (!c.is_whitespace() && c != '\u{feff}'))
}

// The declaration order is the public order of changedInputs. An absent
// optional section differs from a present, even empty, hashed section.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "camelCase")]
enum Area {
    ScenePath,
    Scene,
    Actors,
    Behaviors,
    Resources,
    Audio,
    Animation,
    Physics,
    Camera2d,
    Hud2d,
    Plan,
}

type Inputs = BTreeMap<Area, String>;

fn read_inputs<'de, D: Deserializer<'de>>(d: D) -> Result<Inputs, D::Error> {
    struct Fingerprints;
    impl<'de> Visitor<'de> for Fingerprints {
        type Value = Inputs;
        fn expecting(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
            f.write_str("unique section fingerprints")
        }
        fn visit_map<M: MapAccess<'de>>(self, mut map: M) -> Result<Inputs, M::Error> {
            let mut hashes = Inputs::new();
            while let Some((area, hash)) = map.next_entry::<Area, String>()? {
                if !digest(&hash) || hashes.insert(area, hash).is_some() {
                    return Err(M::Error::custom("Invalid section fingerprint"));
                }
            }
            if [Area::ScenePath, Area::Scene, Area::Plan]
                .iter()
                .any(|k| !hashes.contains_key(k))
            {
                return Err(M::Error::custom("Missing section fingerprint"));
            }
            Ok(hashes)
        }
    }
    d.deserialize_map(Fingerprints)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Member {
    scene_id: String,
    title: String,
    source_revision: String,
    #[serde(deserialize_with = "read_inputs")]
    inputs: Inputs,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Baseline {
    job_id: String,
    backend_id: String,
    target_id: String,
    project_id: String,
    world_id: String,
    assembly_revision: String,
    assembly_path: String,
    entry_scene_id: String,
    #[serde(deserialize_with = "Option::deserialize")]
    input_map: Option<String>,
    scenes: Vec<Member>,
}

impl Baseline {
    fn check(&self) -> Result<(), CoreError> {
        let mut members = BTreeSet::new();
        if !uuid(&self.job_id)
            || self.project_id.is_empty()
            || self.world_id.is_empty()
            || !revision(&self.assembly_revision)
            || !digest(&self.assembly_path)
            || self.input_map.as_deref().is_some_and(|v| !digest(v))
            || self.scenes.len() > MEMBERS
            || self.scenes.iter().any(|m| {
                !uuid(&m.scene_id)
                    || m.scene_id == self.target_id
                    || !title(&m.title)
                    || !revision(&m.source_revision)
                    || !members.insert(&m.scene_id)
            })
            || !members.contains(&self.entry_scene_id)
        {
            return Err(invalid());
        }
        Ok(())
    }
}

#[derive(Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
enum Change {
    Added,
    Removed,
    Source,
    Inputs,
    Unchanged,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
enum InputMapChange {
    Added,
    Removed,
    Changed,
    Unchanged,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Row {
    scene_id: String,
    title: String,
    change: Change,
    #[serde(deserialize_with = "Option::deserialize")]
    previous_index: Option<usize>,
    changed_inputs: Vec<Area>,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Review {
    job_id: String,
    previous_job_id: String,
    backend_id: String,
    target_id: String,
    target_kind: String,
    assembly_changed: bool,
    assembly_moved: bool,
    previous_entry_scene_id: String,
    previous_entry_title: String,
    entry_scene_id: String,
    order_changed: bool,
    input_map_change: InputMapChange,
    scenes: Vec<Row>,
}

// Only relative order among surviving members matters. A new first scene
// shifts every ordinal without changing the order of the others.
fn reordered(rows: &[Row]) -> bool {
    let survivors = rows
        .iter()
        .filter(|r| r.change != Change::Removed)
        .filter_map(|r| r.previous_index);
    !survivors.is_sorted()
}

fn compare(previous: Baseline, current: Baseline) -> Result<Review, CoreError> {
    previous.check()?;
    current.check()?;
    if previous.job_id == current.job_id
        || previous.backend_id != current.backend_id
        || previous.project_id != current.project_id
        || previous.world_id != current.world_id
        || previous.target_id != current.target_id
    {
        return Err(CoreError {
            error_code: "build_scene_changes_unrelated",
            message: "Expected separate reviews of the same project, World, assembly and backend.",
        });
    }
    let previous_entry_title = previous
        .scenes
        .iter()
        .find(|m| m.scene_id == previous.entry_scene_id)
        .ok_or_else(invalid)?
        .title
        .clone();
    let mut prior: BTreeMap<_, _> = previous
        .scenes
        .iter()
        .enumerate()
        .map(|(index, member)| (&member.scene_id, (index, member)))
        .collect();
    let mut scenes = Vec::with_capacity(current.scenes.len());
    for member in current.scenes {
        let mut row = Row {
            scene_id: member.scene_id,
            title: member.title,
            change: Change::Added,
            previous_index: None,
            changed_inputs: Vec::new(),
        };
        if let Some((index, old)) = prior.remove(&row.scene_id) {
            row.previous_index = Some(index);
            let sections: BTreeSet<_> = old
                .inputs
                .keys()
                .chain(member.inputs.keys())
                .copied()
                .collect();
            row.changed_inputs = sections
                .into_iter()
                .filter(|key| old.inputs.get(key) != member.inputs.get(key))
                .collect();
            row.change = if old.source_revision != member.source_revision {
                Change::Source
            } else if !row.changed_inputs.is_empty() {
                Change::Inputs
            } else {
                Change::Unchanged
            };
        }
        scenes.push(row);
    }
    for (index, old) in previous.scenes.iter().enumerate() {
        if prior.contains_key(&old.scene_id) {
            scenes.push(Row {
                scene_id: old.scene_id.clone(),
                title: old.title.clone(),
                change: Change::Removed,
                previous_index: Some(index),
                changed_inputs: Vec::new(),
            });
        }
    }
    let input_map_change = match (previous.input_map, current.input_map) {
        (None, Some(_)) => InputMapChange::Added,
        (Some(_), None) => InputMapChange::Removed,
        (before, after) if before != after => InputMapChange::Changed,
        _ => InputMapChange::Unchanged,
    };
    Ok(Review {
        job_id: current.job_id,
        previous_job_id: previous.job_id,
        backend_id: current.backend_id,
        target_id: current.target_id,
        target_kind: "project".into(),
        assembly_changed: previous.assembly_revision != current.assembly_revision,
        assembly_moved: previous.assembly_path != current.assembly_path,
        previous_entry_scene_id: previous.entry_scene_id,
        previous_entry_title,
        entry_scene_id: current.entry_scene_id,
        order_changed: reordered(&scenes),
        input_map_change,
        scenes,
    })
}

impl Review {
    // Validate the *whole* comparison before any page, even an empty last page.
    fn check(&self) -> Result<(), CoreError> {
        if !uuid(&self.job_id)
            || !uuid(&self.previous_job_id)
            || self.job_id == self.previous_job_id
            || !uuid(&self.target_id)
            || self.target_kind != "project"
            || !title(&self.previous_entry_title)
            || self.backend_id.is_empty()
            || self.backend_id.encode_utf16().count() > 128
            || self.backend_id.bytes().any(|b| b < 32 || b == 127)
            || self.scenes.len() > 2 * MEMBERS
        {
            return Err(invalid());
        }
        let mut members = BTreeSet::new();
        let mut indices = BTreeSet::new();
        let (mut old_entry, mut new_entry, mut added) = (false, false, false);
        let mut count = 0;
        let mut last_removed = None;
        for row in &self.scenes {
            if !uuid(&row.scene_id)
                || row.scene_id == self.target_id
                || !members.insert(&row.scene_id)
                || !title(&row.title)
                || row.changed_inputs.windows(2).any(|p| p[0] >= p[1])
                || (row.change != Change::Source
                    && (row.change == Change::Inputs) == row.changed_inputs.is_empty())
            {
                return Err(invalid());
            }
            match (&row.change, row.previous_index) {
                (Change::Added, None) => added = true,
                (Change::Added, _) | (_, None) => return Err(invalid()),
                (_, Some(i)) => {
                    if i >= MEMBERS || !indices.insert(i) {
                        return Err(invalid());
                    }
                    if row.scene_id == self.previous_entry_scene_id {
                        old_entry =
                            row.change == Change::Source || row.title == self.previous_entry_title;
                    }
                    if row.change == Change::Removed {
                        if last_removed.is_some_and(|last| i <= last) {
                            return Err(invalid());
                        }
                        last_removed = Some(i);
                        continue;
                    }
                }
            }
            count += 1;
            if last_removed.is_some() || count > MEMBERS {
                return Err(invalid());
            }
            new_entry |= row.scene_id == self.entry_scene_id;
        }
        if !old_entry
            || !new_entry
            || indices.iter().copied().ne(0..indices.len())
            || self.order_changed != reordered(&self.scenes)
            || (!self.assembly_changed
                && (added
                    || last_removed.is_some()
                    || self.order_changed
                    || self.previous_entry_scene_id != self.entry_scene_id
                    || matches!(
                        self.input_map_change,
                        InputMapChange::Added | InputMapChange::Removed
                    )))
        {
            return Err(invalid());
        }
        Ok(())
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct Page {
    offset: usize,
    total: usize,
    next_offset: Option<usize>,
}

#[derive(Debug, Serialize)]
pub struct Response {
    #[serde(flatten)]
    review: Review,
    #[serde(flatten)]
    page: Option<Page>,
}

fn reply(mut review: Review, offset: Option<usize>) -> Result<Response, CoreError> {
    review.check()?;
    let Some(offset) = offset else {
        return Ok(Response { review, page: None });
    };
    let total = review.scenes.len();
    if offset > total {
        return Err(invalid_offset());
    }
    review.scenes.drain(..offset);
    review.scenes.truncate(PAGE_ROWS);
    loop {
        let end = offset + review.scenes.len();
        if offset == end && end < total {
            return Err(invalid());
        }
        let page = Page {
            offset,
            total,
            next_offset: (end < total).then_some(end),
        };
        let response = Response {
            review,
            page: Some(page),
        };
        if serde_json::to_vec(&response).map_err(|_| invalid())?.len() <= PAGE_BYTES {
            return Ok(response);
        }
        review = response.review;
        review.scenes.pop().ok_or_else(invalid)?;
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Compare {
    protocol_version: u32,
    operation: String,
    previous: Baseline,
    current: Baseline,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Inspect {
    protocol_version: u32,
    operation: String,
    receipt: Review,
    #[serde(deserialize_with = "Option::deserialize")]
    offset: Option<usize>,
}

pub(crate) fn dispatch(bytes: &[u8], value: &Value) -> Result<Response, CoreError> {
    // Decode original bytes to reject duplicate keys. Limit inventories before
    // typed deserialization, which also accepts positional structs and
    // externally tagged unit variants that the review format does not allow.
    let rows = |owner: &Value, max| {
        owner["scenes"]
            .as_array()
            .is_some_and(|v| v.len() <= max && v.iter().all(Value::is_object))
    };
    if value["operation"] == "sceneChanges.compare" {
        if !rows(&value["previous"], MEMBERS) || !rows(&value["current"], MEMBERS) {
            return Err(invalid());
        }
        let request: Compare = serde_json::from_slice(bytes).map_err(|_| invalid())?;
        if request.protocol_version != PROTOCOL_VERSION
            || request.operation != "sceneChanges.compare"
        {
            return Err(CoreError::request());
        }
        return reply(compare(request.previous, request.current)?, None);
    }
    let receipt = &value["receipt"];
    if !rows(receipt, 2 * MEMBERS)
        || !receipt["inputMapChange"].is_string()
        || receipt["scenes"].as_array().is_none_or(|list| {
            list.iter().any(|row| {
                !row["change"].is_string()
                    || row["changedInputs"]
                        .as_array()
                        .is_none_or(|keys| keys.len() > 11 || !keys.iter().all(Value::is_string))
            })
        })
    {
        return Err(invalid());
    }
    if !value["offset"].is_null()
        && value["offset"]
            .as_u64()
            .is_none_or(|i| i > (2 * MEMBERS) as u64)
    {
        return Err(invalid_offset());
    }
    let request: Inspect = serde_json::from_slice(bytes).map_err(|_| invalid())?;
    if request.protocol_version != PROTOCOL_VERSION || request.operation != "sceneChanges.inspect" {
        return Err(CoreError::request());
    }
    reply(request.receipt, request.offset)
}
