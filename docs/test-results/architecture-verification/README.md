# Architecture and editor regression checks

[Architecture](../../ARCHITECTURE.md) · [Choose related tests](../../TESTING.md#choose-related-tests) · [Lese field visits](../../LESE_HARNESS.md) · [Results](checks.json)

Linux x86_64, 27–28 December 2026. These checks cover the 0.4.2 working tree after the editor and host split, the first provider-independent Lese visit and the input validation follow-up. All editor sessions used disposable projects and private build directories. The installed editor and personal projects stayed untouched.

For model integration, start with the [two driver examples](../lese-harness/embedding.md). Their only shared inputs are a bounded card and local request controls. The editor owns selection, review, publication and readback. The checks below also cover the parts of the host shared with ordinary editing and playtests.

## What changed for development

| Question | Result | Where to check |
| --- | --- | --- |
| Can I change a browser module without shipping a server helper? | Direct imports from `web/` into `scripts/` fell from 12 to zero. The final analysis covered 987 modules, 4,222 static edges and 4,239 edges including literal dynamic imports. Both graphs were acyclic with all modules present and zero imports from the engine into a host. | [Import checks](../../TESTING.md#check-import-direction) |
| What happens when panels request the same saved scene? | Three batches of overlapping reads went from 15 captures per batch to one. The first batch after a source change also took one new capture. Seventeen serial calls still captured independently. Twelve successes and five diagnostics matched the previous results on both source versions. | [Inspection boundaries](../host-inspection-boundaries/README.md) |
| What loads before a mobile user opens the editor? | The static library entry went from 172 modules and 2,349,190 bytes to 10 modules and 1,367,304 bytes. The actual first load went from 173 to 11 scripts including the test bridge. Engine and YAML code stayed out of the initial list. | [Mobile library](../../../mobile/README.md) |
| What belongs in the desktop build? | Switching only the packaging rule removed 26 development files and 220,441 bytes. The prepared application kept the editor, CLI and worker entry points. The final runtime has 1,455 files and 15,074,447 bytes, including the new field workflow. | [Runtime inputs](../../../desktop/runtime-files.mjs) and [stage verification](../../../desktop/stage-linux.mjs) |
| How do I select a first test group? | The related-test selector found 12 test files for 12 harness inputs. All 235 tests passed. It also listed four workflows to exercise separately. A change to the shared mobile error adapter selected six files and 73 tests. | [Related checks](../../../scripts/tests/related.mjs) |

The byte totals describe uncompressed files. They give no startup-time, memory, APK-size or network benchmark. The graph covers the imports the analyzer can resolve. The shared scene reader only coalesces overlapping requests for an eligible capture.

## Check the current application result

The baseline command was `npm run check -- --app-only --case-report "$reports/app.json"`. It checked the version, 2,522 JavaScript files and the document API contract before running 1,102 test files. There were **12,087 tests**. Of these, 11,412 passed in the baseline and 675 required extra tools or a different test environment. No personal workspace was selected.

The [case archive](cases.json.gz) contains that baseline and 30 supplemental reports. They use the same source fingerprint. The supplements covered all 675 previously skipped occurrences across 163 test files. There are only 666 distinct skipped titles. Matching uses the entry, declaration, location, parent and repeat count. Adding the individual suite totals would double-count tests.

Run this from the captured checkout to verify both archives, check the two long sessions and [match the cases](../../../scripts/tests/helpers/case-report.mjs) again without writing files or starting a game. `matchingCheckout` can become false on later versions. The recorded results apply only to their recorded source. To verify new code, [create fresh reports](../../TESTING.md#track-skipped-application-cases) and use `remaining.mjs --require-complete`.

```sh
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { appTestSource } from './scripts/tests/helpers/app-test-source.mjs'
import { remainingCases } from './scripts/tests/helpers/case-report.mjs'

const folder = 'docs/test-results/architecture-verification/'
const summary = JSON.parse(readFileSync(folder + 'checks.json'))
function unpack(name) {
  const bytes = readFileSync(folder + name)
  const expected = summary.archives[name]
  assert.equal(bytes.length, expected.bytes)
  assert.equal(createHash('sha256').update(bytes).digest('hex'), expected.sha256)
  return JSON.parse(gunzipSync(bytes))
}

const { all, ...supplements } = unpack('cases.json.gz')
assert.equal(all.source, summary.appSource)
assert.equal(Object.keys(supplements).length, 30)
const plan = remainingCases(all, Object.values(supplements))
assert.deepEqual(plan, summary.application.comparison)
const { current, sustained } = unpack('runs.json.gz')
assert.equal(Object.keys(current).length, 14)
assert.ok(Object.values(current).every(run => run.status === 'succeeded'))
for (const id of ['crossing', 'courtyard']) {
  const run = sustained[id]
  const expected = summary.finalBuild.sustained[id]
  assert.equal(run.status, 'succeeded')
  assert.deepEqual(run.preparedEditor, summary.finalBuild.runtime)
  assert.equal(run.desktop.playtest.receipt, expected.receiptSha256)
  const { latest, pending } = run.summary
  assert.equal(latest.sessionId, expected.session)
  assert.equal(latest.kind, 'finished')
  assert.ok(Math.min(latest.wallMs, latest.gameMs) >= 1800000)
  assert.deepEqual(pending, { animation: 0, audio: 0, completions: 0, deliveries: 0 })
}
console.log({
  matchingCheckout: appTestSource(process.cwd()) === all.source,
  passed: all.passed, skipped: plan.skipped,
  covered: plan.covered, remaining: plan.remaining
})
assert.equal(plan.remaining, 0)
JS
```

## Separate workflow checks

- **Creation and controls.** Six starter projects produced the same saved requirements and actions through Lese with no proposals. On a 53-file checkpoint example, the ordinary editor and Lese added and removed a key on separate copies. The resulting snapshots matched for each operation. Only the intended input map changed.
- **Editor entry points.** Twelve Chrome workflows checked 82 steps or assertions. Thirty preview and composition workflows checked 184 steps. These counts describe browser workflows separately from the application test total.
- **Existing sources.** The [checkout and prepared editor](../../TESTING.md#compare-source-editors-with-a-staged-build) returned identical results for a source folder, language assistance and an existing Godot project. Both retained a draft after an external change invalidated a formatting review. Both located the next file in Godot, completed a batch repair and rerun, and exercised batch undo.
- **Model handoff.** The [field checks](../lese-harness/limits.md) cover local byte limits, driver failures, human takeover, one publish, a lost response, conflict handling and restart. The [adapter examples](../lese-harness/adapter.md) cover seven requests in four conversations. Two [local startup modules](../lese-harness/embedding.md) translated ten requests each. The standard desktop editor then reopened both copies with the same ten author files. Only the selected file changed, from `100` to `125`.
- **Mobile bridge.** Six workflows with real Rust storage covered template selection and authoring in Chrome, including the 390 px Japanese film workflow. The native chooser and Android IPC were substituted. No Android device or APK was tested here.
- **Rust and migration.** The [shared core](../../TESTING.md#shared-core) passed 425 tests. The release-mode desktop host passed 67. The [full migration](../../../src-tauri/src/workspace.rs) was marked for separate execution and then passed on an isolated copy of 1,131 files totaling 69,129,628 bytes. The desktop build emitted 34 warnings in vendored GLib.

## Desktop and browser sessions

The [run archive](runs.json.gz) has three groups. `architecture` contains 14 successful runs before the suggestion panel. `current` contains 14 new runs with the standard editor and the input checks. `sustained` contains two additional long desktop runs. [Stage a Linux editor](../../TESTING.md#staged-linux-build-and-run) and use separate copies of [Sky Crossing and Crystal Courtyard](../portable-author-games/README.md). The two projects each covered seven paths.

| Entry and action | What was checked per project |
| --- | --- |
| Desktop profile from file and **Set up here** | Both paths imported the reviewed slot, cancelled one delivery and exported another. Download size and digest matched the plan. Inline creation also rejected duplicate keys. |
| Desktop recovery after temporary sync and after publication | The author deferred, rechecked and approved the pending decision. The first case published the candidate. The second acknowledged an existing publication. A loaded and an ordinary run shared a build and had independent sessions. The save slot stayed unchanged during both sessions. |
| Browser and desktop short playtests | Each clock passed 30 seconds. In Chrome, `studio.task.playtest` reported playing and finished. The desktop released the project lock. |
| Desktop standalone export | Each ZIP matched the expected size and digest. It opened in English, Simplified Chinese and Japanese. A separate invalid-font copy failed. |

Recovery also checked the values in the game. Sky Crossing started at x = 296 with the save and x = 120 in ordinary preview. Crystal Courtyard began with health 2 and score 1 after loading, and health 3 and score 0 in ordinary preview.

### Sustained sessions

For [extended playtests](../../TESTING.md#extended-godot-playtests), the desktop command used `VIENTO_PLAYTEST_SECONDS=1800` and an isolated display with software graphics and silent audio. Each session used the same frozen snapshot as its short run, with a new session ID. The final panel, runtime receipt and task identities agreed.

| Project | Game seconds | Wall seconds | Input cycles | Scene visits | Events | State revision | Samples kept / observed |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Sky Crossing | 1,803 | 1,803 | 634 | 1,269 | 3,804 | 3,171 | 16 / 1,800 |
| Crystal Courtyard | 1,801 | 1,805 | 836 | 838 | 836 | 1,675 | 16 / 1,803 |

All four pending counts reached zero in each session. Sky Crossing exercised per-instance animation, completions and audio. Crystal Courtyard also checked pause and resume. During the pause check the wall reading went from 5 to 7 seconds while game time held at 4 seconds. The [recorded checks](checks.json) include the receipt digests. The run archive retains the driver results and memory samples. These measurements do not establish physical GPU performance, audible playback or leak freedom.

## Reading failures and reruns

- Earlier runs exposed missing CLI and prepared-resource fixtures, browser imports of server modules, eager mobile imports, and mobile error formatting that modified responses or hid a conflict. The earlier architecture baseline had 12,045 tests. The intermediate run had 12,086 with 283 of 675 conditional cases matched. Both have separate records. Only the final 12,087-case source supplies the comparison above.
- During the earlier browser pass, document export rejected a reused output location, scene source layout had an assertion failure and a timeout, and Godot aborted during backend delivery. The first two standalone desktop exports also failed, one on timeout and one without a package. Fresh trials passed. Their results stay separate from the current build.
- Initial field checks exposed numeric whitespace and a paste that silently lost its tail. The [desktop](../lese-harness/desktop.md), [input](../lese-harness/limits.md) and [transport](../lese-harness/embedding.md) reports record the earlier incomplete trials. An initial scene check clicked a hidden, zero-size canvas. A controlled 1,100 ms delay reproduced it. The driver now waits for visible geometry and the expected capture. The delayed and three subsequent ordinary trials passed.
- The first focused run reported four temporary storage quota errors. A repeat with space available passed all 235. Three interrupted native-window attempts stopped after 12, 5 and 2 tests. The replacement used four smaller groups for the same inputs. On four other runs the terminal stopped waiting while the bounded service finished. The case reports, test summaries and service records were checked separately.
- A command preview unexpectedly started interactive tests during physics validation. Four interactive attempts were stopped and excluded. The affected 60 physics tests ran again in isolation and produced byte-identical case reports. The final interactive runs used new temporary projects and ran one at a time.

These checks do not cover an installed upgrade, Android hardware, a screen reader's announcement of the length warning, or a live model service. The [function atlas review](../../FUNCTION_ATLAS_REVIEW.md) tracks the separate acceptance gates.
