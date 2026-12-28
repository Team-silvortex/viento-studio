# AI assistant verification

28 December 2026 · Linux x86_64 · working tree after 0.4.3, based on `32ca8a41` · Chrome 159.0.8154.112 · local LeseLang 0.5.1 Rust worker, protocol 4

[Author guide](../../LESE_HARNESS.md#chat-with-the-built-in-assistant) · [Checks, source fingerprint and synthetic examples](assistant.json) · [Discussion](assistant-discussion.png) · [Narrow field comparison](assistant-field.png)

The editor opened from a local source checkout. Every run used a new synthetic project or a text-only visit with no project. No author files, release builds or installed applications were used. The desktop session check exercises the private Node host in Chrome. It does not establish installed Tauri or device support.

## What the author could do

| Entry | Observed result |
| --- | --- |
| Editor toolbar → AI assistant | Manual replay retained a long paste, checked Lese, showed plain text and preserved the unsent question across closing. IME composition did not submit. The test covered Chinese, English, Japanese and widths down to 320 CSS pixels. |
| Discussion → Quote exchange | Only the selected question and answer reached the next card. A refusal retained usage. One explicitly authorized compiler repair produced a verified answer. A stopped adapter returned late and could not replace the next answer. |
| Assistant → Choose field → Open in assistant | An approved read of `100` led to `125`. A previous review lost its action. Adoption changed the input only. Preview left the project intact. One explicit apply changed only the selected scalar and derived indexes. Reopening the same field showed `125`. |
| Source editor with an unsaved draft | Discussion remained available. The card excluded the unsaved text, project name and saved value. Field picking was disabled. Ctrl+S inside the dialog left the source draft untouched. |
| Private desktop startup | Zero provider requests on open. One question, one quoted follow-up and a read plus suggestion used four slots. Reload cleared the thread. A fifth attempt was refused before the driver. The complete project fingerprint stayed unchanged. |
| Existing field suggestion and ordinary editor | A lost save response led to a fresh read without another write. Explicit undo restored the original BOM, CRLF and trailing space. A later external line change blocked stale undo. |

An early run exposed a toolbar race. Clicking as the project capabilities loaded could hit the adjacent control. The launcher now waits for a loaded project. The private session rerun used the regular startup and actual button without substituting page code. A standalone offline driver also tests controlled delayed replies and errors.

## Two live discussion and field checks

A private host connected the existing Responses adapter to exactly three synthetic author messages per model. The first asked for a short Chinese description of a landing after rain. The second quoted that answer for translation. The third authorized one read of the selected character name and asked to append `·夜航`. Each model used four requests. Each returned a checked answer, translation, read and replacement. Each suggestion changed `旅人` to `旅人·夜航` in the draft. The author clicked ordinary preview and stopped. There was no apply request and every project file matched its initial bytes.

| Model | Requests | Input tokens | Output tokens | Estimated USD |
| --- | ---: | ---: | ---: | ---: |
| gpt-6.1-terra | 4 | 857 | 165 | 0.001682 |
| gpt-6.2-sol | 4 | 857 | 104 | 0.002754 |
| Total | 8 | 1,714 | 269 | 0.004436 |

The estimate uses the [standard token prices](https://developers.openai.com/api/docs/pricing) checked for these short requests. Input and output were USD 1 and 5 per million tokens for Terra and USD 2 and 10 for Sol. Receipts reported no cached input. The numbers cover only this small dialog check. They do not measure general model quality, billing adjustments or historical study costs.

The live runs preceded the final refinements to shared input feedback, availability during source editing and startup guards. The final source fingerprint in the JSON belongs to the offline runs. No live calls were repeated for those changes. Provider selection and a durable budget remained in the trusted test host. The source editor does not look up a key or configure a paid service.

## Ownership and interruption review

| Coordinate | Authority and observation |
| --- | --- |
| Logical validity (L) | One project generation, originating field and active turn. Stop, dismissal, replacement or disposal retire authority immediately. The owning editor rechecks selection and revision on handoff. |
| Execution (E) | The model adapter and worker may outlive a stopped turn. The portable timeout test holds an adapter beyond the deadline. Cancellation cannot establish remote exit. |
| Reclamation (R) | The private bridge keeps its single physical slot until the driver settles. The disconnect test blocks a second request until then. Shutdown rejects new work. |
| Result (C) | A checked discussion yields plain text. A review is consumed before reinspection. Only the ordinary author controls preview and publication. Neither the assistant nor its VM registry receives an apply permit. |
| External effects (S) | The host reserves an identifier before dispatch. An unknown provider result consumes a slot. There is no automatic retry. A lost save response requires saved-source readback. |
| Input (I) | IME, reply paste, unsent question, field draft and original text are distinct. Clearing a chat preserves an unsent question. Switching projects or retiring a field drops its thread and grants. |

The [session checks](../../../scripts/tests/leselang-assistant-session.test.mjs), [private host checks](../../../scripts/tests/desktop-assistant.test.mjs), [deadline checks](../../../scripts/tests/leselang-model-port.test.mjs) and [typed CLI checks](../../../scripts/tests/leselang-assistant.test.mjs) cover these boundaries. Remote cancellation, invoicing and restart recovery of a production provider are unverified.

## Repeat offline

Prepare the [local worker](../../LESELANG_CONTROL.md#prepare-the-local-execution-tool). Point `VIENTO_LESELANG_TEST_WORKER` at its absolute executable path for the native test cases. Set `CHROME` to the local browser executable. Use a disposable environment with loopback access and no provider credentials.

```sh
node --test --test-concurrency=2 scripts/tests/leselang-assistant*.test.mjs \
  scripts/tests/desktop-assistant.test.mjs scripts/tests/leselang-model-port.test.mjs \
  scripts/tests/studio-system-ui.test.mjs scripts/tests/editor-lifecycle.test.mjs
node scripts/tests/leselang-assistant-smoke.mjs "$CHROME"
node scripts/tests/leselang-assistant-desktop-smoke.mjs "$CHROME"
VIENTO_HARNESS_DRIVER=pinned VIENTO_HARNESS_LOST_REPLY=1 \
  node scripts/tests/leselang-harness-smoke.mjs "$CHROME"
node scripts/tests/world-property-author-smoke.mjs "$CHROME"
```

The two assistant scripts compare the application source fingerprint before and after the run. They write screenshots and JSON to separate temporary directories. The local driver returns only synthetic replies. The [CLI example](../../LESE_HARNESS.md#try-a-discussion-from-the-cli) can also run without a project or provider.
