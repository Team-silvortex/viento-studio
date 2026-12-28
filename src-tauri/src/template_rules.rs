//! Workspace creation and archive restore validate declarations as data.
//! The native library never interprets a template program or grants its use.
use serde::Deserialize;
use serde_json::Value;
use std::collections::HashSet;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Rule<'a> {
    id: &'a str,
    label: &'a str,
    format: &'a str,
    slots: Vec<Slot<'a>>,
    source: &'a str,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Slot<'a> {
    #[serde(borrow)]
    path: Vec<&'a str>,
    kind: &'a str,
}

fn name(text: &str) -> bool {
    !text.is_empty()
        && text.len() <= 256
        && text.trim() == text
        && !text.chars().any(|ch| {
            ch.is_control()
                || matches!(ch, '\u{ad}' | '\u{600}'..='\u{605}' | '\u{61c}' | '\u{6dd}'
                | '\u{70f}' | '\u{890}'..='\u{891}' | '\u{8e2}' | '\u{180e}'
                | '\u{200b}'..='\u{200f}' | '\u{2028}'..='\u{202e}' | '\u{2060}'..='\u{2064}'
                | '\u{2066}'..='\u{206f}' | '\u{feff}' | '\u{fff9}'..='\u{fffb}' | '\u{110bd}'
                | '\u{110cd}' | '\u{13430}'..='\u{1343f}' | '\u{1bca0}'..='\u{1bca3}'
                | '\u{1d173}'..='\u{1d17a}' | '\u{e0001}' | '\u{e0020}'..='\u{e007f}')
        })
}

pub(super) fn validate(value: &Value) -> super::Result<()> {
    const INVALID: &str = "模板联动规则无效，请检查标识、名称、字段和 Lese 源码。";
    let entries = value.as_array().filter(|v| v.len() <= 8).ok_or(INVALID)?;
    let mut ids = HashSet::new();
    for entry in entries {
        let rule = Rule::deserialize(entry).map_err(|_| INVALID)?;
        if !entry.is_object()
            || !rule.id.starts_with(|c: char| c.is_ascii_lowercase())
            || rule.id.len() > 64
            || !rule
                .id
                .bytes()
                .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || matches!(c, b'-' | b'_'))
            || !ids.insert(rule.id)
            || !name(rule.label)
            || !matches!(rule.format, "text" | "sections" | "json" | "yaml")
            || rule.source.trim().is_empty()
            || rule.source.len() > 8192
            || rule.source.contains('\0')
            || !(1..=8).contains(&rule.slots.len())
        {
            return Err(INVALID.into());
        }
        let mut paths = HashSet::new();
        for (i, slot) in rule.slots.into_iter().enumerate() {
            if !entry["slots"][i].is_object()
                || !matches!(slot.kind, "string" | "number" | "boolean")
                || !(1..=8).contains(&slot.path.len())
                || slot.path.iter().any(|segment| !name(segment))
                || !paths.insert(slot.path)
            {
                return Err(INVALID.into());
            }
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn template_rules_are_bounded_named_data_only() {
        let one = json!({"id":"label","label":"表示名","format":"yaml",
            "slots":[{"path":["card","title"],"kind":"string"}],"source":"fn main() = 1"});
        validate(&json!([one])).unwrap();
        validate(&json!([])).unwrap();
        for bad in [json!(null), json!([one, one]), json!(vec![one.clone(); 9])] {
            assert!(validate(&bad).is_err());
        }
        for (path, bad) in [
            ("/id", json!("A")),
            ("/label", json!("bad\u{202e}")),
            ("/format", json!("run")),
            ("/source", json!("大".repeat(2731))),
            ("/slots/0/kind", json!("path")),
            ("/slots/0/path", json!([])),
            ("/slots/0/path/1", json!("  ")),
            ("/slots/0", json!([["card"], "string"])),
            ("/slots", json!([one["slots"][0], one["slots"][0]])),
        ] {
            let mut record = one.clone();
            *record.pointer_mut(path).unwrap() = bad;
            assert!(validate(&json!([record])).is_err(), "{path}");
        }
        for path in ["", "/slots/0"] {
            let mut record = one.clone();
            record.pointer_mut(path).unwrap()["autoRun"] = json!(true);
            assert!(validate(&json!([record])).is_err());
        }
    }
}
