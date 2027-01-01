use serde_json::{json, Value};
use viento_studio_core::dispatch_json;

fn id(n: usize) -> String {
    format!("00000000-0000-4000-8000-{n:012x}")
}

fn request(count: usize) -> Value {
    let actors: Vec<_> = (0..count).map(|i| json!({
        "definitionId": id(0), "instanceId": id(i), "useProjectionDefaults": i % 3 != 2,
        "declared": {"size": i % 3 != 0, "speed": i % 3 != 0, "color": false, "controls": false,
                     "image": if i % 3 == 1 { "null" } else { "missing" }}
    })).collect();
    json!({
        "protocolVersion": 1, "operation": "sceneFields.resolve", "actors": actors,
        "mappings": [{ "definitionId": id(0), "kind": "scene2d-actor", "width": "frameW",
            "height": "frameH", "speed": "pace_2", "color": "tint", "controls": "keys", "image": "art" }]
    })
}

fn run(wire: &str) -> Value {
    serde_json::from_slice(&dispatch_json(wire.as_bytes())).unwrap()
}

#[test]
fn one_mapping_is_shared_without_losing_per_instance_sources() {
    let mut data = request(128);
    let result = run(&data.to_string());
    let actors = result["sceneFields"].as_array().unwrap();
    assert_eq!(actors.len(), 128);
    for (i, actor) in actors.iter().enumerate() {
        assert_eq!(actor["definitionId"], id(0));
        assert_eq!(actor["instanceId"], id(i));
        let fields = &actor["fields"];
        assert_eq!(fields["position"]["origin"], "scene");
        assert_eq!(
            fields["imageResourceId"]["origin"],
            ["projection", "cleared", "unset"][i % 3]
        );
        for (field, key) in [
            ("size/0", "frameW"),
            ("size/1", "frameH"),
            ("speed", "pace_2"),
        ] {
            let binding = match i % 3 {
                0 => json!({"origin":"projection", "key":key}),
                1 => json!({"origin":"override"}),
                _ => json!({"origin":"scene"}),
            };
            assert_eq!(fields[field], binding);
        }
    }
    data["mappings"][0].as_object_mut().unwrap().remove("image");
    data["actors"][3]["declared"]["image"] = json!("value");
    let reply = run(&data.to_string());
    for (i, origin) in ["unset", "cleared", "unset", "scene"].iter().enumerate() {
        assert_eq!(
            reply["sceneFields"][i]["fields"]["imageResourceId"]["origin"],
            *origin
        );
    }
}

#[test]
fn ambiguous_identity_unbound_projection_and_invalid_wire_records_fail_as_a_batch() {
    let invalid = |wire: &str| {
        let result = run(wire);
        assert_eq!(result["errorCode"], "scene_fields_invalid");
        assert!(result.get("sceneFields").is_none());
    };
    invalid(&request(0).to_string());
    invalid(&request(129).to_string());
    let original = request(3);
    let mapping = &original["mappings"][0];
    for (path, bad) in [
        ("/actors/2/instanceId", json!(id(0))),
        ("/actors/0/definitionId", json!(id(1))),
        ("/mappings", json!([mapping, mapping])),
        ("/mappings/0/image", Value::Null),
        ("/mappings/0/speed", json!("constructor")),
        ("/mappings/0/height", json!("w/h")),
        ("/actors/1/declared/image", json!("")),
        (
            "/actors/1/declared",
            json!([true, false, true, false, "value"]),
        ),
        ("/actors/1/useProjectionDefaults", json!(1)),
    ] {
        let mut data = original.clone();
        *data.pointer_mut(path).unwrap() = bad;
        invalid(&data.to_string());
    }
    invalid(
        &original
            .to_string()
            .replacen("\"width\":", "\"width\":\"other\",\"width\":", 1),
    );
    invalid(&original.to_string().replacen(
        "\"image\":\"null\"",
        "\"image\":\"null\",\"payload\":{}",
        1,
    ));
}
