//! Stateless bounded JSON Pointer lookup in exact source. No IO or retained state.
#![forbid(unsafe_code)]

use crate::{scene_source::parse_json_source, scene_source::Node, CoreError};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;

const MAX_CONTENT_BYTES: usize = 128 * 1024;
const MAX_QUERIES: usize = 64;
const MAX_POINTER_UNITS: usize = 1024;

fn invalid() -> CoreError {
    CoreError {
        error_code: "json_source_query_invalid",
        message: "Expected bounded valid JSON source and exact JSON Pointer queries.",
    }
}
fn content_limit() -> CoreError {
    CoreError {
        error_code: "json_source_query_content_limit",
        message: "JSON source queries support at most 128 KiB of UTF-8 source.",
    }
}

// A separate deserialize gate rejects duplicate request fields before Value can
// discard them. UTF-16 units admit decoded lone surrogate keys without requiring
// a non-scalar Rust String or interpreting source values with serde_json.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct StrictQuery {
    #[serde(rename = "segments")]
    _segments: Value,
    #[serde(rename = "nearest")]
    _nearest: Value,
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct StrictRequest {
    #[serde(rename = "protocolVersion")]
    _protocol_version: Value,
    #[serde(rename = "operation")]
    _operation: Value,
    #[serde(rename = "content")]
    _content: Value,
    #[serde(rename = "queries")]
    _queries: Vec<StrictQuery>,
}
pub(crate) fn validate_request_bytes(input: &[u8]) -> Result<(), CoreError> {
    serde_json::from_slice::<StrictRequest>(input)
        .map(|_| ())
        .map_err(|_| invalid())
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QueryLocation {
    start: usize,
    end: usize,
    property_path_units: Vec<u16>,
    exact: bool,
}
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct JsonSourceQueryResponse {
    schema_version: u8,
    locations: Vec<Option<QueryLocation>>,
}
struct Query {
    segments: Vec<Vec<u16>>,
    nearest: bool,
}
struct Located<'a> {
    node: &'a Node,
    parts: usize,
    exact: bool,
}

fn canonical_pointer(segments: &[Vec<u16>]) -> Vec<u16> {
    let mut pointer = Vec::new();
    for segment in segments {
        pointer.push(47);
        for unit in segment {
            match unit {
                126 => pointer.extend_from_slice(&[126, 48]),
                47 => pointer.extend_from_slice(&[126, 49]),
                _ => pointer.push(*unit),
            }
        }
    }
    pointer
}
fn query(value: &Value) -> Result<Query, CoreError> {
    let object = value.as_object().ok_or_else(invalid)?;
    if object.len() != 2 || !object.contains_key("segments") || !object.contains_key("nearest") {
        return Err(invalid());
    }
    let nearest = value["nearest"].as_bool().ok_or_else(invalid)?;
    let raw_segments = value["segments"].as_array().ok_or_else(invalid)?;
    if raw_segments.len() > MAX_POINTER_UNITS {
        return Err(invalid());
    }
    let mut units = 0usize;
    let mut segments = Vec::with_capacity(raw_segments.len());
    for raw in raw_segments {
        let raw = raw.as_array().ok_or_else(invalid)?;
        if raw.len() > MAX_POINTER_UNITS {
            return Err(invalid());
        }
        units += 1; // Separator, including an empty member name.
        let mut segment = Vec::with_capacity(raw.len());
        for value in raw {
            let number = value.as_f64().ok_or_else(invalid)?;
            if !number.is_finite() || !(0.0..=65535.0).contains(&number) || number.fract() != 0.0 {
                return Err(invalid());
            }
            let unit = number as u16;
            units += if unit == 47 || unit == 126 { 2 } else { 1 };
            if units > MAX_POINTER_UNITS {
                return Err(invalid());
            }
            segment.push(unit);
        }
        if units > MAX_POINTER_UNITS {
            return Err(invalid());
        }
        segments.push(segment);
    }
    Ok(Query { segments, nearest })
}
fn locate<'a>(root: &'a Node, query: &Query) -> Option<Located<'a>> {
    let mut node = root;
    let mut parent = root.query_container().then_some((root, 0));
    for (index, segment) in query.segments.iter().enumerate() {
        let Some(child) = node.query_child(segment) else {
            return if query.nearest {
                parent.map(|(node, parts)| Located {
                    node,
                    parts,
                    exact: false,
                })
            } else {
                None
            };
        };
        node = child;
        if node.query_container() {
            parent = Some((node, index + 1));
        }
    }
    Some(Located {
        node,
        parts: query.segments.len(),
        exact: true,
    })
}

pub(crate) fn dispatch(value: &Value) -> Result<JsonSourceQueryResponse, CoreError> {
    let object = value.as_object().ok_or_else(invalid)?;
    if object.len() != 4
        || !["protocolVersion", "operation", "content", "queries"]
            .iter()
            .all(|key| object.contains_key(*key))
        || value["protocolVersion"].as_f64() != Some(1.0)
        || value["operation"].as_str() != Some("jsonSource.locate")
    {
        return Err(invalid());
    }
    let content = value["content"].as_str().ok_or_else(invalid)?;
    if content.len() > MAX_CONTENT_BYTES {
        return Err(content_limit());
    }
    let raw_queries = value["queries"].as_array().ok_or_else(invalid)?;
    if raw_queries.len() > MAX_QUERIES {
        return Err(invalid());
    }
    let queries = raw_queries
        .iter()
        .map(query)
        .collect::<Result<Vec<_>, _>>()?;
    let root = parse_json_source(content).map_err(|_| invalid())?;
    let found = queries
        .iter()
        .map(|query| locate(&root, query))
        .collect::<Vec<_>>();
    let mut offsets = found
        .iter()
        .flatten()
        .flat_map(|at| [at.node.span.start, at.node.span.end])
        .collect::<Vec<_>>();
    offsets.sort_unstable();
    offsets.dedup();
    // Convert all returned boundaries with one ordered scan of source slices;
    // never rescan a source prefix for each pointer or construct a parsed value.
    let mut converted = BTreeMap::new();
    let (mut byte, mut units) = (0, 0);
    for offset in offsets {
        units += content[byte..offset].encode_utf16().count();
        converted.insert(offset, units);
        byte = offset;
    }
    let locations = found
        .into_iter()
        .zip(&queries)
        .map(|(found, query)| {
            found.map(|at| QueryLocation {
                start: converted[&at.node.span.start],
                end: converted[&at.node.span.end],
                property_path_units: canonical_pointer(&query.segments[..at.parts]),
                exact: at.exact,
            })
        })
        .collect();
    Ok(JsonSourceQueryResponse {
        schema_version: 1,
        locations,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn request(content: &str, queries: Value) -> Value {
        json!({"protocolVersion":1,"operation":"jsonSource.locate","content":content,"queries":queries})
    }
    fn q(parts: &[&str], nearest: bool) -> Value {
        json!({"segments": parts.iter().map(|part| part.encode_utf16().collect::<Vec<_>>()).collect::<Vec<_>>(), "nearest":nearest})
    }
    fn response(request: &Value) -> Value {
        serde_json::from_slice(&crate::dispatch_json(&serde_json::to_vec(request).unwrap()))
            .unwrap()
    }
    #[test]
    fn utf16_source_ranges_keep_bom_crlf_unicode_and_number_lexemes() {
        let content = "\u{feff}{\r\n\"日本😀\": [ 900719925474099312345, \"\\ud800\", {\"a/b~c\":true} ]\r\n}";
        let result = response(&request(
            content,
            json!([
                q(&["日本😀", "0"], false),
                q(&["日本😀", "2", "a/b~c"], false),
                q(&[], false)
            ]),
        ));
        assert_eq!(result["ok"], true);
        let locations = result["jsonSourceQuery"]["locations"].as_array().unwrap();
        for (location, token) in locations.iter().zip([
            "900719925474099312345",
            "true",
            content.trim_start_matches('\u{feff}'),
        ]) {
            let byte = content.find(token).unwrap();
            assert_eq!(location["start"], content[..byte].encode_utf16().count());
            assert_eq!(
                location["end"],
                content[..byte + token.len()].encode_utf16().count()
            );
        }
        assert_eq!(
            locations[1]["propertyPathUnits"],
            json!("/日本😀/2/a~1b~0c".encode_utf16().collect::<Vec<_>>())
        );
        assert_eq!(crate::viento_core_json_source_query_version(), 1);
    }
    #[test]
    fn nearest_means_container_not_last_scalar_and_array_indices_are_canonical() {
        let content = "{\"arr\":[1,{\"\":2}],\"x\":3}";
        let result = response(&request(
            content,
            json!([
                q(&["arr", "00"], false),
                q(&["arr", "0", "x"], true),
                q(&["x", "z"], true),
                q(&["arr", "1", ""], false)
            ]),
        ));
        let at = &result["jsonSourceQuery"]["locations"];
        assert!(at[0].is_null());
        assert_eq!(
            at[1]["propertyPathUnits"],
            json!("/arr".encode_utf16().collect::<Vec<_>>())
        );
        assert_eq!(at[1]["exact"], false);
        assert_eq!(at[2]["propertyPathUnits"], json!([]));
        assert_eq!(at[3]["exact"], true);
        let scalar = response(&request("7", json!([q(&["missing"], true), q(&[], false)])));
        assert!(scalar["jsonSourceQuery"]["locations"][0].is_null());
        assert_eq!(scalar["jsonSourceQuery"]["locations"][1]["start"], 0);
    }
    #[test]
    fn decoded_lone_surrogate_keys_cross_only_as_units_and_duplicates_reject() {
        let result = response(&request(
            r#"{"\ud800":{"\udfff":42}}"#,
            json!([{"segments":[[55296],[57343]],"nearest":false}]),
        ));
        assert_eq!(
            result["jsonSourceQuery"]["locations"][0]["propertyPathUnits"],
            json!([47, 55296, 47, 57343])
        );
        for content in [
            r#"{"a":1,"\u0061":2}"#,
            r#"{"\ud800":1,"\ud800":2}"#,
            "{",
            "1 2",
            "[1,]",
            "{\"n\":NaN}",
        ] {
            assert_eq!(
                response(&request(content, json!([])))["errorCode"],
                "json_source_query_invalid"
            );
        }
    }
    #[test]
    fn exact_query_shapes_budgets_and_failed_request_recovery() {
        for queries in [
            json!([{"segments":[],"nearest":false,"extra":true}]),
            json!([{"segments":[[65536]],"nearest":false}]),
            json!([{"segments":[[1.5]],"nearest":false}]),
            json!([{"segments":[],"nearest":1}]),
            json!(vec![q(&[], false); 65]),
            json!([q(&[&"~".repeat(512)], false)]),
        ] {
            assert_eq!(
                response(&request("{}", queries))["errorCode"],
                "json_source_query_invalid"
            );
        }
        let boundary = format!("{}0", " ".repeat(MAX_CONTENT_BYTES - 1));
        assert_eq!(
            response(&request(&boundary, json!([q(&[], false)])))["ok"],
            true
        );
        assert_eq!(
            response(&request(&(boundary + " "), json!([])))["errorCode"],
            "json_source_query_content_limit"
        );
        assert_eq!(
            response(&request("{}", json!([q(&[&"a".repeat(1023)], false)])))["ok"],
            true
        );
        let depth = format!("{}0{}", "[".repeat(65), "]".repeat(65));
        assert_eq!(
            response(&request(&depth, json!([])))["errorCode"],
            "json_source_query_invalid"
        );
        assert_eq!(
            response(&request("{}", json!([])))["jsonSourceQuery"]["locations"],
            json!([])
        );
    }
    #[test]
    fn raw_duplicate_query_fields_are_rejected_without_changing_other_domains() {
        let bytes=br#"{"protocolVersion":1,"operation":"jsonSource.locate","content":"{}","queries":[{"segments":[],"nearest":true,"nearest":false}]}"#;
        let response: Value = serde_json::from_slice(&crate::dispatch_json(bytes)).unwrap();
        assert_eq!(response["errorCode"], "json_source_query_invalid");
        let bytes=br#"{"protocolVersion":1,"operation":"jsonSource.locate","content":"{}","content":"[]","queries":[]}"#;
        let response: Value = serde_json::from_slice(&crate::dispatch_json(bytes)).unwrap();
        assert_eq!(response["errorCode"], "json_source_query_invalid");
    }
}
