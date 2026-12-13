# Film workflow

[Retained Chinese reference](FILM_WORKFLOW.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

The film starter, introduced in source 0.3.0, shares definitions, objects, documents, assets and migration with game projects. Package ID is `org.viento.oc-film`, independently versioned at 1.0.0. Current source/install distinctions are in [Status](STATUS.md).

Use standard Film for scripts, storyboards and production notes. For an ordered shot list, linked media, sound cues, timeline editing, MP4 export and review, follow [Make a vertical narrative Short](FILM_SHORTS.md). The preset adds a ninth document type, **Episode brief**. Both options keep production data independent of game engines.

## Create a film project

In the library choose New → Film, keep the standard production preset, then choose a name and location. Source/asset directories start empty; eight types/templates are copied into the project. Blank remains the default and existing projects are unchanged.

| Type | Suggested directory | Parser | Purpose |
| --- | --- | --- | --- |
| document | documents/ | structured | Format, genre, theme, style, audience, goals |
| character | characters/ | structured | Identity, motivation, personal history, relationships, performance references |
| outline | outlines/ | prose | Conflict, plot, scene order, ending, setup/payoff |
| scene | scenes/ | prose | Time/place, participants, action, dialogue, transitions |
| shot | shots/ | structured | Number, scene, framing, viewpoint, movement, estimated duration, image/sound |
| location | locations/ | structured | Environment, shooting conditions, lighting, recording references |
| production-plan | production-plans/ | structured | Shooting/recording/editing, resources, schedule and delivery checks |
| prop | props/ | structured | Users, appearances, narrative purpose, design and continuity |

Except for the document row, suggested paths are relative to documents/. These are editable starters for shorts, animation, episodes or game cinematics, not a fixed package for each production genre.

## Author the work

Start with premise/outline, characters and script scenes; keep a character's own history in its character document. Use explicit World relations and registered resource bindings when machine-checkable links are needed. Scene/outline prose protects repeated speaker names and colon-bearing dialogue from being merged into metadata.

Break a scene into shots when useful. Full dialogue may stay in the scene; shot text records its relevant image/sound. Estimated duration such as approximately five seconds remains ordinary author text, not an executable clock/cut. Add location/prop/production plans as needed, using normal review/save/reopen.

A film type named scene does not imply Scene2D/Scene3D semantics. Executable scene editors/build adapters require their explicit formats. Fields such as belongs to scene are text until an explicit registered relation is created.

## Media and delivery

Insert registered/imported images, video and audio through the ordinary [media editor](MEDIA_RESOURCES.md); references keep stable IDs and files stay in project assets/metadata, outside the application. Starters include no reference works or media. Codec/size/Android limits are unchanged.

Share scripts/storyboards using document exports, migrate the whole project with .viento.zip, reuse selected objects/assets with resource packages, or export individual original media. An author archive is not a movie; selecting Film does not automatically run a Godot/Bevy build.

The [Shorts timeline](FILM_TIMELINE.md) supports non-destructive picture editing and [continuous preview with sound cues](FILM_TIMELINE.md#play-across-clips). The [cue mixer](FILM_TIMELINE.md#mix-a-sound-cue) changes the sound of a cut while preserving the storyboard. Studio exports a frame-based sequence and can review a registered MP4. [Independent audio clips](FILM_TIMELINE.md#place-independent-audio-tracks) can cross shots and overlap. [Captions and compositing](FILM_TIMELINE.md#add-captions-and-overlays) combine a subtitle lane, titles and inset images or videos in the episode canvas. [Keyframes and transitions](FILM_TIMELINE.md#animate-layers-and-transition-between-shots) animate layer rectangles and opacity and blend picture clips on the same clock.

In Studio 0.4.0, [render the latest saved cut as an MP4 on Linux](FILM_TIMELINE.md#render-an-mp4-on-linux). Choose **Import for review** before leaving the timeline, or register an externally produced MP4 in Media. [Compare it with a saved candidate](FILM_SHORTS.md#compare-two-movies), record the viewing notes and designate the chosen master. [Download the delivery ZIP](FILM_SHORTS.md#deliver-a-saved-master) for the recipient and keep the full author archive for future edits.

This parallel template does not add requirements to the two-game 0.5.0 milestone. See [Templates](PROJECT_TEMPLATES.md), [Roadmap](ROADMAP.md) and the scoped [film evidence](test-results/film-template/README.md).

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="影视创作工作流"></a>
<a id="创建影视工程"></a>
<a id="从人物与场次开始"></a>
<a id="图片视频与音频"></a>
<a id="分享迁移与交付"></a>
<a id="后续镜头执行能力"></a>
