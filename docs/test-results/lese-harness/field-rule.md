# A live Lese rule in Fields

28 December 2026 · Working tree after 0.4.4 · [Try it](../../LESE_HARNESS.md#keep-a-rule-live-while-editing) · [Browser record](field-rule.json) · [Tested program](../../../scripts/tests/fixtures/leselang-field-label.lese)

An author wants labels in the form `code · title` unless someone has written a label already. The [browser check](../../../scripts/tests/leselang-field-rule-smoke.mjs) starts in **Fields → Fill with assistant** on a disposable Markdown document. The host fixture checks the exact card before returning a short Lese program. Its only inputs from the author are the goal and the three selected descriptors in document order.

![The English field editor offers a label while the original value stays blank](field-rule-preview.png)

| Author action | Observed result |
| --- | --- |
| Select Label, Title and Code in reverse order and allow local arguments | The worker binds Code, Title and Label to `f1`, `f2` and `f3`. A missing code yields a reason to wait. Enter does not activate the rule. |
| Start preview, then quickly replace the code three times | One new check suggests `H-03 · 晨雾`. Only the changed row appears. Typing a custom label withdraws the action and keeps the text. |
| Clear the label and compose a new title | Chrome composition stays pending for 550 ms with no check. Committing `夕照` generates one new preview. The test drives Chrome's composition events directly. |
| Enter an invalid number in Copies | The number stays focused. The preview cannot be taken. Correcting it enables a fresh check. |
| Accept and undo at [390 px in Chinese](field-rule-narrow.png) | The changed row receives focus. Adoption does not trigger another run. Undo restores the prior value while the separately edited Copies and Notes remain. The workspace file fingerprint stays the same. |
| Bind [a guide character](../../../scripts/tests/fixtures/leselang-visible-guide.lese) with text, a switch and a number | The initial result matches the existing name and still permits live preview. Hiding the guide and setting level zero produce separate reasons to keep it. At [320 × 568](field-rule-guide.png), level 8 offers `Guide #8` and the full action is visible above the footer. Undo keeps the later visibility change and level. |
| Stop, then use a manual reply at [320 px in Japanese](field-rule-japanese.png) | The toolbar, rule and action fit. Growing the title to 1,080 characters and shortening it keeps the input visible and the caret in place. Switching to Source ends the binding. |
| Rebind, accept, save and reload | One ordinary save preserves the document ID, complete expected bytes, BOM, CRLF, trailing spaces and unrelated edits. No rule resumes automatically. A new manual check recognizes the existing label. |
| Modify the saved file between review and acceptance | The earlier suggestion expires. The local draft and external bytes both survive. More typing cannot revive the invalid binding. |

The entire run recorded **one synthetic provider request, 25 local VM checks and one explicit document save**. Those checks include new manual turns, activations and edits across several sessions. The program does not watch files. The editor reads the source at inspection and handoff. It never writes through the assistant or World routes.

## Repeat on a source checkout

Use the [pinned Rust worker](../../LESELANG_CONTROL.md#prepare-the-local-execution-tool) in the standard tool cache. Select a fresh output path under `/tmp` for each browser run, or let the script allocate one.

```sh
VIENTO_LESELANG_TEST_WORKER=/absolute/path/to/leselang-agent-worker \
  node --test scripts/tests/leselang-field-rule.test.mjs
node scripts/tests/leselang-field-rule-smoke.mjs /usr/bin/google-chrome
node scripts/tests/leselang-workload-smoke.mjs /usr/bin/google-chrome
```

The [focused tests](../../../scripts/tests/leselang-field-rule.test.mjs) also exercise CLI revision checks, duplicate labels, malformed replies, permission withdrawal, expired reviews, cancellation during readback, timeout, late completion and the 64-check limit. The existing outline, character and shot workflow passed on the same application source.

An empty tool cache exposed an inconsistency in the section CLI test. It discovered the supplied test worker but looked in the default cache when issuing the command. The template suites now [select that worker explicitly](../../../scripts/tests/helpers/leselang-property-fixture.mjs) for each in-process CLI test and restore the prior setting afterward. The empty-cache rerun passed all 193 selected checks. The separate [import and packaging checks](../../TESTING.md#check-import-direction) passed all 13 checks. These selections overlap.

## Application regression

The final `npm run check -- --app-only` run used the same application fingerprint as the [browser record](field-rule.json) in a separate checkout with an empty user cache. It ran 1,113 test files. Of 12,276 cases, 11,589 passed, 687 were skipped and none failed or were cancelled. The 45 `leselang-*.test.mjs` files accounted for **517 passes and zero skips**, including all nine live rule tests. No skips occurred in the 24 files selected for the editor and import checks either. The skipped cases include optional Godot, Bevy and native parity runs.

**Scope.** Linux source checkout, Chrome 159, LeseLang 0.5.1 Rust VM protocol 4. The browser test used an offline provider fixture and manual replies. The host storage and archive tests used cached Rust examples whose source matched this checkout. Their application package version was 0.4.2. An installed GUI, Android device, OS input method, real provider and cross-document automation remain outside this run.
