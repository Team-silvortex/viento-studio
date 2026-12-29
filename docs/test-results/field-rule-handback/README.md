# Pause a field preview and return the remaining work

29 December 2026 · Linux x86_64 · Working tree based on [0.4.5](../../RELEASE_0.4.5.md) at `375bff3fad36e9671a5e9cff06b6e8b3aa5ee942`. [Checks and input digests](checks.json) · [Position samples](positions.json) · [Author guide](../../LESE_HARNESS.md#pause-edit-and-resume)

## What the author saw

An exhibition label needed the latest title. The test program offered to replace the code, title and label. The author chose **Pause preview**, wrote `夕照` and kept the first two fields. No check ran while paused. **Resume preview** sent one local check and no model request. The [result at 390 px](handback.png) offered just `H-03 · 夕照`. Undo cleared the label and kept the handwriting. The [320 px Japanese view](takeover.png) shows the same choices after a language change. Keeping every field disabled resume until the author cleared one checkbox with Space.

Try this program in the [three-field example](../../LESE_HARNESS.md#keep-a-rule-live-while-editing) with an existing code and title, and an empty label. It intentionally tries to replace both fields that the author will protect.

```lese
fn main(f1: string, f2: string, f3: string) =
  studio.workload.fill(f1: "Changed", f2: "Changed", f3: concat(left: f1, right: concat(left: " · ", right: f2)))
```

The editor saved only after a second adoption and explicit Save. Reopening preserved document identity, BOM, CRLF, trailing spaces and unrelated changes. An external correction during a later review survived, as did the local draft. The stale action failed without another adoption.

The second example mapped a named rule from YAML to story sections. The **review title** was the second section but the first program argument. With the title protected, changing the scene to `初雪` left `暂定` intact and there was nothing to adopt. Returning the title and protecting the scene produced `Review · 初雪`. The new draft reopened without a running rule. Changing the program outside Studio blocked a later stale proposal.

## What ran

| Entry point | Observed scope |
| --- | --- |
| Source Fields with a synthetic driver | One synthetic request, 27 local checks and one explicit document save over the entire walkthrough. The takeover step itself used the manually checked program. |
| Source template editor | Three runs, each with two explicit type saves, three document saves and zero model requests. Normal runs used 18 checks. One injected HTTP 429 required manual retry and brought that run to 19. |
| Prepared Linux service in Chrome | The named template workflow passed with 1,487 files verified before and after the run. The service used its bundled Node 24.20.0. The separate live walkthrough used the source fixture host even when run under this Node executable. |
| Prepared CLI | With the same program, `--fields 0,1,2 --local-inputs --preserve f1,f2` returned the same three effective values. The card omitted the original text. The old revision failed with `leselang_handoff_stale` after an external edit. Both runs preserved file hashes. |
| Node 24.21.0 and LeseLang 0.5.1 Rust worker, protocol 4 | 79 focused tests, 541 Lese tests and 189 editor and module tests passed, with zero skips in the completed suites. The suites overlap. These include CLI replay, permission loss, cancellation, pending adoption, invalid output, IME, the original 64-check ceiling and the native archive and mobile storage helpers. |

An initial restricted host refused loopback. Browser and listener tests ran on the local host with disposable profiles. The first isolated unit subset skipped the native round trip until both helpers were built offline. The completed suites above used those helpers. No paid provider, existing author work, installed client, Android device or cross-project acceptance was involved.

## Why the focused input moved

The [earlier review](../function-atlas-recalibration-0.4.5/runs.json) recorded a 419 to 417 CSS pixel shift at 390 × 736. Three working-tree retries and three release comparisons passed then. This follow-up recorded unrounded positions and both scroll containers on each transition.

Position tracking alone still failed on a normal edit, from 418.609375 to 420.375 px, before an optional layout experiment ran. The separate experimental layout had no confirmed effect and supplies no evidence. A later diagnostic caught the toolbar wrapping from 196.8125 to 152 px as font size, padding and minimum height changed. A pinned release copy with only the measurement code added passed the position check on another attempt. With the **new** geometry assertion it failed at 1100 px on animated padding. This does not establish a unique cause for the original run.

The editor now animates button paint only and keeps a fractional input position across status changes. The final driver checks pending, checking and the result separately. The same one-pixel limit applies to each sample, including the settled result. All three source runs and the prepared service run kept the 390 px toolbar at 152 px with **maximum movement 0.328125 CSS px**. Visibility, focus and caret checks passed at both widths. Coverage is limited to Chrome 159.0.8154.112 and these layouts.

## Reproduce

Use [the local worker](../../LESELANG_CONTROL.md#prepare-the-local-execution-tool) and [field harness setup](../lese-harness/README.md#reproduce). Select the pinned worker via `VIENTO_LESELANG_TEST_WORKER`, the archive example via `VIENTO_TEST_ARCHIVE_BINARY` and the mobile example via `VIENTO_MOBILE_STORE_BIN`. The [receipt](checks.json) lists exact test selections, helper digests and the [application fingerprint](../../../scripts/tests/helpers/app-test-source.mjs).

```sh
node scripts/tests/leselang-field-rule-smoke.mjs /usr/bin/google-chrome
node scripts/tests/leselang-template-rules-smoke.mjs /usr/bin/google-chrome
VIENTO_TEST_TEMPLATE_LIMIT=1 node scripts/tests/leselang-template-rules-smoke.mjs /usr/bin/google-chrome
```

For the prepared variant, use the [desktop service setup](../lese-harness/template-rules.md) with a fresh copy of the same source. Set `VIENTO_TEST_DESKTOP_RUNTIME` to the prepared resource directory and run the template driver with its matching embedded executable. To reproduce the comparison, use a disposable 0.4.5 checkout and replace only the template driver's `typeIntoView` helper with the current one. The failing release diagnostic concerns the newly observed sizing transitions.
