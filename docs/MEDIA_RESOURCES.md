# Images, video and audio

[Retained Chinese reference](MEDIA_RESOURCES.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

Desktop and the local browser editor can import, reference and preview media in any document type. Original files belong to the workspace's asset store, not the program installation.

## Import and insert

Enter editing, place the caret in source or a text field, then choose Insert media → Import. Multiple files, supported-file drag/drop and pasted images are accepted. Search/filter existing registered assets to reuse them. Inspect the draft preview and save explicitly.

| Kind | Import formats |
| --- | --- |
| Image | PNG, JPG/JPEG, WebP, GIF, SVG |
| Video | MP4, WebM, MOV |
| Audio | MP3, WAV, OGG/OGA, Opus, FLAC, M4A, AAC |

Each file is limited to `256 × 1024 × 1024` bytes. Import checks extension and content signature, retains encoding and does not transcode. A supported import is not proof that a browser/WebView can decode it.

Import protects the insertion location and temporarily blocks conflicting save/navigation. Cancel/failure clears incomplete temporary files; already-registered successes in a multi-file import remain reusable. Asset ingestion and document Save are separate: discarding a document draft does not delete successfully registered assets. Intact identical registered content is reused.

## Draft behavior and syntax

**Source 0.4.7.** In Markdown or plain text, select a word in **Source** or **Blocks**, insert an asset, then press `Ctrl/Cmd+Z` to restore the word. The same action works in a text field. Undo affects the reference in the draft. An imported asset remains in the project. This shortcut relies on the current text control's native history.

When you choose an existing asset in JSON or YAML, **Cancel insertion** or Esc stops the pending change. The picker stays open. In **Source**, Studio keeps the comma and the new list entry together as one undoable edit when the control can reproduce the exact prepared text. In **Blocks**, or if the original line endings cannot be represented exactly, Studio reloads the prepared text to preserve its formatting. A reload can clear the control's undo history.

The picker refreshes its list on every open. If a field is numeric, a switch, filtered out or folded away, you can still browse assets and export originals. Close the picker and select a visible text field to enable insertion. A changed document or selection requires a new insertion point.

In **Fields**, changing a media object's `type` to `audio` makes the picker for that object's `src` show audio files immediately. Resetting `type` switches the picker back. This works for editable, unique string keys in the same JSON or YAML object, including objects in a list. The author still chooses the replacement asset.

Markdown/text inserts markers at the caret; JSON/YAML appends `{type,src,caption}` to a suitable media list (or root array). A conflicting non-list field is retained and an unused name is chosen. Text fields insert escaped markers; an existing media object's src can be replaced by a same-kind asset. Edits preserve unrelated values/comments/BOM/line endings. Invalid structure retains the draft and requests correction.

```md
![Portrait](asset:00000000-0000-0000-0000-000000000001)
!video[Motion reference](asset:00000000-0000-0000-0000-000000000002)
!audio[Voice](asset:00000000-0000-0000-0000-000000000003)
```

UUIDs must exist in the project. Structured objects use image/video/audio, stable src and optional caption. Fenced examples are not references. Draft players never auto-play and stop when editing/document/preview changes. Rendering a preview does not save it.

New files use `media/images`, `media/videos` or `media/audio` and UUID filenames in the active store; registrations retain original names under metadata/assets. Existing paths/IDs stay intact and old assets/... references remain compatible. External stores use the same identities; never insert local absolute paths into source.

## References, attachments and export

Insert media changes the current draft. World resource binding explicitly associates an already-registered asset with an object/purpose and does not insert a source marker. One file can have many references/bindings. File presence alone is not fingerprint verification.

| Goal | Export |
| --- | --- |
| Retrieve one original file | Export original from a media card/package row: exact bytes, no UUID/dependencies |
| Reuse selected identities and dependencies | Selective resource package |
| Share a readable document | Offline HTML or Markdown with referenced/bound media |
| Move the whole author project | Complete .viento.zip with all assets/metadata/templates |

Single-file export can leave the draft open. Other exports read saved content. See [Export](EXPORT.md), [Resource packages](RESOURCE_PACKAGES.md) and [external bindings](WORKSPACE_LAYOUT.md).

## Playback and backend limits

Missing/offline/unsupported files produce diagnostics and an original-file entry. Browser/WebView/system codecs determine document playback. Audio uses normal buffering without autoplay; see [Audio syntax](AUDIO_RESOURCES.md).

Android currently preserves archive media bytes and references but has no asset picker/access/playback integration. Document media support is separate from game execution: Godot Scene2D consumes declared images and the separately supported PCM-WAV scene-audio workflow. Video game playback and arbitrary formats are not implied. Bevy has its own narrower capabilities.

Format/insertion implementations are in engine/media-format.mjs and engine/media-insertion.mjs. See [Scene audio](SCENE_AUDIO.md), [Build](PROJECT_BUILD.md) and [Testing](TESTING.md).

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="图片视频与音频资源"></a>
<a id="导入或复用素材"></a>
<a id="编辑与预览"></a>
<a id="引用与文件位置"></a>
<a id="正文嵌入与对象资源绑定"></a>
<a id="导出与迁移"></a>
<a id="平台和运行边界"></a>
<a id="实现与验证入口"></a>
