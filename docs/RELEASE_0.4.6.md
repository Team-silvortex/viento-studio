# Viento Studio 0.4.6

29 December 2026 · Source release

You can now [pause a local Lese preview](LESE_HARNESS.md#pause-edit-and-resume), write part of a scene yourself and let the same rule suggest changes to the rest. This release also protects draft edits when a file changes outside Studio and makes interrupted source saves easier to review.

## Write one line and return the prose

Try [Harbor Light](test-results/field-rule-handback/story.md) in a Literature project. The [original](test-results/field-rule-handback/Harbor-Light.viento.zip) and [revision](test-results/field-rule-handback/Harbor-Light-Revision.viento.zip) are snapshots of the same work. Import them into separate destinations.

1. Open the original chapter in **Fields → Template rules**. Inspect the saved rule and allow the [local Lese worker](LESELANG_CONTROL.md#prepare-the-local-execution-tool) to check its three inputs.
2. Pause preview. Keep the outline and dialogue, then write a new line. Resume to see only the proposed prose. The rule can still read your line.
3. Use the suggestion in the draft. Undo restores the old prose and keeps the line you wrote. Save when you are ready.

The rule uses prewritten text. Keeping the outline verbatim leaves the author free to judge whether the scene still conveys the same motive. This works in one open draft with up to eight fields. Each new preview session needs its own permission. Resuming the same preview makes no new model request and keeps the original check limit.

The [CLI](LESE_HARNESS.md#replay-a-template-from-the-cli) accepts `--local-inputs --preserve f1,f2` with a draft grant and the current revision. The same choice works with [a named template rule](TEMPLATE_RULES.md#inspect-and-test-from-the-cli). The CLI returns a review without writing the file.

## Keep the draft you meant to save

- [Document editing](PROJECT_WORKFLOW.md) binds overwrite confirmation to the version you reviewed. If another save arrives, Studio leaves that version on disk and keeps your draft. Unrelated edits in Fields preserve escaped line endings in JSON and YAML.
- [Source folders](SOURCE_WORKSPACE.md#conflicts-and-recovery) and [Godot projects](GODOT_PROJECT_PREVIEW.md) distinguish drafts that already match disk from conflicts. Review an interrupted write before restoring it. When the acknowledgement is missing, check the saved state before another write.
- [Language tools](LANGUAGE_SERVICES.md) keep formatting undo available across unrelated tab changes. Find and edit preserve the exact selected occurrence across mixed line endings and multi-byte text. The updated pipe test server covers seven communication cases.
- The [offline function review](function-atlas-review.html) links a workflow to its checks and evidence. The historical membership audit stays pinned to 0.4.5. The 0.4.6 source includes the new controls without changing the historical maturity scores.

[Release verification](test-results/release-0.4.6/README.md) · [Installation status](STATUS.md#versions-and-delivery) · [Previous release](RELEASE_0.4.5.md)
