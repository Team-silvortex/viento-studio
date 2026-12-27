# Extended playtests in the Linux desktop editor

[Author guide](../../PROJECT_PLAYTEST.md) · [Reproduce](../../TESTING.md#staged-linux-build-and-run) · [Host and checksums](checks.json) · [Four run records](runs.json.gz)

On 2026-12-27 we imported fresh copies of both [author archives](../portable-author-games/README.md), selected an assembly, reviewed and built it, and used **Extended playtest** in WebKit. The checks drove the resulting Godot windows with keyboard input. The desktop application ran under Xvfb with private library, cache, clipboard, software graphics and a null audio device. This run used a temporary Linux x86_64 prefix with 1,417 runtime files. It predates the later build-panel extraction.

| Game | Game seconds | Wall seconds | Completed input cycles | Scene visits | Events | State revision | Retained / total samples |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Sky Crossing | 1,803 | 1,803 | 634 | 1,269 | 3,804 | 3,171 | 16 / 1,799 |
| Crystal Courtyard | 1,801 | 1,806 | 836 | 838 | 836 | 1,675 | 16 / 1,805 |

The short checks reached 34 and 32 game seconds respectively. Both long checks closed normally. All four pending counters reached zero. Crossing applied 2,536 animation commands and 1,268 audio commands, and recorded 634 completions. Courtyard applied 836 audio commands. Its pause check required wall time to advance while game time stayed fixed. Audio here measures commands only.

Each final panel matched its own completed session receipt and the frozen snapshot. The author files and frozen inputs stayed unchanged, and the project lock was available after returning to the library. The compressed records include 30 and 31 process-memory readings for the long sessions. These samples cannot rule out a leak or predict performance on a physical GPU.

The driver originally confused build and job identities and missed controls outside the visible panel. An audio-device error invalidated an early run. A run stranded in the start menu failed its event check. We narrowed the accessibility search, added an explicit start check and isolated audio. An external termination interrupted the first long Courtyard run after about 1,450 game seconds. The table uses a fresh run from the beginning.

The [source-editor test](../project-playtest/README.md) separately checks Lese task reads. The installed build and physical desktop still require their own acceptance run.
