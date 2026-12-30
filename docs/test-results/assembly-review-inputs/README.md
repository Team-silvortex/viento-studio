# Recheck a saved assembly after editing one scene

[Build and run guide](../../PROJECT_BUILD.md#compare-saved-scenes) · [Test setup](../../TESTING.md#review-one-scene-in-a-saved-assembly) · [Lese read](../../LESELANG_CONTROL.md#compare-saved-scene-inputs) · [Measurements](results.json)

Local working tree after 0.4.6, 29–30 December 2026 UTC. The Linux desktop and browser exercised temporary development runtimes. The [machine-readable results](results.json) identify each host and its exact prepared editor manifest. All writes went to disposable copies or test fixtures. The checks used no external model or existing author library.

## What the author could see

The exercise moves **Runner** on the retry screen without changing **Sky Crossing**, the entry scene. Two consecutive checks of the saved assembly now identify *Out of health* as changed and list *Actor data*. Selecting its row brings the author to the scene source. The original assembly remains the target for the next check.

1. Import [Sky Crossing](../portable-author-games/README.md) in an isolated Library. Verify the archive and initial assembly snapshot. The second scene starts with Runner at x = 480.
2. Change x to 496 on disk in the restored copy. Refresh, review the assembly again and open the changed scene. The other scene is listed under **Unchanged inputs**.
3. Set x to 840 in the source editor. The return action stays disabled while the draft is dirty. Explicitly save, recheck and reopen the same member. The saved file matches the intended byte substitution. All 48 other files and the original ZIP match the initial inputs.
4. Repeat the check with no further edits. Both scenes now have unchanged inputs. The snapshot matches the one after saving. Hand the plan to **Build and run**, explicitly build, then start **Window preview**. Walk into the spikes, back away and return before reaching the checkpoint. The preview visits *Sky Crossing* followed by *Out of health*.
5. Compare the actor ID and (840, 115) in the saved source, snapshot, generated scene and terminal runtime record. The screenshot shows Runner to the right of the retry menu. Escape exits the game. The restored project unlocks on Studio exit.

The [native result](native.json) records all three distinct snapshot IDs and the digest of the [terminal receipt](preview.json.gz). The receipt digest applies to the uncompressed bytes. Reopening the scene here means selecting it again within the same Studio session.

![Review of the modified retry scene in the staged desktop](member.png)

![Runner visible to the right of the retry menu after entering the saved scene](edited-scene.png)

An earlier run at (512, 115) also returned the expected position. The retry menu hid Runner at that position. This is why the final check includes a visual observation in addition to the data comparison. No automatic image score or author approval is implied.

### Recompute independently with the CLI

The same staged Node binary planned the three saved variants by object ID and again by registered path. All [six CLI plans](cli.json) reproduced the desktop snapshot for their corresponding input. All 49 author files stayed unchanged during each command. A path absent from the registry was rejected with `build_scene_required`.

To repeat, make three copies of the restored project with Runner at x = 480, 496 and 840 respectively. Keep the rest of each file byte-identical, including its newline. Include `.viento/workspace.json` from the archive. Omit the derived cache and session lock. For each copy set `project` to its absolute directory, then run these checks using the [staged setup](../../TESTING.md#staged-linux-build-and-run).

```sh
for target in b7c3de5e-fffd-4946-a019-18b7871d0b69 documents/projects/crossing.json
do
  "$sidecar" "$VIENTO_TEST_DESKTOP_RUNTIME/scripts/project-build.mjs" \
    --command plan --root "$project" --target "$target" --backend org.viento.godot4
done
```

## A separate browser fixture and native Lese reads

[Chrome results](browser.json) use a disposable two-scene project, a shared character and a different entry from the edited member. Seven plan requests and one guarded save were observed. Renaming the registered assembly file changed only `assemblyMoved`. Appending a single newline then changed only `assemblyChanged`. Neither step marked a scene as changed. The browser and the pinned LeseLang 0.5.1 Rust worker agreed on the review. The same button could open the changed member and, after expanding the second group, an unchanged member. The review kept its target across both returns.

A shared-character change made the old shortcut stale. A fresh review then named both scenes. In a second case, an external writer changed the member after the object lookup completed. The pending action left the current editor and the newer saved bytes intact. The section title and the open button for the changed scene fit the 390 px browser viewport in Simplified Chinese, English and Japanese. The keyboard check for the unchanged group used the wider layout. This fixture never requested generation.

![Saved scene comparison in a 390 px Simplified Chinese viewport](member-zh-CN-390.png)

The task read requires the current and previous job IDs and a separate read grant. Its page contains up to 16 rows within 4 KiB. Expired ownership, permission denial and cancellation have focused tests. Stopping an inspection does not cancel the underlying job. The CLI has no access to a running editor's private job history.

## Where the first attempts failed

- Early browser runs timed out on focus and keyboard return. The later browser result exercised Enter and the unchanged group. Three early native attempts expected standalone accessible labels where WebKit exposed combined text. The revised driver checks the containing text and still requires the correct source, dirty state and target.
- Two longer attempts on the first runtime stopped before play, waiting for project details. The second retained a [failed build record](timeout.json.gz) with `build_process_timeout` at 30,033 ms. Neither attempt counts as play time. The two short pilot runs on that runtime establish only that the fixtures could start and exit.
- A serial build checked all 75 scripts of the same reference snapshot in 24,369 ms on a different run. The Linux checker now permits two concurrent checks after import for larger inventories. A [direct build with the final checker](build.json.gz) completed that phase in 13,223 ms. Both measurements are examples from this host. Load and cache state varied.
- Focused checks caught two further problems during this change. A failed output callback could be called again during peer shutdown. An unterminated line from a different script could hide a parser error. The current checker retires the failed observer, keeps error output with its script and drains both workers before cleanup. The shared deadline and output limit still apply. A changed adapter fingerprint requires a fresh build. A [cancellation during script checking](cancelled.json) left no backend manifest, host folder or import cache.
- One [early keyboard run](missed-preview.json.gz) stayed in the entry scene at full health. The engine exited successfully but the active scene assertion failed. Fixed-duration key holds had not reached the spikes. The revised driver watches the health bar and Runner before each movement. Independent runs verified the same snapshot, position and sequence of health values (2, 1, 0). Screenshot checks are specific to this reference fixture, its 960 × 540 game window and the private display.
- The first application suite also exposed an older test that omitted the editing panel used by History to keep an unrelated control from undoing draft text. The new assertion checks the exact element and continues to prohibit this extra port on the other four source tools.
- A path-only regression test initially showed **Assembly source changed** after a registered rename. The two independent flags are now checked with the service, browser and native task read. When preparing the CLI copies, omitting all of `.viento` removed an archived workspace manifest. The file count caught the mistake before a plan ran. A second attempt used a filename that belonged to a different fixture and produced no plan. The successful commands use the verified registration.
- The first recovery script sent Continue after a fixed wait. The engine closed successfully at the original x = 120 instead of the saved x = 296. In the other fixture, a screen check searched for the character at its world y = 380. The game camera displayed it at y = 270. The revised checks look for the actual menu or level before sending a single key. They require the camera-relative sprite and health bar **and** the two terminal records.
- Six attempts to observe a long *Crystal Courtyard* session lost the accessible clock. Four stopped before the first key. Two reached pause and resume but lost the next reading. Two probes found three applications on the private accessibility bus while the cached reader returned zero. The running records could not prove completion. A separate launch failed during fixture setup with a missing archive. None of these attempts counted toward the requested duration.
- The test reader now services desktop events during launch and between key sequences. During extended play only, it reads live accessibility values with the observer's cache disabled. The editor and engine keep their original environment. This host still logged AT-SPI cache warnings. [Results](results.json) include the incomplete observations, separately from the completed runs. This does not establish a root cause in WebKit, Godot or the desktop bus.



## What was exercised

**Scope.** Repository samples only, Linux x86_64. The scripts drove the normal editor controls using Chrome or WebKitGTK on private displays. Each import used an empty temporary Library. The reference games, save fixtures and extra from-blank runs have separate identities and are never joined by title.

- The first staged editor used the previous Godot checker. It completed two 30-second pilots. It did not establish long-run reliability.
- The second changed three runtime files in the build adapter, process handling and checker. A failed display read and a working input route are recorded independently. The operator's clock can advance without the observer being able to verify it.
- The current staged editor changed four more runtime files in the comparison, UI and translations. The [comparison](browser.json), [native scene exercise](native.json) and [independent plans](cli.json) use this build. No previous runtime is treated as an installation of this one.

### Extended play on the current temporary desktop

Each row represents one run from a fresh Library import of an unmodified author archive. The game and elapsed clocks both had to reach 1,800 seconds. The input driver used a single extended playtest task per row.

| Reference | Game seconds | Elapsed seconds | Scene visits | Events published | State revision | Memory samples |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Sky Crossing](play-crossing.json.gz) | 1804.399 | 1805.245 | 1265 | 3792 | 3161 | 31 |
| [Crystal Courtyard](play-courtyard.json.gz) | 1802.866 | 1806.684 | 835 | 833 | 1669 | 31 |

The collection game's pause observation kept game time at 4 s while elapsed time advanced from 5 to 7 s. Play then resumed. Both receipts ended with zero pending deliveries, completions, audio and animation work. Each retained the last 16 records. The live measurements include resident memory and swap. They do not establish a leak rate. These are separate observations from the earlier two runs, never a sum of short sessions.

### Standalone launch

The [platformer](player-crossing.json) and [collection](player-courtyard.json) players came from the same two author archives. Both accepted keys and exited normally on an ordinary launch in English and on the Simplified Chinese and Japanese font checks. Both localized checks verified the packaged face with system fallback disabled. A same-size font edit in the platformer and a missing font in the collection game each prevented launch. The test display reported a V-Sync warning. The standalone checks were short. The extended sessions above ran from Studio.

### Interruption and transfer fixtures

For the checkpoint variant of Sky Crossing and the top-down collection fixture, the test stopped a disposable writer after its temporary file was synced and after publication. It deferred each decision once, reviewed it again, then chose to publish or acknowledge the saved candidate. Each loaded start got a separate ordinary preview on the same build.

| Fixture | Loaded | Ordinary |
| --- | --- | --- |
| Checkpoint | Runner at x = 296 | Runner at x = 120 |
| Collection | Score 1, health 2 | Score 0, health 3 |

In the [recovery records](recovery.json.gz), the Lese read changes from a pending generation 2 decision to no pending decision. Playing leaves the slot intact. The [transfer records](transfer.json.gz) cover the file and inline routes for each fixture. A cancelled save dialog produces no published file. Finishing a new export preserves the entries and produces a new transfer revision.

### Rebuild from Blank

These separate checks start from the official empty template in the source editor. They generate new IDs. None of the four long sessions uses these new IDs.

The first *Sky Crossing* attempt looked up a registration immediately after clicking Save. It encountered the transient sibling of a script's JSON file and stopped. This established a race in the check. It gave no evidence that the final registration was corrupt. Both browser exercises now wait for the selected, indexed document to be clean. They compare its ID with a strict disk lookup. A persistent temporary file or the wrong selected ID still fails the check. The ordinary editor write path is unchanged.

- [Sky Crossing](../../SECOND_2D_GAME.md) saved 20 documents and three assets. The browser exported the workspace, the native archive tool restored it in another directory and two keyboard sessions ran the same planned snapshot. Health went from 2 to 1 to 0. A retry restored 2. A separate early retry repeated the health loss. The 48 original files matched after import, excluding the separate compatibility marker.
- [Crystal Courtyard](../../FIRST_2D_GAME.md) saved 32 documents and nine assets across four scenes. The 101 Rust VM runs on the same author data included saved reads and parameter checks with zero proposals or author writes. The original build accepted keyboard input. The relocated Godot source ZIP accepted mouse input while the staged author and build folders were unavailable. Both completed seven scene visits and accepted restart with R. The 84 files in the browser's author copy remained unchanged.

The source digest includes test scripts. The earlier 12,577-test run and its supplements remain under `checksBeforeObserverUpdate` in [the record](results.json). The following counts use fresh reports after the save observer changed. Both desktop exports used the same prepared runtime. That runtime contains no browser test drivers.

### An intermittent window check

An older pause fixture missed its start on the relocated Godot source project. The last available sample was focused at 8.55 seconds on visit 1, with Enter released. The driver had observed both key edges, but the failure record does not show the entire transition. The larger window command later ended at test 36 with status 143 and no case report. Its results are excluded.

An isolated check and a separate group both repeated the original and relocated keyboard exercises with full sampling. In all four recordings a single Enter press brought the game to visit 2. Each recorded nine pause transitions and finished. The controls and time limits were unchanged. An additional isolated diagnostic driver captured 216 samples on a previously passing archive. An earlier attempt could not open the local display. These attempts are outside the regression count. The first failed ZIP was temporary and unavailable for reinspection. The cause of the first missed start remains open. See `offlinePause` in [the measurements](results.json).

### Regression counts

One application run reached a green test summary but its caller exited with status 143. Another stopped after top-level test 12,006, also with status 143. It produced no case report. Neither is credited.

The current application run checked 12,580 tests across 1,122 files under application source digest `b53379f17475a727a31c8e83768fb8975c80acce3e04beb4f416fda1e6e7ce8a`. The application, focused and supplemental reports below all carry this digest. The Rust core run has an independent log hash.

| Check | Result |
| --- | --- |
| Application | 11,893 passed, 687 skipped, zero failed or cancelled |
| Matching supplemental tests | 687 of 687 skipped cases covered, 0 remaining |
| [Seven-suite feedback loop](../../TESTING.md#review-one-scene-in-a-saved-assembly) | 77 passed in 12.5 seconds on this host, all included in the focused checks |
| Focused checks | 316 passed, including the pinned Rust VM, stale and denied reads, cancellation, source return and build-process failures |
| Rust core | 425 passed in a separate Cargo run |

The supplemental runs cover native and WASM checks, language services, archive relocation, engine execution and eleven Godot frame captures. Two early groups omitted capture destinations. Separate checks supplied those frames. The captures exercise the fixtures. Some character labels overlap terrain. This is not a visual-quality judgment. Separate Bevy tests cover shared contracts and generated Rust projects. The Godot motion cases establish no equivalent Bevy collision support.

The [case reconciliation](../../TESTING.md#track-skipped-application-cases) uses the test identity and source digest. Overlapping focused and supplemental runs do not add to the baseline total. The [results](results.json) include report hashes, the first failures and separate staged host identities.

### Remaining limits

The [staged desktop instructions](../../TESTING.md#staged-linux-build-and-run) distinguish the prepared desktop, browser and editor-side data. These private X11 sessions used software rendering and silent output. They do not verify speaker output, a human's judgment of play, a physical GPU, an OS package upgrade or a production installation. The [0.5.0 acceptance gates](../../MILESTONE_0.5.0.md#required-exit-gates) remain separate. The test edits a restored copy and follows the route from the game entry. It does not jump into an arbitrary moment or carry approval over an edit.
