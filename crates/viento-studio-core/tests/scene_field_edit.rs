use serde_json::{json, Value};
use viento_studio_core::{dispatch_json, viento_core_scene_field_edit_version};

const DEFINITION: &str = "11111111-1111-4111-8111-111111111111";
const FIRST: &str = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SECOND: &str = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const GROUP: &str = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

fn scene(version: u8) -> String {
    let mut data = json!({
        "format":"viento-scene2d","schemaVersion":version,"title":"小镇🦊",
        "viewport":[800,480],"background":"#000000",
        "actors":[
            {"objectId":DEFINITION,"instanceId":FIRST,"position":[1,2],"speed":120,"useProjectionDefaults":true},
            {"objectId":DEFINITION,"instanceId":SECOND,"position":[3,4],"imageResourceId":null,"useProjectionDefaults":true}
        ]
    });
    if version == 3 {
        data["groups"] = json!([{"groupId":GROUP,"name":"甲"}]);
        data["actors"][1]["groupId"] = json!(GROUP);
    }
    if version == 1 {
        data["actors"] =
            json!([{"objectId":DEFINITION,"position":[1,2],"useProjectionDefaults":true}]);
    }
    let body = data
        .to_string()
        .replace("[1,2]", "[1.00,2e0]")
        .replace("120", "1.2e2")
        .replace(
            r#"[3,4],"useProjectionDefaults":true"#,
            "[3,-0],\r\n\t\"useProjectionDefaults\" : true",
        );
    format!("\u{feff}{body}\r\n")
}

fn request(content: &str, id: &str, field: &str, value: Option<Value>) -> Value {
    let mut req = json!({"protocolVersion":1,"operation":"sceneSource.editActorField",
        "content":content,"instanceId":id,"field":field,"mode":"inherit"});
    if let Some(value) = value {
        req["mode"] = json!("set");
        req["value"] = value;
    }
    req
}
fn run(wire: &str) -> Value {
    serde_json::from_slice(&dispatch_json(wire.as_bytes())).unwrap()
}
fn check(req: Value, content: &str, paths: &[&str]) {
    assert_eq!(
        run(&req.to_string()),
        json!({"protocolVersion":1,"ok":true,
        "source":{"afterContent":content,"changedPaths":paths}})
    );
}
fn reject(wire: &str, code: &str) {
    let reply = run(wire);
    assert_eq!(reply["ok"], false, "{reply}");
    assert_eq!(reply["errorCode"], code, "{reply}");
    assert!(reply.get("source").is_none());
}

#[test]
fn pin_and_inherit_only_the_selected_occurrence_and_restore_bytes() {
    assert_eq!(viento_core_scene_field_edit_version(), 1);
    for version in [2, 3] {
        let text = scene(version);
        for (field, value, encoded) in [
            ("speed", json!(120), "120"),
            ("speed", json!(0.0000001), "1e-7"),
            ("color", json!("#A0bC12fF"), r##""#A0bC12fF""##),
            ("controls", json!("none"), r#""none""#),
        ] {
            let path = format!("/actors/1/{field}");
            let added = text.replace(
                ": true}",
                &format!(": true,\r\n\t\"{field}\" : {encoded}}}"),
            );
            assert_ne!(text, added);
            check(
                request(&text, SECOND, field, Some(value.clone())),
                &added,
                &[&path],
            );
            check(request(&added, SECOND, field, Some(value)), &added, &[]);
            check(request(&added, SECOND, field, None), &text, &[&path]);
            check(request(&text, SECOND, field, None), &text, &[]);
        }
        check(request(&text, FIRST, "speed", Some(json!(120))), &text, &[]);
        check(
            request(&text, FIRST, "speed", Some(json!(2000))),
            &text.replace("1.2e2", "2000"),
            &["/actors/0/speed"],
        );
    }
}

#[test]
fn legacy_identity_escaped_keys_and_removing_first_middle_or_last_member() {
    let text = scene(1);
    for prefix in ["{", r#"[1.00,2e0],"#, r#""useProjectionDefaults":true"#] {
        let next = if prefix == "{" {
            text.replace(r#"{"objectId""#, r#"{"sp\u0065ed":-0, "objectId""#)
        } else if prefix.ends_with(',') {
            text.replace(prefix, &format!(r#"{prefix}"sp\u0065ed":-0, "#))
        } else {
            text.replace(prefix, &format!(r#"{prefix}, "sp\u0065ed":-0"#))
        };
        assert_ne!(next, text);
        check(
            request(&next, DEFINITION, "speed", None),
            &text,
            &["/actors/0/speed"],
        );
        check(
            request(&next, DEFINITION, "speed", Some(json!(0))),
            &next,
            &[],
        );
        check(
            request(&next, DEFINITION, "speed", Some(json!(0.000001))),
            &next.replace(":-0", ":0.000001"),
            &["/actors/0/speed"],
        );
    }
}

#[test]
fn explicit_actor_fields_can_be_set_but_cannot_silently_switch_to_inheritance() {
    let text = scene(1).replace(r#""useProjectionDefaults":true"#,
        r##""useProjectionDefaults":false,"controls":"arrows","color":"#000000","speed":0,"size":[8,8]"##);
    for (field, value, before, after) in [
        ("color", json!("#abcdef"), "#000000", "#abcdef"),
        ("controls", json!("none"), "arrows", "none"),
    ] {
        check(
            request(&text, DEFINITION, field, Some(value)),
            &text.replacen(before, after, 1),
            &[&format!("/actors/0/{field}")],
        );
        reject(
            &request(&text, DEFINITION, field, None).to_string(),
            "scene_field_edit_invalid",
        );
    }
}

#[test]
fn reject_malformed_wire_values_modes_identities_and_source() {
    let text = scene(3);
    let invalid = |req: Value| reject(&req.to_string(), "scene_field_edit_invalid");
    for (field, bad) in [
        ("speed", json!(-0.1)),
        ("speed", json!(2000.01)),
        ("speed", json!("120")),
        ("speed", Value::Null),
        ("speed", json!(true)),
        ("controls", json!("wasd")),
        ("color", json!("#123")),
        ("color", json!("#11223z")),
        ("color", json!([1, 2, 3])),
        ("imageResourceId", Value::Null),
        ("position", json!([1, 2])),
        ("size", json!([1, 2])),
        ("useProjectionDefaults", json!(false)),
        ("objectId", json!(FIRST)),
    ] {
        invalid(request(&text, SECOND, field, Some(bad)));
    }
    for id in [GROUP, DEFINITION, "", &SECOND.to_uppercase()] {
        invalid(request(&text, id, "speed", None));
    }
    for bad in [
        text.replace("viento-scene2d", "viento-scene-composition"),
        text.replace(FIRST, SECOND),
        text.replace(GROUP, SECOND),
        text.replace(": true}", ": \"true\"}"),
        text.replace(": true}", ": true,\"speed\":null}"),
        text.replace(": true}", r#": true,"speed":0,"sp\u0065ed":1}"#),
        text.replace("[3,-0]", "[3,100001]"),
    ] {
        invalid(request(&bad, SECOND, "speed", Some(json!(123))));
    }
    let base = request(&text, SECOND, "speed", None);
    for (key, value) in [
        ("value", Value::Null),
        ("value", json!(1)),
        ("mode", json!("set")),
        ("mode", json!("reset")),
        ("extra", json!(1)),
        ("protocolVersion", json!(2)),
    ] {
        let mut req = base.clone();
        req[key] = value;
        invalid(req);
    }
    let duplicate = base
        .to_string()
        .replacen('{', r#"{"fi\u0065ld":"speed","#, 1);
    reject(&duplicate, "scene_field_edit_invalid");
}

#[test]
fn enforce_utf8_byte_budget_on_both_source_and_candidate() {
    let mut text = scene(2);
    text.push_str(&" ".repeat(128 * 1024 - text.len()));
    check(request(&text, SECOND, "speed", None), &text, &[]);
    for (content, value) in [(&text, Some(json!(0))), (&format!("{text} "), None)] {
        reject(
            &request(content, SECOND, "speed", value).to_string(),
            "scene_field_edit_content_limit",
        );
    }
}
