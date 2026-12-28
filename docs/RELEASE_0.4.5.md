# Viento Studio 0.4.5

28 December 2026 · Source release

You can now [save a Lese rule on a document type](TEMPLATE_RULES.md) and reuse it as you write. A rule can suggest changes to several fields or tell you why it kept the current text. After you start a preview, the [local Lese worker](LESELANG_CONTROL.md#prepare-the-local-execution-tool) checks new input without asking a model for another reply.

## Try it in Fields

1. Start a **Software design** project and create a verification document. Open **Fields → Template rules** and inspect the included `verification-name` program.
2. Allow the selected values to be used locally and start the preview. Type `晨雾` in `对象`. With `名称` empty or still set to `新建验证`, the rule suggests `验证 · 晨雾`. Type your own name instead and the rule keeps it.
3. Clear the name to review the suggestion again. **Use in field draft** changes the draft. **Undo last fill** restores the previous values. Choose **Save** to publish the document.

Each new edit retires the old suggestion. The preview waits for text composition to finish and ends when you stop it, save or leave Fields. If another editor changes the file, Studio keeps your local edits and rejects the outdated result.

## Take a rule to another template

In **Project types and templates → Template rules**, write a program, [stage one from a live preview](LESE_HARNESS.md#keep-a-rule-live-while-editing) or copy one from another type in the project. Map each argument to a field, test with the unsaved template and review the result before saving the type. A copy has its own source and mappings.

Try the [working title example](TEMPLATE_RULES.md#suggest-a-working-title) on a game item, an ability or a short episode. The same [program](examples/working-title.lese) can read a purpose and name in one template and a goal and title in another. The [CLI](TEMPLATE_RULES.md#inspect-and-test-from-the-cli) can inspect the declaration and run a single preview.

## What travels with the project

A type can carry up to eight programs, each with one to eight typed field paths. Full project backups include the declarations. Preview grants and live sessions end locally. Opening a project or restoring a backup never starts a rule. Resource packages omit programs.

The Software design starter advances to 1.1.0. Existing projects retain their own templates. You can add rules to them explicitly.

[Release checks](test-results/release-0.4.5/README.md) · [Desktop walkthrough](test-results/lese-harness/template-rules.md#linux-desktop-walkthrough) · [Installed versions](STATUS.md#versions-and-delivery) · [Previous release](RELEASE_0.4.4.md)
