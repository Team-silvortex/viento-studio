# Viento Studio 0.4.3 verification

Linux x86_64 · 28 December 2026 · [Release notes](../../RELEASE_0.4.3.md) · [Machine-readable results](verification.json)

This source candidate builds on `754a0ee1c1b45323be6e3e1b63c5b1882da2bc72`. The runs use disposable projects. Counts overlap across suites. The [previous installation check](../release-0.4.2/README.md#installed-checks) still describes Studio 0.4.2.

## Release checks

| Scope | Result |
| --- | --- |
| Version | Nine release inputs agree on 0.4.3. The Android version code is 1004003 and the macOS bundle version is 1.4.3. |
| [Application](application.tap.gz) | `npm run check -- --app-only` checked 2,526 JavaScript files and the API contract, then ran 1,104 test files. 11,433 passed and 675 were skipped. There were no failures or cancellations. |
| [Rust core](core.log.gz) | 425 passed with the locked dependency graph. |
| [Desktop](desktop.log.gz) | 67 passed. The opt-in migration of a full external work was ignored. Both archive exchange helpers built successfully. |
| [Compatibility](compatibility.tap.gz) | 101 passed with the desktop and mobile storage helpers. |
| [Godot and Lese](native.tap.gz) | 136 passed across 15 files, including native checkpoint and title tests, progress transfer, recovery, playtest, export and property control. |
| [Editor and packaging](focused.tap.gz) | 80 passed with the pinned worker available. The set covers field review, media import, versions and source archives. |
| [Empty user profile](clean-home.tap.gz) | 93 passed without the worker. 48 optional runtime checks were skipped. Manual editing remained available. |
| [Function atlas](atlas.tap.gz) | 77 tests passed. The catalog and review validators also checked the generated views, evidence hashes and pinned history. |

The [input digests](source-inputs.json.gz) cover 3,046 application and build files. [Source membership](source-membership.json) lists 200 paths for 79 new bindings and the previous Linux export placeholder. These records document source inclusion. Package installation and platform acceptance have their own [gates](../../STATUS.md#versions-and-delivery).

## Field review

Open **World & objects → Edit property → Lese field suggestion** in the [local example](../../LESE_HARNESS.md#try-a-suggestion). The [Chrome run](field-review.json) used local replies and the pinned LeseLang 0.5.1 Rust worker. It contacted no online model.

- Eight previews led to four explicit writes, including a confirmed undo that restored the original bytes. Holding Enter stopped at preview. Losing a save reply preserved later typing and required a fresh read.
- A changed file invalidated undo even when its field values still matched. Reopening confirmed the edited description and display switch. The [English switch](switch-en.png) was also checked in Chinese and Japanese at 390 CSS pixels.
- Tab and Shift+Tab reached both sides of both comparisons. [Keyboard focus](keyboard-narrow.png) stayed visible at 320 × 240 CSS pixels and after widening the editor. Both sides of the [long narration](narration.png) revealed the edited emoji. The viewport test does not measure OS zoom or screen reader output.

To repeat the browser check, [prepare the worker](../../LESELANG_CONTROL.md#prepare-the-local-execution-tool) and run `node scripts/tests/world-property-author-smoke.mjs /usr/bin/google-chrome`. The [verification file](verification.json) lists the focused test files and tool versions. Logs omit machine-specific paths.

## Issues found during verification

- The first narrow-window check timed out when the focused adoption button was outside the visible area. The editor now brings a clipped keyboard target into view on resize. Both resize directions passed.
- The first empty-profile run waited for a reply form with no worker available. The form test now supplies only a runtime description and fails if it starts a VM. A separate case checks the missing-runtime message and manual editing. Native tests still exercise real programs.
- The first application run hit Linux disk quota error 122 while copying a media fixture. The same import test and the full application suite passed with a new disk-backed temporary directory.
