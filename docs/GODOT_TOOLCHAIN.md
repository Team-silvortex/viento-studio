# Local Godot toolchain

[Retained Chinese reference](GODOT_TOOLCHAIN.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

The trusted host selects Godot using VIENTO_GODOT_BIN. Author projects cannot nominate/replace executables. Tools live in external cache/tool directories and are not author assets or members of generated-project ZIPs.

For [existing Godot projects](GODOT_PROJECT_PREVIEW.md), the Linux desktop offers a native picker when no editor is configured. Cancelling executable selection opens a read-only viewer with cross-file search. The CLI accepts `--godot`. It can search, review, save and recover a batch without launching Godot. Add `--read-only` when opening to disable changes. Running requires a trusted editor outside the selected project.

## Player export

[Prepare the Linux release kit](LINUX_PLAYER.md#prepare-the-author-host) independently of the build and playtest editor. `VIENTO_PLAYER_GODOT_BIN` selects the pinned official exporter and `VIENTO_PLAYER_KIT` selects the matching release executable, CJK font and notices. Neither setting changes the assembly generator or the frozen build fingerprint. Run `node scripts/prepare-linux-player.mjs --check` before testing a new host.

## Audio-shutdown revision

The local viento_audiofix1_ed1daf0bf revision is based on Godot 4.7.2 commit ed1daf0bf001b61586d9930840f2f1394092c079 and backports the final five-line change from upstream PR #122742. It clears remaining playback references after audio drivers stop, addressing the recorded WAV/PlaybackWAV shutdown leak. This is a local backport, not a claim that the upstream PR merged. It changes neither Viento protocols, author data nor generated scripts.

The [patch](../scripts/patches/godot-audio-shutdown.patch) and [pinned source manifest](../scripts/patches/godot-audio-shutdown.json) record reproducible inputs. [Acceptance](test-results/godot-audio-shutdown-patch/README.md) records binaries/build flags/scope; [investigation](test-results/godot-audio-shutdown/README.md) retains the unpatched baseline.

## Rebuild

Use a directory outside the project. Fetch/check the pinned source archive, retain the original audio_server.cpp hash, check/apply the patch and confirm exactly five inserted lines. Use SCons 4.11.1 (an isolated pip target is sufficient), required fixed AccessKit 0.22.3 headers/static library and normal engine features.

```sh
BUILD_NAME=viento_audiofix1_ed1daf0bf \
PYTHONPATH=/absolute/build/scons-site \
python3 -m SCons platform=linuxbsd target=editor arch=x86_64 \
  use_llvm=yes linker=lld debug_symbols=no lto=none -j3
```

The editor target is required because Studio calls editor/import phases; an export template is not a replacement. Keep thread/audio/graphics/accessibility support. Other platforms/binaries need independent acceptance.

## Validate and switch

Run immediate-exit, pause, multi-player, failure-exit and loop-release probes, then scene/project audio and scene-switch tests. Check exit status, business assertions and complete verbose output; filtering warnings or extending sleeps is not a fix.

Store an accepted binary with license/source manifest in its own revision directory. Update only the local launcher default; explicit VIENTO_GODOT_BIN remains higher priority. Retain the official binary/old launcher for rollback. Already-running Studio processes do not restart automatically.

Frozen builds record tool version and SHA-256. Running an old build with a different binary produces runtime_tool_changed: explicitly rebuild rather than alter the old manifest. Author source/assets require no migration and old observations remain historical.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="godot-本地修订工具链"></a>
<a id="音频退出修订"></a>
<a id="重建"></a>
<a id="验证切换与回退"></a>
