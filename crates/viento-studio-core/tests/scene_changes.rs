use serde_json::{json, Value};
use viento_studio_core::{dispatch, dispatch_json, CoreResponse};

fn id(n: usize) -> String {
    format!("00000000-0000-4000-8000-{n:012x}")
}

fn baseline(job: usize, ids: &[usize]) -> Value {
    let digest = "a".repeat(64);
    let scenes: Vec<_> = ids
        .iter()
        .map(|&n| {
            json!({
                "sceneId": id(n), "title": format!("幕 {n} \"🦊\""),
                "sourceRevision": format!("sha256:{digest}"),
                "inputs": {"scene": digest, "scenePath": digest, "plan": digest}
            })
        })
        .collect();
    json!({
        "jobId": id(job), "backendId": "org.viento.godot4", "targetId": id(100),
        "projectId": "P", "worldId": "W", "assemblyRevision": format!("sha256:{job:064x}"),
        "assemblyPath": digest, "entrySceneId": id(ids[0]), "inputMap": null, "scenes": scenes
    })
}

fn compare(previous: &[usize], current: &[usize]) -> Value {
    json!({"protocolVersion": 1, "operation": "sceneChanges.compare",
        "previous": baseline(101, previous), "current": baseline(102, current)})
}

fn inspect(receipt: &Value, offset: Option<usize>) -> Value {
    json!({"protocolVersion": 1, "operation": "sceneChanges.inspect", "receipt": receipt, "offset": offset})
}

fn run(request: &Value) -> Value {
    let response: Value =
        serde_json::from_slice(&dispatch_json(request.to_string().as_bytes())).unwrap();
    assert_eq!(response["ok"], true, "{response}");
    response["sceneChanges"].clone()
}

fn reject(wire: &str) {
    match dispatch(wire.as_bytes()) {
        CoreResponse::Failure { error, .. } => {
            assert_eq!(error.error_code, "build_scene_changes_invalid")
        }
        _ => panic!("invalid comparison was accepted"),
    }
}

#[test]
fn page_budget_counts_serialized_utf8_and_includes_the_cursor() {
    let ids: Vec<_> = (1..=16).collect();
    let original = run(&compare(&ids, &ids));
    for bytes in [4095, 4096, 4097] {
        let mut receipt = original.clone();
        // Size the complete candidate independently of the core's pagination.
        let mut candidate = receipt.clone();
        candidate["offset"] = json!(0);
        candidate["total"] = json!(16);
        candidate["nextOffset"] = Value::Null;
        let extra = bytes - candidate.to_string().len();
        for i in 1..16 {
            let n = extra / 15 + usize::from(i <= extra % 15);
            let title = receipt["scenes"][i]["title"].as_str().unwrap();
            receipt["scenes"][i]["title"] = json!(format!(
                "{title}{}{}",
                "水".repeat(n / 3),
                "x".repeat(n % 3)
            ));
        }
        candidate["scenes"] = receipt["scenes"].clone();
        assert_eq!(candidate.to_string().len(), bytes);
        let first = run(&inspect(&receipt, Some(0)));
        if bytes <= 4096 {
            assert_eq!(first, candidate);
        } else {
            assert!(first.to_string().len() <= 4096);
            let last = candidate["scenes"].as_array_mut().unwrap().pop().unwrap();
            candidate["nextOffset"] = json!(15);
            assert_eq!(first, candidate);
            candidate["offset"] = json!(15);
            candidate["nextOffset"] = Value::Null;
            candidate["scenes"] = json!([last]);
            assert_eq!(run(&inspect(&receipt, Some(15))), candidate);
        }
    }
}

#[test]
fn survivor_order_ignores_insertions_and_keeps_removals_in_original_order() {
    let mut request = compare(&[6, 8, 2, 4, 1], &[5, 8, 4]);
    let rows = &mut request["current"]["scenes"];
    rows[1]["inputs"]["scenePath"] = json!("b".repeat(64));
    rows[2]["inputs"] = json!({"actors": "b".repeat(64), "scene": "b".repeat(64),
        "scenePath": "b".repeat(64), "plan": "a".repeat(64)});
    rows[2]["sourceRevision"] = json!(format!("sha256:{}", "b".repeat(64)));
    let review = run(&request);
    assert_eq!(review["orderChanged"], false);
    let rows: Vec<_> = review["scenes"]
        .as_array()
        .unwrap()
        .iter()
        .map(|r| {
            json!([
                r["sceneId"],
                r["previousIndex"],
                r["change"],
                r["changedInputs"]
            ])
        })
        .collect();
    assert_eq!(
        json!(rows),
        json!([
            [id(5), null, "added", []],
            [id(8), 1, "inputs", ["scenePath"]],
            [id(4), 3, "source", ["scenePath", "scene", "actors"]],
            [id(6), 0, "removed", []],
            [id(2), 2, "removed", []],
            [id(1), 4, "removed", []]
        ])
    );
    assert_eq!(run(&inspect(&review, None)), review);
    request["current"]["scenes"]
        .as_array_mut()
        .unwrap()
        .swap(1, 2);
    assert_eq!(run(&request)["orderChanged"], true);
}

#[test]
fn invalid_last_removal_blocks_even_the_first_and_empty_pages() {
    let mut receipt = run(&compare(
        &(1..=32).collect::<Vec<_>>(),
        &(33..=64).collect::<Vec<_>>(),
    ));
    assert_eq!(run(&inspect(&receipt, Some(0)))["nextOffset"], 16);
    assert_eq!(run(&inspect(&receipt, Some(64)))["scenes"], json!([]));
    // Both rows remain individually valid, unique and contiguous as a set.
    receipt["scenes"].as_array_mut().unwrap().swap(62, 63);
    for offset in [Some(0), Some(64), None] {
        reject(&inspect(&receipt, offset).to_string());
    }
}

#[test]
fn raw_dispatch_rejects_duplicate_keys_tagged_enums_and_positional_rows() {
    let mut request = compare(&[1], &[1]);
    request["current"]["scenes"][0]["inputs"]["scenePath"] = json!("b".repeat(64));
    let validation = inspect(&run(&request), Some(0));
    assert_eq!(run(&validation)["scenes"][0]["change"], "inputs");
    for (valid, key, duplicate) in [
        (
            &request,
            r#""scene":"#,
            format!(r#""sc\u0065ne":"{}","scene":"#, "f".repeat(64)),
        ),
        (
            &validation,
            r#""previousIndex":"#,
            r#""previousIndex":1,"previousIndex":"#.to_owned(),
        ),
    ] {
        let wire = valid.to_string().replacen(key, &duplicate, 1);
        // A Value-only decoder would silently collapse these to valid requests.
        assert_eq!(serde_json::from_str::<Value>(&wire).unwrap(), *valid);
        reject(&wire);
    }
    let member = &mut request["previous"]["scenes"][0];
    *member = json!([
        member["sceneId"],
        member["title"],
        member["sourceRevision"],
        member["inputs"]
    ]);
    reject(&request.to_string());
    let row = &validation["receipt"]["scenes"][0];
    for (path, replacement) in [
        ("/receipt/inputMapChange", json!({"unchanged": null})),
        ("/receipt/scenes/0/change", json!({"inputs": null})),
        (
            "/receipt/scenes/0/changedInputs",
            json!([{"scenePath": null}]),
        ),
        (
            "/receipt/scenes/0",
            json!([id(1), row["title"], "inputs", 0, ["scenePath"]]),
        ),
    ] {
        let mut invalid = validation.clone();
        *invalid.pointer_mut(path).unwrap() = replacement;
        reject(&invalid.to_string());
    }
}
