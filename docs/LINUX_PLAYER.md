# Export a Linux game

[Build a project](PROJECT_BUILD.md) · [Host tools](GODOT_TOOLCHAIN.md) · [Task inspection](LESELANG_CONTROL.md#inspect-a-standalone-export) · [Acceptance](test-results/linux-player/README.md)

Studio 0.4.3 delivers a game to a **Linux x86_64** player who has no Studio, Godot editor or Cargo. The author needs a local Linux x86_64 host, a [prepared kit](#prepare-the-author-host) and an inspected Godot assembly.

| Goal | Choose | Result |
| --- | --- | --- |
| Continue editing in Studio | Export the author project | `.viento.zip` with portable author data |
| Inspect or modify generated engine source | **Deliver project** | `.viento-build.zip` requiring a compatible engine |
| Play without development tools | **Export Linux game** | `viento-<build-id>-linux-x86_64.zip` with a release executable and data pack |

## Export from the editor

1. Save the assembly and its dependencies. In **World**, select the project assembly, review the build and generate it with the Godot backend. Check the entry scene. A lone scene, an imported external Godot folder and a Bevy build have different capabilities.
2. Open **View project details → Export Linux game**. Confirm the frozen build, source snapshot, target, font and storage policy. Later author edits require a new build. Export never opens an unsaved draft.
3. Select **Create standalone game**. Studio owns one task through inspection, export, compression and verification. Cancel during preparation to discard the staged output. Retry from the same verified build if its files have stayed intact.
4. On success, retain the **Game archive SHA-256** separately and choose **Download package**. Save the ZIP before closing. The download is temporary. The task receipt remains an observation of the completed job, even after its download expires.

If the kit is missing or does not match the declared bytes, fix the host configuration. If the build changed, inspect it again or regenerate it. The separate generated-source export remains available without the player kit.

[Follow both exports in the desktop editor](test-results/prepared-editor/README.md), including a cancelled file picker, a second save and three launches of each saved game on a clean filesystem.

## Run a received game

Only run packages from trusted authors. An archive digest checks the bytes against a separately obtained value. It does not identify a publisher or approve the game code. Give each release a new empty directory. Keep all files together.

```sh
sha256sum game.zip
mkdir my-game
unzip -q game.zip -d my-game
cd my-game
./game.x86_64
```

Use the actual ZIP name. If extraction lost the execute bit, run `chmod +x game.x86_64`. The published profile uses a Linux graphical session and OpenGL 3.3. The [tested environment](test-results/linux-player/README.md) used X11 with software rendering. The host still supplies its OS libraries and graphics driver.

The game uses **session-only progress**. Closing it discards progress. The Studio profile service and the hosted save transport are absent. The author controls menu labels, story text, actions and shortcuts. The player does not translate the author's game. To inspect the actual typeface and display a short multilingual sample, launch with either command below.

```sh
./game.x86_64 --language zh_CN -- --viento-player-info
./game.x86_64 --language ja -- --viento-player-info
```

Ordinary launches show no sample. The release binds Noto Sans CJK SC (face 2) or JP (face 0 for Japanese) to labels and buttons, checks the loaded font bytes and representative glyphs, and disables system fallback. Missing or changed font data stops startup with exit code 1.

## Prepare the author host

The [profile](../engine/standalone-player.mjs) specifies the exact byte lengths and SHA-256 values. Preparation is offline. Keep tools outside the repository and author project. For provenance, use the [Godot 4.7.2 release](https://godotengine.org/download/archive/4.7.2-stable/), its [Linux export instructions](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_linux.html) and the [upstream notices](https://docs.godotengine.org/en/stable/about/complying_with_licenses.html).

| Input | Tested source |
| --- | --- |
| Exporter | Official `Godot_v4.7.2-stable_linux.x86_64`, revision `ed1daf0bf` |
| Linux release executable | `templates/linux_release.x86_64` from the [matching export templates](https://github.com/godotengine/godot-builds/releases/download/4.7.2-stable/Godot_v4.7.2-stable_export_templates.tpz) |
| Engine notices | `LICENSE.txt`, `COPYRIGHT.txt` and `AUTHORS.md` from [the same Godot revision](https://github.com/godotengine/godot/tree/ed1daf0bf001b61586d9930840f2f1394092c079) |
| Font and notice | Unmodified Noto Sans CJK 2.004 TTC and package copyright from Ubuntu `fonts-noto-cjk` `1:20240730+repack1-1build1`. See the [font license](https://github.com/notofonts/noto-cjk/blob/main/Sans/LICENSE) and the [SIL Open Font License](https://openfontlicense.org/open-font-license-official-text/). |

The verified export-templates archive SHA-512 is `ca4d71c4d7b81dfc15d1a98baa07534aa95b03fdda78a0075b06672e1648d2e5f40980c9adc28d23e1b92e732ee7bf3461997aa804af74ec2fcd7a93ccb84079`. Only the matching Linux release template is retained. The [audiofix1 editor](GODOT_TOOLCHAIN.md#audio-shutdown-revision) can generate the frozen project. Export uses the official editor and template separately. Their digests remain distinct in the receipt.

Default locations under `${XDG_CACHE_HOME:-$HOME/.cache}/io.viento.studio/toolchains` are `godot/4.7.2-stable/linux-x86_64/Godot_v4.7.2-stable_linux.x86_64` and `players/godot-4.7.2-v1/linux-x86_64`. The trusted host may set absolute `VIENTO_PLAYER_GODOT_BIN` and `VIENTO_PLAYER_KIT` paths. The editor, author documents and Lese cannot nominate these inputs. The prepared kit uses about 89 MiB in addition to the official editor. Allow extra temporary space for the verified tool copies, release output and ZIP. Use a temporary filesystem that permits execution.

```sh
node scripts/prepare-linux-player.mjs \
  --template /path/to/templates/linux_release.x86_64 \
  --notices /path/to/godot-source \
  --font /usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc \
  --font-notice /usr/share/doc/fonts-noto-cjk/copyright
node scripts/prepare-linux-player.mjs --check
```

The font paths above are defaults. The command refuses to overwrite an existing kit. Choose a new location for a replacement and run `--check` before exporting. Review rights and notices for your own game, media, scripts and any additional dependencies before redistribution.

### If the export stops

The desktop host stages the game under its own build cache. Allow enough room there for the template, private project and archive. The CLI also needs room on the filesystem used for temporary files. On Linux, choose a private disk-backed directory with `TMPDIR` before starting the CLI if necessary. A quota can be exhausted even when the volume has free space.

* **Storage quota** (`player_storage_quota`) means the account cannot allocate more space there. Check the quota before retrying.
* **Storage full** (`player_storage_full`) means the volume has insufficient space. Check both the working location and the destination.
* If a tool fails, inspect the build details and verify the pinned export kit.

After resolving the cause, start a new export. [See the desktop and CLI checks](test-results/desktop-progress/README.md).

## Command line

Run these from the Studio source tree. Use an existing frozen build directory, an existing output parent and a new ZIP name outside the frozen directory. Save the returned `delivery.archiveSha256` separately.

```sh
node scripts/project-build.mjs --command standalone --build /path/to/build --output /path/to/game.zip
node scripts/project-build.mjs --command verify-player --package /path/to/game.zip --sha256 "$EXPECTED_SHA256"
```

Verification can also check the inventory without an external digest by omitting `--sha256`. It never runs the received executable. The producer uses a private copy, rechecks the frozen inputs and publishes the verified ZIP by a no-replace hard link on the same filesystem. If hard links are unavailable, choose another destination. Interrupting preparation cancels it. A concurrent file at the destination survives.

## What the receipt covers

The ZIP has nine entries. `manifest.json` records the source, release profile and the eight other members with byte lengths and SHA-256 digests. These are `game.x86_64` (0755), `game.pck`, `README.txt`, the TTC and four notices under `licenses/`. The outer receipt records the manifest digest, ZIP digest and ZIP byte count. The pack is capped at 256 MiB. The archive and expanded inventory must each fit within 360 MiB.

The exporter stages the recorded files, applies the sustained scheduling policy in a private copy, and removes hosted observations and progress transport. An empty inspection project checks the exported data pack's scene and script mappings, resource imports and JSON hashes before packaging. The ZIP reader checks names, modes, limits, CRCs, sizes and hashes. The server checks its cached ZIP again before admitting a download. A changed cache entry expires with HTTP 410.

The game runs without the editor's session deadline. Runtime work per interval and live queues remain bounded. The [sustained hosted playtest](PROJECT_PLAYTEST.md) and [standalone launch check](test-results/linux-player/README.md) cover different sessions. Persistent standalone saves, other targets, signing, publication and installed-candidate acceptance are separate work.
