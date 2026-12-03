<a id="场景声音"></a>
# Scene audio

English is the canonical guide. [简体中文：preserved original](SCENE_AUDIO.zh-CN.md). See [Status](STATUS.md) for source, installed-application and platform acceptance; historical evidence retains its original execution conditions.

Scene audio is an independent declaration of tracks, stable resource IDs and timed cues. Godot performs actual playback. Author forms, resource audition and usage lookup have separate responsibilities. Neither existing Bevy execution channel currently provides scene audio. For media embedded in documents, see [Audio resources](AUDIO_RESOURCES.md); for behavior commands, see [Project audio controls](PROJECT_AUDIO_CONTROLS.md).

<a id="从场景首次添加声音"></a>
## Add audio to a scene for the first time

Save and register a Scene2D schema 2/3 scene, then import a supported PCM16 WAV through the resource library.

1. Select the scene in **Build and run → Scene audio settings**.
2. Choose an existing document type and a new JSON path. Configure 1–16 tracks: resource, music/effect role, volume, loop and trigger mode. **Timed playback** creates a play cue at the chosen 0–60 second time. **Triggered by behavior** creates no cue. Mixed modes and an entirely behavior-driven declaration are valid.
3. **Review new audio** checks the full declaration, scene relation and deduplicated resource bindings. Selected WAV bytes, recorded size and SHA-256 are checked again before commit.
4. **Save audio and relations** commits the audio source, its registration and the existing scene registration together. The scene source and resource bytes are preserved. Cancel writes nothing.
5. **Open audio source** continues in the ordinary editor. Opening settings again navigates to the existing declaration instead of creating another one.

Trigger mode is a creation-form choice, not a new stored field; all behavior-driven tracks produce `cues: []`. It does not create scripts or bindings. Resources must already be imported: the directory is limited to 256 WAV candidates and 128 MiB of deduplicated selected resources. Invalid or duplicate existing scene relations report an error rather than being replaced.

The host must grant `audio.create`; creation does not require an installed engine. The current Android storage host does not implement this write command. A recoverable v10 three-file journal guards explicit creation. An uncertain reply requires read-only observation of the same document, exact source and relations before another write; no automatic write retry occurs. The journal does not freeze or overwrite WAV content changed later. Language changes preserve inputs/IDs; changed source/session requires a new review. [Creation evidence](test-results/scene-audio-creation/README.md), [trigger-mode evidence](test-results/scene-audio-trigger-creation/README.md).

<a id="查看音轨使用位置"></a>
## Find track usage

In **Edit scene audio**, select **Show usage** for a track. The panel distinguishes current local cue targets from exact UUID string matches in the scene's explicitly linked, saved behavior document. Results identify source path, binding/instance, parameter and JSON field; parameter names are not interpreted as semantics.

Refresh saved behaviors explicitly after external edits. Switching tracks reuses the read snapshot; incomplete volume/time input does not block lookup. Read failure preserves editing and permits retry. The saved audio source must still match the editor baseline, including when the local form is dirty. Source/session changes and withdrawn read capability invalidate late results.

This is not whole-project static analysis: scripts, other scenes, unsaved behavior drafts and dynamically constructed references are excluded. No matches do not prove a track is unused; a match does not prevent deletion or repair references automatically. Existing cue targets must still be removed or redirected before deleting their track. The optional read-only service is unavailable in browse mode and the current Android storage host. [Usage evidence](test-results/scene-audio-usage/README.md).

<a id="就地定位提示与行为原文"></a>
### Locate cues and inspect behavior source in place

**Locate cue** selects the current form row by stable cue ID, not stale row number. **View parameter source** opens the previously read saved behavior snapshot inside the panel and selects that exact parameter string. **Relocate parameter** resets its selection; collapsing source returns to results.

This read-only source does not navigate the main editor, make another service request, modify a draft/review or stop audition. Language changes preserve the selection and scroll. Changing track, refreshing behaviors, collapsing usage or closing clears it; a failed refresh does not present stale text as new. [Navigation evidence](test-results/scene-audio-usage-navigation/README.md).

<a id="在行为参数中选择音轨"></a>
## Choose tracks in behavior parameters

After saving audio, use **Read scene audio tracks** in the scene's behavior editor, choose a named track and explicitly fill its stable UUID into a string parameter. Then review, apply to the source draft and ordinarily save. The directory does not play audio, change parameter type, create bindings or protect future deletions. See [Behavior audio picker](SCENE_BEHAVIORS.md#将音轨编号填入行为参数) and its [acceptance](test-results/scene-behavior-audio-picker/README.md).

<a id="先试用示例"></a>
## Try the example

Copy [examples/scene-audio](../examples/scene-audio/) into a disposable project. It includes registered declarations, relations, bindings and a generated 440 Hz PCM test tone.

1. Open `documents/audio/demo.json` in source editing, then **Edit scene audio**.
2. Edit track role, volume/loop and cue time/action; optionally copy/remove tracks, add/remove cues or reorder them.
3. **Check audio changes**, review complete before/after source, **Apply to source draft**, then ordinary **Save**. Cancel preserves the draft that existed before opening the form.
4. Check the scene's plan, build and test. A real audio-output Godot window exercises scene playback; headless commands and resource audition establish different facts.
5. Inspect backend files and **Deliver project**. The extracted Godot project loads audio using project-relative paths.

Existing scalar edits preserve unrelated source bytes, BOM and line endings; cue structure edits reuse stable-ID source slices. Selecting a new resource is explicit. Editing/checking never starts playback. Stable Scene2D instances require schema 2/3; schema 1 is not migrated automatically.

<a id="替换音轨使用的素材"></a>
## Replace a track's resource

Keep a track's ID and cues while choosing another registered WAV already bound to the audio document.

1. Import the WAV if necessary. Save/cancel the current ordinary draft before opening **World and objects**.
2. Select the **audio document object**, choose **Bind resource**, preview and save the binding. A valid existing binding may be reused; its role need not literally equal `audio`.
3. Return to **Edit scene audio → Read bound resources**, then explicitly choose the track's new WAV.
4. Check the full source, apply to the ordinary draft, save and rebuild. Reading the directory does not select, play or save anything.

The directory requires a uniquely linked registered Scene2D schema 2/3 scene and valid saved dependencies. The 256-candidate limit is counted before filtering to this document's bindings. Before apply, the host rechecks saved baseline, World/document/resource revisions. Stale results cannot write a draft. Unavailable current resources retain their IDs instead of being replaced; read failure preserves inputs and ordinary edits that do not change resources.

Binding Save and source Save are separate operations: canceling the source change does not undo a saved binding. Track changes/deletion do not remove resource files, registrations or bindings. Directory availability does not certify PCM content or hashes; build independently validates actual selected bytes and freezes only deduplicated used resources. The current Android host lacks this directory. [Resource selection evidence](test-results/scene-audio-resource-selection/README.md).

<a id="就地试听音轨素材"></a>
## Audition a track resource in place

Read bound resources, choose the WAV and explicitly click **Audition track**. It uses the current valid volume 0–1 and loop setting for the complete resource. Only one track auditions at once; selecting another audition stops the previous one. **Stop audition** remains available during preparation.

Pause/resume and the progress slider operate on the verified in-memory buffer without rereading/decoding. Seeking while paused stays paused. A non-looping seek to the end remains paused; explicit resume restarts from the beginning. A looping end maps to its start. Natural completion ends a non-looping audition. Stop and start again to reread current disk bytes.

Before decode, the host rereads the directory, checks source/World/object/resource identity and validates size, SHA-256, PCM16 mono/stereo 8–96 kHz WAV. Each file is at most 32 MiB; audition additionally bounds the predicted resampled float32 buffer to 128 MiB. This additional limit does not narrow build acceptance.

Editing, refresh, check, apply, close or page hiding stops even paused audition and invalidates late reads/decode/resume. Language changes retain the current form and audition state. Failure preserves inputs. WebAudio/resource-read support is optional: ordinary editing still works without it. This is full-resource audition, not cue execution, engine playback, scene-clock synchronization or physical-speaker acceptance. [Audition](test-results/scene-audio-audition/README.md), [transport controls](test-results/scene-audio-audition-transport/README.md).

<a id="复制与移除已有声音轨道"></a>
## Copy and remove tracks

**Copy track** appends a new UUID with the same resource and current role/volume/loop. Incomplete numeric input is retained for later correction. Cues are not copied and nothing plays automatically. Maintain 1–16 tracks and at least one remaining track.

Before **Remove track**, remove or retarget every local cue that references it. Behavior/script references need separate author review: lookup is advisory, and removed IDs can still cause runtime errors. Other track identities/order remain; no asset/binding is deleted. Rebuild to use saved changes; existing frozen runs keep their original declaration. [Track authoring evidence](test-results/scene-audio-track-authoring/README.md).

<a id="增删已有声音的时间提示"></a>
## Add and remove timed cues

Maintain 0–64 cues. New cues append with stable IDs, defaulting to play at 0 seconds; choose a declared target track, time 0–60 seconds and `play`/`stop`. Removing all cues keeps tracks available for behavior control and does not stop an already running project.

Check/review/apply/save remains the common path. Existing source slices are retained where possible; creating or deleting a cue does not reidentify other cues. A local edit does not change a frozen build. See [cue authoring](test-results/scene-audio-cue-authoring/README.md).

<a id="调整提示目标轨道与顺序"></a>
## Change cue targets and order

Choose a current track for each cue and use **Move up / Move down**. Changing selection alone is not an implicit resource operation. Runtime sorts by time and uses author-array order for equal timestamps; reordered simultaneous play/stop cues can therefore change the result. IDs, other fields and unrelated source remain. Review the full candidate and ordinarily save. See [cue order evidence](test-results/scene-audio-cue-arrangement/README.md).

<a id="声音声明"></a>
## Audio declaration

```json
{
  "format": "viento-scene-audio",
  "schemaVersion": 1,
  "sceneObjectId": "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  "tracks": [{
    "id": "77777777-7777-4777-8777-000000000001",
    "resourceId": "99999999-9999-4999-8999-999999999999",
    "role": "music", "volume": 0.25, "loop": true
  }],
  "cues": [{
    "id": "66666666-6666-4666-8666-000000000001",
    "trackId": "77777777-7777-4777-8777-000000000001",
    "atSeconds": 0, "action": "play"
  }]
}
```

All declared fields are required. Unknown/duplicate JSON fields and invalid values are rejected. IDs are lowercase UUIDs; track and cue IDs are unique within their respective collections. `role` is a purpose label, not a mixer bus.

| Item | Contract |
| --- | --- |
| Tracks |1–16; each selects one resource, which may be shared|
| Volume/loop |linear 0–1; independent strict loop boolean per track|
| Cues |0–64; `play` restarts from the beginning, `stop` is idempotent|
| Timing |0–60 seconds after scene start; stable author order at equal times|
| Source |at most 32 KiB; one explicitly selected declaration per scene|
| Execution resources |PCM16 WAV, mono/stereo, 8–96 kHz;32 MiB/file and 128 MiB total frozen bytes|

Resource import/embedded media may accept other formats; scene execution does not automatically transcode them. Logical sampling does not infer resource duration or natural playback completion.

<a id="关联与迁移"></a>
## Relations and migration

Register the JSON as an ordinary `viento-document`, using a project-defined type and structured parser. The scene has a unique `audio` relation to it. The audio registration references `sceneObjectId` and binds every used resource, for example `{ "assetId": "<UUID>", "role": "audio" }`.

Missing/duplicate declarations, broken links, unbound resources and changed hashes block build with source diagnostics. Unlinked JSON remains ordinary data. Full project backup/resource packages preserve the registered dependency graph; generated delivery contains `project/audio/<UUID>.wav` and its frozen metadata and does not depend on the original author directory. Runtime state is not written back to OC documents.

<a id="分层与后端"></a>
## Layers and backends

The shared Rust core owns `sceneAudio.inspect` and `sceneAudio.sample`: strict validation, stable cue ordering, commands and logical state at a sample time. Missing WASM support fails explicitly rather than switching to another JavaScript interpretation. The neutral `viento-audio-plan` requires `audio.nonspatial`/`audio.timeline`; independent Godot playback uses native `AudioStreamPlayer` and validated `VIENTO_AUDIO` schema 1 observations.

Tracks sharing a resource retain independent loop settings. Scene exit stops playback; cancellation/failure terminates the child process. The fixed headless smoke advances two 0.25 second steps, so later cues need a longer window/session. Native mixer evidence checks PCM output/silence/loop/stop; it is not physical-speaker or device acceptance.

Bevy output, mixer buses, volume automation, streaming long tracks, spatial attenuation, audio combined with limited control replay and Android scene-audio runtime remain outside the current contract. See [audio acceptance](test-results/scene-audio/README.md), [Build](PROJECT_BUILD.md) and [Backend projects](BACKEND_PROJECTS.md).
