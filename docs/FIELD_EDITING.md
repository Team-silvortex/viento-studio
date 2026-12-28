# Field editing

[Retained Chinese reference](FIELD_EDITING.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

The field table edits existing values in the same draft used by source and section modes. Desktop, browser and Android preview support field editing; media selection remains desktop/browser-only.

## Fill selected fields with the assistant

In Studio 0.4.4, open **Fields → Fill with assistant** in an editable document. Choose up to eight scalar fields by group or name. Compare **Draft** and **Suggestion** before accepting. Existing edits outside the batch stay in place. **Undo last fill** restores changed rows until you edit one of them, accept another batch, save or leave Fields. The normal **Save** control publishes the document.

The [template guide](LESE_HARNESS.md#fill-a-template-with-lese) includes a local rule that joins two fields without sending their values to a model. The [outline, character and film check](test-results/lese-harness/workload.md) shows the same controls on three templates. Use the ordinary editor for media, long text and individual corrections.

## Edit section text

When a Markdown or text template has headings and no recognized scalar fields, **Fields** shows **Section text**. Choose a blank section or one with a single line, such as the theme of an outline. Type directly or select **Fill with assistant**. A page with a single top-level title offers one **Body** row. The title stays in the source.

The editor uses literal headings from the document parser. It skips parent headings, multiple paragraphs, multi-line dialogue, lists, tables, media and fenced code. Use **Source** or **Blocks** for those parts. The next time you open Fields, a section that has grown into a multi-line passage stays in the document and leaves the short-text table.

To make your own template, put each short entry under its own heading, for example `## Setting` followed by a blank line, then `## Stakes`. Repeated headings have individual source positions. If you also define scalar fields, the table uses those fields. Section text stays out of World metadata.

## Use the table

1. Open a document, enter editing, and choose Field editing. New documents may enter it after loading a template.
2. Edit multiline text, validated numbers or boolean choices. Search field names/values, collapse groups and inspect changed fields only.
3. Restore on a row resets it to the current field session's baseline; a successful save establishes a new baseline.
4. Save explicitly. Desktop/browser also support Ctrl/Cmd+S and Ctrl/Cmd+Enter inside fields. IME candidate confirmation never triggers Save.

Mode/language changes preserve the shared draft, focus and selection. Author field names, group labels and prose remain untranslated. Project-defined field groups take precedence over heading grouping.

## Formats and fidelity

| Format | Editable table values |
| --- | --- |
| Markdown/TXT | Parser-recognized named fields grouped by project rules or sections |
| Multiline property lists | Individual numeric modifiers or named entries matching reading layout |
| JSON/YAML | Recursive string, numeric and boolean leaf values identified by paths |

Prose allowlists still protect dialogue from being guessed as properties. Add/delete fields, change type or restructure arrays/objects in source mode. Section editing of new documents requires an initial save.

Only changed value ranges are rewritten; untouched text, names, spaces, comments, BOM and line endings remain exact. Large integers avoid floating-point conversion. Changed YAML multiline strings use escaped quoted values while preserving adjacent field boundaries. Anchors, aliases, custom tags, nulls and empty collections remain in source with a source-mode explanation. Invalid numbers or malformed/over-limit structures keep the draft and prevent field saving.

## Media and conflicts

On desktop/browser, insert a media marker at a text-field caret, or replace an existing media object's `src` with a same-kind stable reference. Android preserves archive bytes/references but has no asset picker/access/playback integration.

Save uses the ordinary revision conflict checks. A conflict retains the draft; resolve it instead of repeatedly forcing Save. Index-refresh failure is distinguished from source-write failure. Android additionally keeps workspace-isolated recovery drafts; desktop closing still requires save or explicit discard.

See [Engine](../engine/README.md), [Testing](TESTING.md) and the original [field implementation report](FIELD_EDITING_b.4.3.md) for earlier scoped evidence.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="字段编辑"></a>
<a id="使用"></a>
<a id="格式与边界"></a>
<a id="素材与保存"></a>
