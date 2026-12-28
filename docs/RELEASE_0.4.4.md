# Viento Studio 0.4.4

28 December 2026 · Source release

Open **AI assistant** to discuss a character, or go to **Fields → Fill with assistant** to try an idea on the page. You can now reuse the same Lese program with new local inputs across characters, outlines, shots and your own document types.

## Try a rule on a shot

1. Create a shot, enter a number and a scene, then select those two fields in source order. Choose **Manual verification** and enable local inputs. The [two-field example](LESE_HARNESS.md#run-a-rule-against-local-values) needs the [local Lese worker](LESELANG_CONTROL.md#prepare-the-local-execution-tool) and no account.
2. Compare the draft and suggestion. **Use in field draft** returns the values to the editor. **Undo last fill** restores the previous values while preserving unrelated edits. Save when ready.
3. Change the inputs and try the copied program again. The worker computes the new text locally. The [editor walkthrough](test-results/lese-harness/workload.md) shows the result with two sets of inputs.

A visit covers up to eight fields. A template without scalar fields can expose [short sections](FIELD_EDITING.md#edit-section-text) under their headings. Use the ordinary editor for multiline dialogue, embedded media and structural changes.

## Choose who supplies the reply

The default editor accepts local replies. A host can [offer several models](LESE_HARNESS.md#choose-a-model) or opt into the [Node Responses adapter](LESE_HARNESS.md#openai-responses-in-a-node-host). Switching models keeps the unsent message and withdraws the old review and grants. The host supplies credentials. Studio ships no provider account or background watcher.

[Conversation](LESE_HARNESS.md#chat-with-the-built-in-assistant), [single-property suggestions](LESE_HARNESS.md#try-a-suggestion) and template edits each have their own permissions. A template request shares the goal and selected field descriptions. Optional local inputs stay with the worker. The author controls saving.

## Return to the intended build

- [Edit an input map](PROJECT_ASSEMBLY.md#project-keyboard-input-maps) without carrying a stale review into a different draft. Assembly saves recheck the selected source and members.
- [Return to Build and run](PROJECT_BUILD.md) with a fresh check of the target, dependencies and diagnostics. A late reply cannot select an obsolete plan.
- [Choose a generated project](BACKEND_PROJECTS.md) by its build ID. If the selection reply is lost, Studio checks the current target before enabling Run.

[Release checks](test-results/release-0.4.4/README.md) · [Installed versions](STATUS.md#versions-and-delivery) · [Previous release](RELEASE_0.4.3.md)
