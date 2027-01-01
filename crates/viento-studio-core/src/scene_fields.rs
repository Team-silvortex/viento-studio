//! Resolve one scene's field bindings. Select the source, not a re-encoded
//! copy of its value: the host retains exact numbers, original tokens and ranges.
#![forbid(unsafe_code)]

use crate::{lowercase_uuid, CoreError, PROTOCOL_VERSION};
use serde::{Deserialize, Deserializer, Serialize};
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet};

fn invalid() -> CoreError {
    CoreError {
        error_code: "scene_fields_invalid",
        message: "Invalid Scene2D actor bindings.",
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Request {
    protocol_version: u32,
    operation: String,
    mappings: Vec<Mapping>,
    actors: Vec<Actor>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Actor {
    instance_id: String,
    definition_id: String,
    use_projection_defaults: bool,
    declared: Declared,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Declared {
    size: bool,
    color: bool,
    speed: bool,
    controls: bool,
    image: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Mapping {
    definition_id: String,
    kind: String,
    width: String,
    height: String,
    color: String,
    speed: String,
    controls: String,
    #[serde(default, deserialize_with = "image_key")]
    image: Option<String>,
}

fn image_key<'de, D: Deserializer<'de>>(d: D) -> Result<Option<String>, D::Error> {
    String::deserialize(d).map(Some)
}

impl Mapping {
    fn valid(&self) -> bool {
        let field = |id: &String| {
            id.as_bytes().first().is_some_and(u8::is_ascii_lowercase)
                && id.len() <= 64
                && !matches!(id.as_str(), "constructor" | "prototype")
                && id
                    .bytes()
                    .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'_' | b'-'))
        };
        lowercase_uuid(&self.definition_id)
            && self.kind == "scene2d-actor"
            && [
                &self.width,
                &self.height,
                &self.color,
                &self.speed,
                &self.controls,
            ]
            .into_iter()
            .chain(self.image.as_ref())
            .all(field)
    }
}

#[derive(Debug, Serialize)]
#[serde(tag = "origin", rename_all = "camelCase")]
enum Binding {
    Scene,
    Projection { key: String },
    Override,
    Cleared,
    Unset,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActorFields {
    instance_id: String,
    definition_id: String,
    fields: Fields,
}

#[derive(Debug, Serialize)]
struct Fields {
    position: Binding,
    size: Binding,
    #[serde(rename = "size/0")]
    width: Binding,
    #[serde(rename = "size/1")]
    height: Binding,
    color: Binding,
    speed: Binding,
    controls: Binding,
    #[serde(rename = "imageResourceId")]
    image: Binding,
}

fn select(local: bool, mapped: Option<&String>) -> Binding {
    match (local, mapped) {
        (true, Some(_)) => Binding::Override,
        (false, Some(key)) => Binding::Projection { key: key.clone() },
        // Required fields missing from the scene are still diagnosed there.
        (_, None) => Binding::Scene,
    }
}

impl Actor {
    fn resolve(self, mappings: &BTreeMap<&str, &Mapping>) -> Result<ActorFields, CoreError> {
        if !lowercase_uuid(&self.instance_id) || !lowercase_uuid(&self.definition_id) {
            return Err(invalid());
        }
        let mapping = if self.use_projection_defaults {
            Some(
                *mappings
                    .get(self.definition_id.as_str())
                    .ok_or_else(invalid)?,
            )
        } else {
            None
        };
        let local = self.declared;
        let image = mapping.and_then(|m| m.image.as_ref());
        let fields = Fields {
            position: Binding::Scene,
            // The legacy build DTO uses width as its aggregate size pointer.
            // Editors use both component keys and an approximate parent range.
            size: select(local.size, mapping.map(|m| &m.width)),
            width: select(local.size, mapping.map(|m| &m.width)),
            height: select(local.size, mapping.map(|m| &m.height)),
            color: select(local.color, mapping.map(|m| &m.color)),
            speed: select(local.speed, mapping.map(|m| &m.speed)),
            controls: select(local.controls, mapping.map(|m| &m.controls)),
            image: match local.image.as_str() {
                "null" if self.use_projection_defaults => Binding::Cleared,
                "missing" if image.is_none() => Binding::Unset,
                "missing" => select(false, image),
                "value" | "null" => select(true, image),
                _ => return Err(invalid()),
            },
        };
        Ok(ActorFields {
            instance_id: self.instance_id,
            definition_id: self.definition_id,
            fields,
        })
    }
}

pub fn dispatch(bytes: &[u8], value: &Value) -> Result<Vec<ActorFields>, CoreError> {
    // Serde also accepts positional structs. Only named records are part of
    // this protocol. Bound both arrays before decoding the original bytes.
    let rows = value["actors"].as_array().ok_or_else(invalid)?;
    let definitions = value["mappings"].as_array().ok_or_else(invalid)?;
    if !(1..=128).contains(&rows.len())
        || definitions.len() > rows.len()
        || !definitions.iter().all(Value::is_object)
        || !rows.iter().all(|row| row["declared"].is_object())
    {
        return Err(invalid());
    }
    let request: Request = serde_json::from_slice(bytes).map_err(|_| invalid())?;
    if request.protocol_version != PROTOCOL_VERSION || request.operation != "sceneFields.resolve" {
        return Err(invalid());
    }
    let mut mappings = BTreeMap::new();
    for mapping in &request.mappings {
        if !mapping.valid()
            || mappings
                .insert(mapping.definition_id.as_str(), mapping)
                .is_some()
        {
            return Err(invalid());
        }
    }
    let mut seen = BTreeSet::new();
    request
        .actors
        .into_iter()
        .map(|actor| {
            if !seen.insert(actor.instance_id.clone()) {
                return Err(invalid());
            }
            actor.resolve(&mappings)
        })
        .collect()
}
