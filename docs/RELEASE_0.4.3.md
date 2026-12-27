# Viento Studio 0.4.3

28 December 2026 · Source release

This release connects a small edit to a longer playtest and a playable Linux handoff. The [previous release](RELEASE_0.4.2.md) introduced source folders, Godot projects and language services.

## Review a field suggestion

Open **World & objects → Edit property → Lese field suggestion**. [Try a local reply](LESE_HARNESS.md#try-a-suggestion) with the pinned LeseLang 0.5.1 worker. Hosts can supply their own driver. The standard panel needs no online model or API key.

Compare the saved and proposed values, then choose **Use in draft**. Review the precise source diff before saving. **Tab** and **Shift+Tab** reach both sides. The focused pane stays in view when the window changes size. If another editor changes the source, start a fresh review. If a save response is lost, check the saved value before proceeding.

## Build and test a game

- [Create a keyboard layout](PROJECT_ASSEMBLY.md#create-an-input-map-and-return-to-an-assembly-draft), review the affected actions and repair a missing checkpoint binding. Edit keys or add an alternate key without replacing the entire map.
- Configure [menu buttons](PROJECT_MENU.md) and [checkpoint progress](GAME_PROGRESS.md#continue-sky-crossing). Use the [two reference games](EDITOR_PROGRESS.md#try-a-complete-example) to test a new game, a saved slot and a later launch.
- Run an [extended playtest](PROJECT_PLAYTEST.md) on a frozen Godot assembly. [Review a transfer](PROGRESS_TRANSFER.md) before replacing a local save, or [recover an interrupted save](EDITOR_PROGRESS.md#recover-an-interrupted-playtest-save).

## Choose the handoff

| Recipient | What to send |
| --- | --- |
| Another Studio author | A [portable author archive](EXPORT.md#complete-author-archives) with project documents and assets |
| A developer | The [generated project](PROJECT_BUILD.md) and instructions for its engine |
| A Linux x86_64 player | A [standalone ZIP](LINUX_PLAYER.md) exported with the prepared author kit, including the runtime and fonts |

The standalone player keeps progress for one session. Studio playtest slots stay separate from the game archive. The [two-game export checks](test-results/linux-player/README.md) and [sustained play checks](test-results/project-playtest/README.md) describe the development runs that preceded this release.

[Release verification](test-results/release-0.4.3/README.md) · [Installed versions](STATUS.md#versions-and-delivery) · [Remaining 0.5.0 gates](MILESTONE_0.5.0.md)
