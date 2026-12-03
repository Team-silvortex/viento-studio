# Audio references

[Retained Chinese reference](AUDIO_RESOURCES.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

Audio uses the same asset registration, insertion and migration workflow as images/video in every document type. [Media](MEDIA_RESOURCES.md) owns general operations. **Document playback formats are independent of engine runtime formats**; [Scene audio](SCENE_AUDIO.md) describes Godot's declared PCM-WAV support.

## Insert and play

On desktop/browser, import or drag audio, or search/filter the existing asset picker. MP3, WAV, OGG/OGA, Opus, FLAC, M4A and AAC imports are allowed up to 256 MiB. No transcoding occurs; actual decoding depends on the browser/system.

Players provide play/pause, seek and original download without autoplay. Normal buffering avoids short-OGG duration/seek issues in Linux WebKit; it does not start playback. Replacing a preview/leaving editing pauses the old player. Offline/missing/unsupported content retains a useful diagnostic and original-file entry.

```md
!audio[Character voice](asset:00000000-0000-0000-0000-000000000001)
```

```yaml
voice:
  type: audio
  src: asset:00000000-0000-0000-0000-000000000001
  caption: Character voice
```

Any suitable field/list may contain the structured object; no character-specific key is required. Fenced examples stay code. Source/section/field edits preserve unrelated text/comments/line endings. New files use `media/audio/<UUID>.<extension>` in the active store and audio registrations; existing IDs/paths and old asset references remain readable.

Identical intact imports reuse registered content. Canceling the document draft retains already-ingested audio; invalid/oversized/interrupted uploads remove incomplete temporary files.

## Export and hosts

Reader HTML includes referenced/bound audio players and downloads. Markdown includes original files with relative links, while sources/ retains exact input. Complete archives include every original file, registration and source; external media becomes portable assets/ and UUID resolution survives a new root. Single original export and selective packages have their own [Export](EXPORT.md) entries.

Android archives retain bytes/references but asset access/insertion/playback is not connected. Native codec/seek/device behavior requires actual host tests; a backend playback acknowledgement is not speaker evidence.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="音频资源引用"></a>
<a id="编辑与播放"></a>
<a id="文件与引用"></a>
<a id="导出与迁移"></a>
