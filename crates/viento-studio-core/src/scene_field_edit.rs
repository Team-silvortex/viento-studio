//! One declaration edit in an ordinary Scene2D source. The host owns projection
//! resolution, revision checks and any subsequent author write.
#![forbid(unsafe_code)]

use crate::scene_composition::{actor_values, ACTOR_VALUES};
use crate::scene_composition_patch::{encode, equal};
use crate::scene_source::{actor_node, parse_json_source, Node, SceneSourceResponse, MAX_BYTES};
use crate::{CoreError, PROTOCOL_VERSION};
use serde::{Deserialize, Deserializer};
use serde_json::{Map, Value};

fn invalid() -> CoreError {
    CoreError {
        error_code: "scene_field_edit_invalid",
        message: "Expected a valid Scene2D instance and an explicit speed, color or controls edit.",
    }
}

// Deserialize the original wire bytes to reject duplicate keys. A present
// null must never be mistaken for an omitted value on an inherit request.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Request {
    protocol_version: u32,
    operation: String,
    content: String,
    instance_id: String,
    field: String,
    mode: String,
    #[serde(default, deserialize_with = "present")]
    value: Option<Value>,
}

fn present<'de, D: Deserializer<'de>>(d: D) -> Result<Option<Value>, D::Error> {
    Value::deserialize(d).map(Some)
}

fn scan(content: &str) -> Result<Node, CoreError> {
    if content.len() > MAX_BYTES {
        return Err(CoreError {
            error_code: "scene_field_edit_content_limit",
            message: "The scene source exceeds 128 KiB.",
        });
    }
    parse_json_source(content).map_err(|_| invalid())
}

fn edit(
    content: &mut String,
    actor: &Node,
    field: &str,
    value: Option<&Value>,
) -> Result<(), CoreError> {
    // A validated actor always has at least objectId and position.
    let members = actor.object().map_err(|_| invalid())?;
    let start = |i: usize| {
        members[i]
            .1
            .member_span
            .as_ref()
            .map(|s| s.start)
            .ok_or_else(invalid)
    };
    match (actor.get(field), value) {
        (Some(node), Some(value)) => {
            content.replace_range(node.span.clone(), &encode(value).map_err(|_| invalid())?);
        }
        (None, Some(value)) => {
            // Copy both separators from the nearest members, even in a
            // compact object or a source with mixed indentation and CRLF.
            let i = members.len() - 1;
            let last = &members[i].1;
            let separator = &content[members[i - 1].1.span.end..start(i)?];
            let prefix = &content[start(i)?..last.span.start];
            let colon = &prefix[prefix.rfind('"').ok_or_else(invalid)? + 1..];
            let text = encode(value).map_err(|_| invalid())?;
            content.insert_str(
                last.span.end,
                &format!("{separator}\"{field}\"{colon}{text}"),
            );
        }
        (Some(node), None) => {
            let i = members
                .iter()
                .position(|(_, item)| item.span == node.span)
                .ok_or_else(invalid)?;
            let span = if i + 1 < members.len() {
                start(i)?..start(i + 1)?
            } else {
                members[i - 1].1.span.end..node.span.end
            };
            content.replace_range(span, "");
        }
        (None, None) => return Err(invalid()),
    }
    Ok(())
}

pub(crate) fn dispatch(input: &[u8]) -> Result<SceneSourceResponse, CoreError> {
    let request: Request = serde_json::from_slice(input).map_err(|_| invalid())?;
    let field = request.field.as_str();
    if request.protocol_version != PROTOCOL_VERSION
        || request.operation != "sceneSource.editActorField"
        || !matches!(field, "speed" | "color" | "controls")
        || !matches!(
            (request.mode.as_str(), &request.value),
            ("set", Some(_)) | ("inherit", None)
        )
    {
        return Err(invalid());
    }
    let mut after_content = request.content;
    let root = scan(&after_content)?;
    let (index, actor) =
        actor_node(&root, &after_content, &request.instance_id).map_err(|_| invalid())?;
    let mut declaration: Map<String, Value> =
        serde_json::from_str(&after_content[actor.span.clone()]).map_err(|_| invalid())?;
    if declaration.keys().any(|key| {
        !matches!(
            key.as_str(),
            "instanceId" | "objectId" | "groupId" | "useProjectionDefaults"
        ) && !ACTOR_VALUES.contains(&key.as_str())
    }) || request.value.is_none()
        && declaration.get("useProjectionDefaults") != Some(&Value::Bool(true))
    {
        return Err(invalid());
    }
    actor_values(&declaration).map_err(|_| invalid())?;
    // Compare the declaration, never the resolved value. Pinning a value
    // equal to today's projection default is still an authored change.
    let changed = match request.value {
        Some(value) => declaration
            .insert(field.to_owned(), value)
            .is_none_or(|old| !equal(&old, &declaration[field])),
        None => declaration.remove(field).is_some(),
    };
    let mut changed_paths = Vec::new();
    if changed {
        actor_values(&declaration).map_err(|_| invalid())?;
        edit(&mut after_content, actor, field, declaration.get(field))?;
        scan(&after_content)?;
        changed_paths.push(format!("/actors/{index}/{field}"));
    }
    Ok(SceneSourceResponse::Patch {
        after_content,
        changed_paths,
    })
}
