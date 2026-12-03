# Scene audio example

[Retained Chinese reference](README.zh-CN.md) · [Documentation policy](../../docs/DOCUMENTATION.md)

Copy this synthetic workspace before editing. Two tracks share an original one-second 440 Hz PCM16 mono WAV. The music track loops at volume0.12, plays at0 and stops at0.5 seconds; the one-shot effect at volume0.3 starts at0.25 seconds. Role is a use label, not a mixer bus. No external store or author script is bound.

Open documents/audio/demo.json → Edit scene audio, change track/cue fields, review/apply and save. Build target is documents/scenes/demo.json. Bounded headless execution reaches0.5 seconds; actual speaker output needs a device test.

```sh
cp -a examples/scene-audio /tmp/my-audio-workspace
node scripts/project-build.mjs --root /tmp/my-audio-workspace --scene documents/scenes/demo.json
```

The copy destination must not exist. [Audio](../../docs/SCENE_AUDIO.md) describes Godot setup, relation/dependency closure and project delivery. Bevy rejects audio capability. The generated tone uses the repository license and has complete registered hashes; decoding/playback state is not speaker evidence.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="场景声音示例"></a>
