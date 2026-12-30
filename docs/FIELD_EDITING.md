# Field editing

[Retained Chinese reference](FIELD_EDITING.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

The field table edits existing values in the same draft used by source and section modes. Desktop, browser and Android preview support field editing; media selection remains desktop/browser-only.

## Fill selected fields with the assistant

In Studio 0.4.7, open **Fields → Fill with assistant** in an editable document. Choose up to eight scalar fields by group or name. Compare **Draft** and **Suggestion** before accepting. Existing edits outside the batch stay in place. **Undo last fill** restores changed rows until you edit one of them, accept another batch, save or leave Fields. The normal **Save** control publishes the document.

The [template guide](LESE_HARNESS.md#fill-a-template-with-lese) includes a local rule that joins two fields without sending their values to a model. The [outline, character and film check](test-results/lese-harness/workload.md) shows the same controls on three templates. Use the ordinary editor for media, long text and individual corrections.

### Live preview

In Studio 0.4.7, select **Start live preview** after checking a rule with local inputs. The marked rows supply the rule's arguments. Edit a value, then choose **Review changes** to see the affected rows. **Use in field draft** makes an undoable edit. A rule can also display a reason for keeping the current values. In that case there is nothing to accept.

The rule runs locally until you stop it, save or leave Fields. A new edit retires the previous suggestion. A conflict with an external editor leaves both copies alone. Compare the files before starting over. Try the [three-field example](LESE_HARNESS.md#keep-a-rule-live-while-editing).

### Use a rule saved with a template

Open **Fields → Template rules** to review a rule on the current document type. The numbered badges identify its arguments. Expand the code, grant access to these fields for this session and choose **Start local preview**. No model setup is required. Compare and undo changes with the same controls as a live field preview.

A named rule follows paths and scalar kinds across documents. If the picker flags a missing, duplicate or changed field, review the highlighted parameter before starting. A template change during a review blocks acceptance and preserves your draft. Reopen Fields to see the new declaration.

Use [Project types and templates](TEMPLATE_RULES.md) to write, test or adapt a rule. A manually verified rule can also be [staged from Fields](TEMPLATE_RULES.md#make-a-rule). Only the author can publish the template or save the document.

## Edit section text

When a Markdown or text template has headings and no recognized scalar fields, **Fields** shows **Section text**. Choose a blank section or one with a single line, such as the theme of an outline. Type directly or select **Fill with assistant**. A page with a single top-level title offers one **Body** row. The title stays in the source.

The editor uses literal headings from the document parser. It skips parent headings, multiple paragraphs, multi-line dialogue, lists, tables, media and fenced code. Use **Source** or **Blocks** for those parts. The next time you open Fields, a section that has grown into a multi-line passage stays in the document and leaves the short-text table.

To make your own template, put each short entry under its own heading, for example `## Setting` followed by a blank line, then `## Stakes`. Repeated headings have individual source positions. If you also define scalar fields, the table uses those fields. Section text stays out of World metadata.

## Use the table

1. Open a document, enter editing, and choose Field editing. New documents may enter it after loading a template.
2. Edit multiline text, validated numbers or boolean choices. Search field names/values, collapse groups and inspect changed fields only.
3. **Reset** restores a row to its value when you opened Fields or last saved.
4. Save explicitly. Desktop/browser also support Ctrl/Cmd+S and Ctrl/Cmd+Enter inside fields. IME candidate confirmation never triggers Save.

The three modes share one draft. Switching the interface language keeps the current field and selection. Author field names, group labels and prose remain untranslated. Project-defined field groups take precedence over heading grouping.

**Source 0.4.7.** When saving or restoring a row removes it from **Modified only**, keyboard focus returns to the checkbox. Press Space to show all rows. If a text query hid the row, focus returns to Search. A save with an invalid number reveals the first invalid row. Correcting the last one clears the warning without saving.

In a text or number field, **Reset** is a single undoable edit in the tested browser. When you find a row by value and edit that value, you can still click **Reset** or press Tab then Space. Undo brings back your draft, including line breaks in a multiline field. Redo restores the saved value. Neither command saves the document. If the text control cannot perform the replacement, check the message and the current field before continuing.

If you visit Source or Blocks and return without editing, Studio checks the fields again. When the file, draft and whole table still match, the tested browser keeps your filter, field selection and undo history. If **Modified only** now hides every row, press Space on the focused checkbox to reveal them.

If you change another paragraph and return, Studio tries to follow the same named field. An unchanged value keeps its selection, including a backward selection. If the name is missing or ambiguous, the filter gets focus so you can choose a row. Two identical values alone cannot identify the intended row. If you have already moved to the directory search while the fields load, you can finish typing there.

Edits can alternate between rows. If **Modified only** hides the next row you want to redo, turn the filter off and return to a text field before pressing `Ctrl/Cmd+Shift+Z` again. Typing a different edit starts a new branch. Confirm both values before saving.

Two fields with the same name in a group have position labels such as **Notes (1/2)** and **Notes (2/2)**. Filtering keeps these numbers. They identify rows in the current table and never change the headings in your document.

Adding a second line or a picture can move a short section out of Fields. After returning from Source or Blocks, check that section in the full draft. The other sections keep their individual reset values when Studio can confirm their positions and reproduce the exact text. Resetting all visible rows may still leave unsaved changes outside the table.

A row that now has a different meaning, such as a media reference whose type changed, gets a fresh reset point. Other rows keep theirs if Studio can identify them and reproduce the draft exactly. Rebuilding the table can clear native undo. Changing the source, changing the target or reopening the file starts a new field session. A save in any mode establishes the next reset point.

Editing an escaped JSON or YAML string retains the line breaks within unchanged passages. Changing a YAML block scalar converts the value to a quoted string and keeps any comment beside the block marker. **Reset** restores the original spelling before you save.

## Formats and fidelity

| Format | Editable table values |
| --- | --- |
| Markdown/TXT | Parser-recognized named fields grouped by project rules or sections |
| Multiline property lists | Individual numeric modifiers or named entries matching reading layout |
| JSON/YAML | Recursive string, numeric and boolean leaf values identified by paths |

Prose allowlists still protect dialogue from being guessed as properties. Add/delete fields, change type or restructure arrays/objects in source mode. Section editing of new documents requires an initial save.

Only changed value ranges are rewritten; untouched text, names, spaces, comments, BOM and line endings remain exact. Large integers avoid floating-point conversion. Changed YAML multiline strings use escaped quoted values while preserving adjacent field boundaries. Anchors, aliases, custom tags, nulls and empty collections remain in source with a source-mode explanation. Invalid numbers or malformed/over-limit structures keep the draft and prevent field saving.

**Source 0.4.6.** A JSON or YAML string can contain escaped `\r\n` or `\r` characters. Fields displays them as line breaks. Opening the table, restoring the row, undoing a fill or saving a different field keeps the original escapes. Use **Source** to change the escape spelling directly.

## Media and conflicts

On desktop and in a browser, choose a visible text field to [insert a media marker](MEDIA_RESOURCES.md#draft-behavior-and-syntax) or replace an existing media object's `src` with a same-kind reference. Android preserves archive bytes and references but has no asset picker or playback integration.

Save uses the [ordinary conflict controls](PROJECT_WORKFLOW.md#6-save-and-inspect-the-result). Review the version before overwriting. If saving succeeds but the preview fails to refresh, refresh the preview separately. Android keeps recovery drafts for each workspace. On desktop, save or explicitly discard a draft before closing.

**Source 0.4.7.** You can filter by an old value and replace it in place. When a keyboard save opens the conflict dialog, **Keep draft** or **Cancel** on the overwrite confirmation keeps this row, the filter and the text selection. On leaving the row, the search applies to its new value. Clear the filter to see it again. Loading the latest file discards the draft and opens the verified text in **Source**.

See [Engine](../engine/README.md), [Testing](TESTING.md) and the original [field implementation report](FIELD_EDITING_b.4.3.md) for earlier scoped evidence.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="字段编辑"></a>
<a id="使用"></a>
<a id="格式与边界"></a>
<a id="素材与保存"></a>
