# Film Shorts verification

13 December 2026 · 0.3.8 working tree · Linux x86_64 · Chrome 159 · Node 24.21.0

[Author guide](../../FILM_SHORTS.md) · [Import Last Train](Last%20Train.viento.zip) · [Storyboard](EP01-storyboard.md) · [Edit manifest](EP01-handoff.json) · [Verification and input hashes](verification.json)

## What ran

| Check | Observed result |
| --- | --- |
| [Desktop selector](desktop-template-zh.png) and mobile layout | Chrome selected Film and Shorts, created through the Rust library, and exercised ordinary save and reopen in the mobile UI. The test replaces OS pickers, window launch and Android IPC. [Picker log](picker.json.gz) |
| Episode authoring | The editor saved the screenplay and imported three files. Duplicate IDs, budget overruns and missing required fields were detected before correction. Reordering saved `S02` before `S01`. Chinese, English and Japanese retained selection at 390 px. [Desktop](shots-en.png) · [Narrow layout](shots-390.png) |
| Lese | The real Rust worker inspected the saved episode and cue. Reversing the move produced a source string and left the files untouched. Separate [console checks](console.json.gz) included an empty episode directory in a different project. |
| Handoff and review | Both downloads matched the saved plan. Chrome played the muted 90 × 160 H.264 test pattern to the end. The editor recorded a candidate and saved it. [Review player](video.png) |
| Archive | The full workspace ZIP restored under another root. All 20 author files matched their SHA-256 hashes. [Ten browser checks](browser.json.gz) |
| Related regression suites | [1,177 passed](tests.tap.gz) across 108 test files, zero skipped. Coverage includes film, exports, templates, editor workflows, localization, desktop and mobile services, archives, saved-source conflicts, permission denial, cancellation and Lese result limits. |
| [Native checks](native.log.gz) | The mobile storage wrapper passed 47 tests and the archive wrapper passed 32. Suites overlap. Each ignored the opt-in full-size migration fixture. |

The sample has a 6-second shot plan and a separate 0.4-second video fixture. The player never synthesized the plan. The PNG is a color card, the WAV a tone and the MP4 a silent input created by FFmpeg. No production material, release decision, full episode render, audio review or real-device acceptance is claimed. Production checks for QD EP03 and EP04 remain open. No installed application was updated.

## Repeat locally

Use the [test environment](../../TESTING.md) with Studio Core, the pinned native Lese worker, a Chrome executable supporting H.264 and FFmpeg with libx264. Build the native archive and mobile test tools against the current checkout. This run used a temporary copy of the [wrapper](../film-template/checks/native-wrapper/Cargo.toml) with the Rust module paths in its two bin sources pointing at the checkout. Run `cargo test --locked` and `cargo build --locked --bins` in that copy. Set `VIENTO_TEST_ARCHIVE_BINARY` and `VIENTO_MOBILE_STORE_BIN` to the resulting absolute paths, and `VIENTO_LESELANG_TEST_WORKER` to the same executable as `VIENTO_LESELANG_WORKER`.

Prepare the desktop UI translations and mobile resources before the selector check. From the repository root, use fresh output directories for each run.

```sh
export VIENTO_TEMPLATE_TEST_OUTPUT="$(mktemp -d)"
export VIENTO_LESELANG_BROWSER_OUTPUT="$(mktemp -d)"
node scripts/tests/project-templates-smoke.mjs "$CHROME"
node scripts/tests/leselang-control-smoke.mjs "$CHROME"
node scripts/tests/film-episode-smoke.mjs "$CHROME"
node --test --test-concurrency=2 scripts/tests/*film*.test.mjs
```

The authoring driver prints a new temporary evidence directory. The full regression argument list and selected input digests are in `verification.json`. The reference archive is the browser download. IDs and timestamps vary across runs. Compare the original and restored files within the same run.
