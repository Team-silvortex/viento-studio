# A reusable Lese program in the field editor

On 2026-12-28 the [browser workflow](../../../scripts/tests/leselang-workload-smoke.mjs) drove an authenticated local desktop session from a disposable Linux checkout after 0.4.3. It used Chrome 159, a pinned LeseLang 0.5.1 Rust worker with protocol 4, synthetic author data and [two offline providers](../../../scripts/tests/fixtures/leselang-workload-host.mjs). The [run log](workload.json) records the application source fingerprint, steps, observed POST routes and browser version. No provider account or paid request was involved.

## Reuse the program

The author asked for the shot number before the scene name. Paper Lab received the goal and two field descriptors. With local inputs enabled, Studio bound the selected values to the same program on two separate visits.

```lese
fn main(f1: string, f2: string) = studio.workload.fill(f1: f1, f2: concat(left: f1, right: concat(left: " · ", right: f2)))
```

| Visit | Local values | Reviewed scene | Additional driver requests |
| --- | --- | --- | --- |
| Rules | `S-07`, `渡口` | `S-07 · 渡口` | 1 |
| Manual, same program on an unsaved edit | `S-08`, `堤防` | `S-08 · 堤防` | 0 |

The author enabled local inputs again for replay. The driver fixture required the exact descriptor-only request. The test checked the card and program for unintended values and verified that undo restored `堤防`. Neither run changed the saved shot.

![Two local inputs and the returned Lese rule](workload-rule.png)

![Manual replay on different unsaved inputs](workload-rule-replay.png)

## Template coverage

The [catalog test](../../../scripts/tests/leselang-template-sections.test.mjs) opened every built-in document template, selected its available rows and ran a fresh real Rust visit. A single offline driver generated a parameterized program from slot descriptors. The test verified the output, took the batch into memory and reparsed the exact candidate. The counts below describe the current templates with their initial contents.

| Package | Document templates | Using section text | Selected slots |
| --- | ---: | ---: | ---: |
| Blank | 1 | 1 | 1 |
| Game | 8 | 5 | 28 |
| Literature | 7 | 6 | 20 |
| Drama | 6 | 3 | 18 |
| Film | 8 | 4 | 32 |
| Software design | 5 | 2 | 12 |
| **Total** | **35** | **21** | **111** |

An initial check exposed four lines of screenplay cues as a single paragraph. The final projection skips multi-line text. Separate cases preserve cues, mixed line endings, titles, duplicate labels, media, tables and code. Template coverage here is a parser and VM check. The three browser cases below additionally exercise creation and saving.

## Change templates and take over

The project registered the outline, character and shot types from [the literature, game and film template packages](../../../scripts/lib/project-templates.json). All three use the same assistant and the same field editor.

| Exercise | Observation |
| --- | --- |
| Literature outline in Chinese | A parameterized local program changed the theme and point of view. A third manually written section survived. All five sections reopened under the original headings. |
| Character in Chinese | Reverse selection still bound slots in source order. Switching models retired a review. After accepting two values, batch undo restored the original draft and preserved a later edit in a third row. A manual change to a filled row retired the next undo. |
| Film shot in English at 390 px | A second provider reused the ID `compact`. The selected provider supplied six shot values. Keyboard focus reached the comparison. The file remained untouched through adoption. |
| Author save and reopen | Three explicit saves registered the documents. The test compared the exact sources on disk and reopened them by identity in the editor. |
| Conflict in Japanese at 320 px | Stopping a manual turn preserved the goal. Revising it consumed the review. An external save before adoption invalidated a fresh offer. The unsaved field and the external bytes both survived. |

![Five short outline sections in Fields after handoff](workload-outline-fields.png)

![Six fields in a narrow English review](workload-shot-narrow.png)
![Japanese warning after an external edit](workload-manual-conflict.png)

The session made five offline driver requests, 16 inspections and nine local program checks. Three ordinary document saves were observed. There were no World command or Lese apply requests, and the browser reported no errors.

## Repeat offline

Prepare the [local execution tool](../../LESELANG_CONTROL.md#prepare-the-local-execution-tool) and dependencies. Use a disposable checkout with loopback access. Set `VIENTO_LESELANG_TEST_WORKER` to the prepared worker’s absolute path for the native unit tests. Set `CHROME` to your local Chrome launcher. The recorded Linux run used a wrapper that retained the Chrome sandbox and blocked external name resolution. Use a fresh path under `/tmp` for each output directory.

```sh
node --test --test-concurrency=2 scripts/tests/leselang-workload.test.mjs \
  scripts/tests/leselang-template-sections.test.mjs scripts/tests/field-draft.test.mjs \
  scripts/tests/leselang-assistant-models.test.mjs scripts/tests/desktop-assistant.test.mjs \
  scripts/tests/editor-fields.test.mjs scripts/tests/editor-lifecycle.test.mjs \
  scripts/tests/studio-system-ui.test.mjs
VIENTO_ASSISTANT_OUTPUT="/tmp/viento-template-$$" \
  node scripts/tests/leselang-workload-smoke.mjs "$CHROME"
```

The [workload cases](../../../scripts/tests/leselang-workload.test.mjs) also exercise a software project template, typed output, exact source preservation, permissions, cancellation, stale revisions, local arguments and bounded compiler correction. The [catalog checks](../../../scripts/tests/leselang-assistant-models.test.mjs) cover ambiguous choices, driver routing and loss of authority. Try the [CLI rule](../../LESE_HARNESS.md#replay-a-template-from-the-cli) and the [model selector](../../LESE_HARNESS.md#register-choices-in-a-host) independently.

The optional [mobile storage case](../../../scripts/tests/mobile-platform.test.mjs) also passed on Linux with `VIENTO_MOBILE_STORE_BIN` pointing to a cached 0.4.2 Rust example. The storage sources, template catalog and dependency versions matched the current checkout. This tests the shared section projection and storage bridge only.

This check covers a source checkout and a private host. It makes no claim about external model quality, the installed GUI, a phone, production credentials, long-running agent sessions or automatic saving.
