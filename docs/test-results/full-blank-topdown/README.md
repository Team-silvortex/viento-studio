# Complete top-down game authored from blank

Accepted **2026-12-07** on the **0.3.5 working tree**, based on commit `66600f4496d755213e25ccc03ca13d3d68dd05d6`. This is a local source-workflow acceptance, not a new release or installed Studio acceptance. The exact uncommitted test/input hashes, tools, timestamps, results and limits are in [verification.json](verification.json) and the compressed raw receipts.

The official Blank template starts with **zero authored documents, assets or registrations**. The harness initializes only its ordinary boilerplate. A real Chrome session creates and saves the game through Studio controls; no prepared scene, behavior, registration or metadata is injected. Three existing public gameplay TXT programs are entered through the source editor, five other scripts use official starters, and nine public CC0 media files are imported through the real file picker. The [English tutorial](../../FIRST_2D_GAME.md) describes the same ordinary workflow.

## Accepted result

| Context | Actual result |
| --- | --- |
| Ordinary GUI authoring | 34 recorded author stages; 32 documents, 9 assets, 4 scenes, 14 instances, 17 behavior bindings and 8 distinct Level scripts |
| Joined scene facilities | 11 physics bodies, a follow camera with bounds, score/health HUD, two Level audio tracks, one Win cue and three crystal animation tracks |
| Save/reopen and GUI build | Saved identities and source bytes agree; plan and real Godot build succeed without browser errors |
| Narrow layouts | English, Japanese and Simplified Chinese at 390 px: page 390, dialog client/scroll 364, 14 bindings and enabled Save |
| Actual Lese VM | 89 real Rust-worker runs on this same GUI-authored World: exact pure-parameter parity and saved object/physics reads, zero author writes/proposals |
| Native original | Keyboard entry; 7 visits, 18 interaction stages, 137 admitted events, 10 pause frames; real window exits successfully |
| Native relocated ZIP | Mouse entry; repeats the same complete route after extracting/importing the source-project ZIP, with separately staged author/build roots unavailable |
| Existing focused contracts | 79 tests pass; zero failure, cancellation or skip. Separate from the browser/native/VM observations and earlier application totals |

Both native routes check actual movement, once-only collection, locked-door collision, opening the real gate after three crystals, victory, mouse retry, three hazard entries, failure, keyboard retry and finish. Remaining in a sensor does not repeat collection or damage. They check held-motion pause, mouse resume without input leakage, focus-loss freeze, refocus remaining paused, explicit resume, release-before-resume and held-key restart suppression. Actual visible HUD text is `Health: 3` / `Score: 0` at initial/retry entries and `Health: 2` after the first hazard. Each route admits four pickup and three hurt audio play requests with exact scene/binding/track/resource identities, plus one saved Win cue.

The native entry is a **read-only observer scene inheriting the actual generated outer runtime**. The original generated runtime and author script bytes remain exact before and after execution. This does not separately test the uninstrumented main-scene entry. Camera and crystal rotation are authored, reviewed, reopened and included in the build; there is no separate rendered camera-follow/rotation assertion. Audio request admission does not measure physical speaker output.

## Retained inputs and artifacts

- [author-final/](author-final/workspace.json): the single GUI-authored closure, **84 files / 108,336 bytes**. All browser author hashes equal the native input, staged input, retained copy and post-run hashes.
- [Browser receipt](browser/browser.json.gz): full source/reused-public-material fingerprints, ordinary Save receipts, review declarations, 89 VM programs/results, request observations, GUI build and layout checks. The 839 source/control/helper inputs and 105 reference inputs remain unchanged across the run.
- [Native receipt](native/verification.json.gz), [build](native/build.json.gz), [contract](native/contract.json) and [observer](native/observer.gd): actual generated identities, all generated-file hashes and independent routes. Per-route keyboard, admitted events, build phases, frame JSON and window logs are compressed under `native/original/` and `native/offline/`.
- [Tested generated-project ZIP](native/full-blank-topdown.viento-build.zip): **338,574 bytes**, SHA-256 `c73be7a7c62048b48c26f42ccc834415857a204c26800ebcf7026b7c96a42e9e`. Inventory/manifest verification and the relocated real window pass. It requires the pinned Godot tool; it is neither a standalone game nor a `.viento.zip` full author archive.
- [Focused test TAP](focused-tests.tap): the nine named files are listed in `verification.json`; no whole-application or native-core rerun is claimed.

The three scripts and other author text use the repository's [GNU GPL v3 license](../../../LICENSE); the six synthetic SVGs and three WAVs use **CC0-1.0**. The media document retains their notice and asset references. Source resources come from the public [Crystal Courtyard example](../../../examples/topdown-collect/README.md). The new workspace uses fresh document, asset, scene, binding, track and instance identities.

Six GUI PNGs and five native PNGs are retained. All original screenshot hashes remain in the raw receipts; the other PNGs, generated trees, imported engine caches and toolchains are not duplicated. `native/original/frame-015.png` shows the open-gate/score-three state, `frame-016.png` victory and `frame-020.png` failure. **Locked-door collision is the `locked-door-real-collision` stage in `keyboard.json.gz`, not a dedicated screenshot**; the stage records the real blocked position. File checksums for this retained package are in `manifest.json`.

![Saved complete game build](browser/full-game-gui-build-complete.png)

![From-blank game victory](native/original/frame-016.png)

## Reproduce

Prepare trusted absolute paths for the cached Lese worker, patched Godot tool and Chrome. Nothing in these probes downloads or installs a toolchain. The receipt pins Godot `4.7.2.stable.viento_audiofix1_ed1daf0bf` (SHA-256 `d0214fafa4af018589761b772f38be02b421cd021ed69c45c1d7a4bcd2acbb04`), adapter `0.49.0`, Chrome `158.0.8127.107` and the pinned Lese worker `1122a926b1aa80973dc526dc17180d39ff1fa577` (SHA-256 `0608f20447730b932db2385640dad0aa768ee7f65c61c09dd62410210c757587`).

Run from the repository root, using fresh independent `/tmp` output directories:

```sh
VIENTO_LESELANG_WORKER=/absolute/path/to/leselang-agent-worker \
VIENTO_GODOT_BIN=/absolute/path/to/pinned-godot \
VIENTO_FULL_BLANK_TOPDOWN_OUTPUT=/tmp/viento-full-blank-browser \
node scripts/tests/full-blank-topdown-smoke.mjs /absolute/path/to/google-chrome

xvfb-run -a -s '-screen 0 1280x800x24' \
  env VIENTO_GODOT_BIN=/absolute/path/to/pinned-godot \
  node scripts/tests/full-blank-topdown-native-smoke.mjs \
    /tmp/viento-full-blank-browser/author-final /tmp/viento-full-blank-native
```

The browser driver starts an isolated HTTP service and Chrome session. The native driver requires Xvfb, XTest, Python and the prepared Godot tool. It reads the browser-retained author root, builds a private staged copy, derives all identity references from that copy and checks original/relocated generated bytes. Copying an existing reference project into its input would only validate the driver, not this blank-author gate.

## Boundaries and diagnostic attempts

The same World supplies GUI authoring and the VM comparisons. The existing catalogue remains **32 saved-World operations (23 read / 6 pure / 3 propose)** plus **3 separate host-task reads**, carrier protocol 4. This case does not invoke every catalogue operation or any proposal/author write. Full GUI creation, import, assembly, publication and host-task execution are not automatically mapped to Lese; no new API or authority was introduced.

Four earlier interrupted browser attempts exposed harness receipt timing, explicit menu-directory reload ordering, the `camera2d` plan-property assertion and the HTTP `result.data` envelope. Those attempts and an existing-reference native preflight are diagnostic only. Their VM, screenshot and gameplay counts are **not added** to the final accepted runs. They are not four product bug fixes.

The accepted artifact route is source ZIP verification, import/staging and actual use with pinned Godot on Linux software-rendered Xvfb/Mesa windows with injected keyboard/mouse/focus. It does not establish physical GPU/device/speaker behavior, a current installed Studio candidate, full author-archive migration/recovery, a second platformer, durable cross-launch progress, thirty-minute execution, packaged CJK fonts or engine-free standalone distribution. Those retain independent [contextual gates](../../FUNCTION_ATLAS_REVIEW.md).
