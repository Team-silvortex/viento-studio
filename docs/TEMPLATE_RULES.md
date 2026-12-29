# Reusable Lese rules for templates

[Field editing](FIELD_EDITING.md) · [Project templates](PROJECT_TEMPLATES.md) · [Lese control contract](LESELANG_CONTROL.md#template-field-drafts) · [Tested workflow](test-results/lese-harness/template-rules.md) · [Game and film example](#suggest-a-working-title)

**Source 0.4.5.** A document type can carry a Lese program and the names and kinds of its inputs. Each author chooses when to start it on one open draft. The local worker can suggest a batch of values or explain why it left the draft alone. This workflow works offline with the Lese worker and a host that supports local field inputs.

## Try the included rule

1. Create a **Software design** project from the 1.1.0 starter. Create a verification document (`验证`) and open **Fields → Template rules (1)**.
2. Review `verification-name`. Expand **Lese source**. Its first argument is `对象` (the subject) and its second is `名称` (the name). The file lists the name first. The badges show the program's order.
3. Allow the selected values to be used locally and choose **Start local preview**. An empty subject produces a short prompt. Enter `晨雾` in `对象`. Expect a suggested name of `验证 · 晨雾`. A handwritten name makes this particular rule keep the draft.
4. Choose **Use in field draft** to take the change. **Undo last fill** restores the previous values. Stop the preview, save the document and reopen it. The name you saved remains. Starting another preview requires a fresh choice.

Opening, parsing, creating or restoring a project never starts a program. Each live preview follows at most 64 checks in one field editor. New input withdraws the previous suggestion immediately. Studio waits for text composition to finish. Applying a suggestion does not trigger another run. Saving, leaving Fields or stopping ends the preview.

**Source 0.4.6.** [Pause, edit and resume](LESE_HARNESS.md#pause-edit-and-resume) also works with a named rule. To keep the verification name in this example, protect the **name** badge `f2`. The program still sees the subject and the name. If only the name would have changed, the preview offers nothing to adopt. Pausing has no effect on the saved template or the next document.

## When preview stops

| What you see | What to do |
| --- | --- |
| A required field is missing, ambiguous or has a different kind | The picker marks the affected argument. Check the current document and type. If the type has changed, remap the rule using unique fields with the required kinds. |
| The local runtime is missing | Keep editing. After [preparing the local worker](LESELANG_CONTROL.md#prepare-the-local-execution-tool), choose **Check again**. You can still inspect and edit the declaration offline. |
| Too many local requests | Wait for the request limit to clear, then choose **Check again**. Typing while paused never retries a visit. The new check reads the latest draft. |
| The source, rule or document owner changed | Keep your unsaved edits. Stop preview and reconcile the current source and type before granting a new preview. The previous suggestion has expired. |

## Make a rule

Open **Project types and templates**, choose a type and expand **Template rules**. You can start in three ways.

- **Write a rule.** Choose **Add Lese rule**, give it a rule ID and name, then select each field and choose **Add parameter**. Use **Read template fields** after changing the parser or template content. Fill in **Lese source**.
- **Keep a checked program.** In a [live field preview](LESE_HARNESS.md#keep-a-rule-live-while-editing), open **View rule → Stage for template editor**. Finish the current draft. In settings for that same project and type, choose **Add staged rule** and supply a name. The one staged program lives in memory. Switching projects clears it. Review literal text in the program before sharing the project.
- **Adapt another type.** Follow [Copy a rule to another type](#copy-a-rule-to-another-type) below.

For example, select a string title as `f1` and a string subject as `f2`. Give the rule the ID `review-title`. The following program suggests a review label and keeps the subject unchanged. It will propose replacing even a handwritten title, so check the diff.

```lese
fn main(f1: string, f2: string) =
  studio.workload.fill(f1: concat(left: "Review · ", right: f2), f2: f2)
```

The actions in settings have distinct effects.

| Action | What happens |
| --- | --- |
| **Preview parsing** | Studio checks the current template, selector paths and kinds without running a program. |
| **Test locally with template values** | One explicit trial uses the current unsaved template and a single rule. The diff or keep reason leaves both unchanged. **Stop test**, another edit or switching types retires the result. **Go to error** selects an available compiler span in the unchanged program. |
| **Save and apply** | Studio validates the declarations and publishes this type and its template under the current project revision. Existing documents keep their contents. |

Saving checks the declaration and field mapping. Test the program separately before sharing it. If another editor changes the project configuration or template, preserve your edits, reopen settings and reconcile the newer definition.

## Copy a rule to another type

Suppose the first type uses YAML and the second type is a story in Markdown. Save `review-title` on the first type. Give the story template two short sections.

```markdown
# Story

## Scene
First snow

## Review title
Provisional
```

1. On the story type, choose **Template rules → Reuse a rule from another type**. Select the saved program and choose **Match template fields**.
2. Map `f1` to `Review title` and `f2` to `Scene`. Each parameter needs its own field of the same kind. A different format requires explicit choices. For matching formats, only exact paths with the same kind can be preselected.
3. Choose **Copy as draft**. Inspect the source, change the name, and test it. Expect `Review · First snow`. Save the story type, then create a story and start its own preview.

The two copies are independent. Editing either type leaves the other intact. Changing the target template while mapping clears the choices. A stale or duplicate mapping cannot be copied.

For a same-format example, the [desktop walkthrough](test-results/lese-harness/template-rules.md#linux-desktop-walkthrough) adapts the included verification rule to Component. Both templates have a name. A component has a purpose where the original rule expects a subject. Map that field, then adjust the prompts and default name in the copy.

Choose fields by meaning. For a short episode, map `f1` to `title` and `f2` to `goal`. This keeps the JSON production identifiers outside the rule. A chapter with just one editable text field can use a one-argument rule. The [starter survey](test-results/lese-harness/template-rules.md#starter-coverage) shows which layouts could run each example.

## Suggest a working title

Use [working-title.lese](examples/working-title.lese) when the purpose of an item or an episode is clear before its name is settled. The example reads a short idea first and the title second. It suggests a provisional title only when the title is empty. It keeps any existing title, including an earlier suggestion you accepted.

| Starter and type | First argument · idea | Second argument · title |
| --- | --- | --- |
| OC game · Item (`item`) | `基本信息` → `用途` | `基本信息` → `名称` |
| OC game · Ability (`ability`) | `基本信息` → `用途` | `基本信息` → `名称` |
| Short episodes · Episode (`episode`) | `goal` | `title` |

1. On Item, [add a rule](#make-a-rule) named **Working title** with ID `working-title`. Add the two parameters in the order above and paste the file into **Lese source**. Test the empty template locally. The rule asks for a purpose or goal. Save the type.
2. Start this rule on an item in **Fields**. Enter `记录沿途的鸟鸣` in `用途` with the name blank. Review `暂名 · 记录沿途的鸟鸣`. Type `林间留声机` in `名称` yourself. The suggestion disappears and the program keeps that name.
3. In the same project, [copy the rule](#copy-a-rule-to-another-type) to Ability. Its exact paths can be preselected. Review them before saving.
4. For a different project, paste the same source into its type editor and select that type's arguments. In the short episodes preset, map `goal` and `title` explicitly. The program has no access to the episode ID, dimensions or budget.

The [recorded trials](test-results/lese-harness/template-rules-recipe.json) show four cases on each type. The file is an optional example. Saving the rule stores an independent copy of the source in the project.

## Store a declaration

Each optional `documentTypes[].fieldRules` array in `workspace.json` holds up to eight declarations. Here is a complete array for the story example.

```json
[
  {
    "id": "review-title",
    "label": "Story review title",
    "format": "sections",
    "slots": [
      { "path": ["Review title"], "kind": "string" },
      { "path": ["Scene"], "kind": "string" }
    ],
    "source": "fn main(f1: string, f2: string) =\n  studio.workload.fill(f1: concat(left: \"Review · \", right: f2), f2: f2)"
  }
]
```

- Use a unique ID per type matching `^[a-z][a-z0-9_-]{0,63}$`. A label and each path segment may contain up to 256 UTF-8 bytes of visible text. The program may contain up to 8,192 UTF-8 bytes.
- Declare one to eight distinct slots, each with one to eight literal path segments. The array order defines `f1` through `f8`. Inputs are strings, including the textual representation of a number or boolean. Outputs must round-trip through the parser with their declared kind.
- `text` identifies a field by its key, optionally preceded by its section title. `sections` identifies an eligible section by its heading. A single page's body uses `["document","Body"]` to distinguish it from a heading named `Body`. `json` and `yaml` use literal mapping keys. A slash inside a key stays within one segment.
- Array positions, split property rows, ambiguous names, media references and unsupported scalars cannot be bound. A missing or retyped slot blocks the rule. Review the path highlighted in the picker. Reordering fields and adding unrelated fields between documents are supported.
- The declaration contains no captured values, model choice, permissions or receipt. Program literals remain part of its source. Full project backups carry the declarations. Ordinary resource packages share the parser and template file without installing a program.

## Inspect and test from the CLI

Use an absolute project root and the local Lese worker. The following commands exercise the included verification type before any document has been created. Inspect the returned program before running the last command.

```sh
root=/absolute/path/to/project
set -- node scripts/leselang.mjs workload --root "$root" --template verification
"$@" --list-rules
review=$("$@" --rule verification-name --show-rule)
printf '%s\n' "$review"
revision=$(printf '%s' "$review" | node -p "JSON.parse(require('node:fs').readFileSync(0, 'utf8')).revision")
"$@" --rule verification-name --expected-revision "$revision" --allow-draft --local-inputs
```

For a saved document, replace `--template verification` with `--draft documents/verification/your-file.yaml` throughout the process. The registration determines the owning type. Listing returns slot paths and availability. Showing a rule also returns the source. Both work with an empty worker cache. Trying to run a rule in that state returns `leselang_worker_unavailable`. The final command runs one local inspection and returns `review` with ordered values or `keep` with a note. It cannot adopt changes or save. After a revision conflict, inspect again before deciding whether to run the new version.
