<a id="行为驱动场景声音"></a>
# Behavior-driven scene audio

Godot project behaviors can request play/stop for tracks declared in the current scene. This is separate from [project events](PROJECT_EVENTS.md), asset audition, and author editing: normal callbacks and event callbacks share the same port; an independent view displays actual command receipts and frozen behavior/track sources.

Current source is **0.3.5**; [Status](STATUS.md) separates it from the locally verified **0.2.0** installation. Earlier integration conditions remain in [history](history/runtime-guides-2026-10-25.md#行为声音控制) and the exact [Chinese reference](PROJECT_AUDIO_CONTROLS.zh-CN.md). Use [scene audio](SCENE_AUDIO.md) and [content-based protocol selection](PROJECT_BUILD.md#当前项目协议选择).

<a id="作者工作流"></a>
## Author workflow

1. Import PCM16 WAV into media, create a saved Scene2D's tracks through **Scene audio settings**. Existing declarations use **Edit scene audio**.
2. Choose **Triggered by behavior** to omit timed cues; all such tracks yield `cues:[]`. Timed/behavior control can coexist. Add/remove/retarget/reorder cues through the audio editor; simultaneous cues follow list order. This does not change script track_id.
3. **New Script → Godot / Event audio**, review/save normally; bind to a member instance. **Edit scene behavior → Read scene tracks**, select the String `track_id`, explicitly fill UUID, Check → Review → Apply draft → normal Save. Manual UUID entry is allowed; a new script alone creates no binding/run. The basic starter subscribes sound and deferred-publishes true: true plays from start, false stops.
4. Save an [assembly](PROJECT_ASSEMBLY.md), check/build/run it.
5. **Build & Run → Audio control records** filters by track/resource. **Open control source** reveals behavior; **Open track declaration** reveals frozen audio source/exact range if available.
6. **Deliver project** exports generated coordinator/audio module/members/scripts/WAV, importable with Godot in another directory.

A separate **Godot / Project event plays audio** starter subscribes event_name, plays track_id, optionally filters instance_id, and does not self-play on ready. See [jump/landing wiring](SCENE_PHYSICS2D.md#用角色运动事件驱动动画与声音).

[Copying a track](SCENE_AUDIO.md#复制与移除已有声音轨道) creates a new UUID without cues/behavior references. Removing first requires resolving cues, but arbitrary scripts are not statically checked for old UUIDs. Update parameters/calls explicitly; stale IDs fail on request. No timed cues does not mean no behavior use. Assets/bindings remain.

[Replacing a track resource](SCENE_AUDIO.md#替换音轨使用的素材) uses **World & Objects → Bind resource**, then explicit saved bound-resource selection in audio editor. Track ID stays, so old track_id still refers to it. Binding save and content save are separate; playback changes only after save/rebuild. Directory checks registration/declaration, not WAV bytes/hash; build revalidates independently.

Track catalogs only read saved scene/audio identity/relations, no WAV/build/play/save, and chosen UUID text has no lasting reference protection. They can fill any String parameter without inferring intent. See [picker evidence](test-results/scene-behavior-audio-picker/README.md). Ports are project-only; ordinary single-scene starters return safely. UUIDs resolve only in current scene, never paths/other-scene names. UI preserves author IDs in all languages.

<a id="接口与执行顺序"></a>
## Interface and order

```gdscript
@export var track_id: String = ""

func _on_sound(value) -> bool:
    if typeof(value) != TYPE_BOOL:
        return false
    var project = get_meta("viento_project")
    if value:
        return project.play_audio(track_id)
    return project.stop_audio(track_id)
```

`play_audio`/`stop_audio` return boolean: **true means accepted, not audible or applied yet**. Play restarts; stop is idempotent but every actual execution receives its own receipt. Frozen declaration controls volume/loop/resource, no author write.

Ready may precede player initialization, so requests queue independently. After full scene/tracks/zero-time cues initialize, safe points drain events, then audio in request order, then animation/transition/normal finish as required. New event-callback audio joins the queue. Later due timeline cues execute before behavior commands at that safe point and may override earlier results at future times. This is discrete control, not a sample-accurate music timeline.

**256 accepted requests/run /64 pending**. Unknown current-scene track/overflow fails at originating behavior; rejection consumes no sequence/quota. Expired/ended/failed ports return false and cannot control next visit. Exit stops current-scene audio; new run has empty command history. Failure/cancellation may leave accepted pending requests, without fabricated completion/rollback of earlier effects. Problems shows actual failure; observations retain only admitted receipts.

<a id="观察记录与中间层"></a>
## Observation and middleware

Receipts show continuous session sequence/action/visit/local time/track/resource UUIDs plus separate frozen sources. Scene changes preserve history/filter; new task clears; historical source never becomes today's same-ID source. Task/visit/draft guards protect reveal. Applied play proves a backend player call, not hardware output or still-playing state. Natural end/current position/device/mix measurements are outside this contract; timed cues retain their separate original stream.

Portable ledger/admission/query and Godot queue/player bridge are separate; GUI reads validated snapshots, not logs, with no play port. Rust retains declaration/empty-cue validation without a new ABI. Protocol4 originally added audio-command and start/end audioCommandSequence, preserving project1–3, single-scene, audio subprotocol1, author assembly/plan1. Base generator0.11/assembly5 remain distinct from current content-selected versions and execution adapter fingerprints. Old caches rebuild when fingerprints change; old exported ZIP keeps code. Unified project manifest/delivery format does not upgrade because of audio.

Audio schema1 permits **0–64 cues**, retaining old nonempty semantics; older installed validators may require a cue. Project [pause](PROJECT_PAUSE.md) now freezes audio with gameplay. Per-track pause/seek, real-time volume, natural-end observation, Bevy audio, spatial sources, buses/mixing remain separate future interfaces. See original [audio-control acceptance](test-results/project-audio-controls/README.md); its source/browser proof is not new Android/installer/device acceptance.
