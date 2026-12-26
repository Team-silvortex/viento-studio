# Viento Studio 0.4.2

26 December 2026 · Linux desktop and source release

Open a folder of code or an existing Godot 4 project from the Library. Both entries work directly with the files you choose. You can keep several drafts, check a change across files and decide exactly what to save.

## Try it on Linux

1. Choose **Open source folder**. Open two files and edit one without saving. Press **Ctrl+Shift+F** to search the folder, including your draft. Choose the matches to replace and review the changes in their tabs. [Try a two-file change](SOURCE_WORKSPACE.md#try-a-two-file-change).
2. Select **ƒ** for [language services](LANGUAGE_SERVICES.md). Press **Ctrl+Shift+O** for an outline, **F12** to follow a definition and **Alt+Left** to return. JSON includes syntax checks and a formatting preview. Other actions depend on the file and the local tools you enable.
3. Press **Ctrl+S** to review one file or **Ctrl+Shift+S** to review all changes. Confirmation writes to the selected folder. A changed file interrupts the save for review. You can restore the previous save through drafts during the same session.
4. For a game, choose **Open Godot project** and select `project.godot`. Follow a diagnostic to the source, review a repair and [run again](GODOT_PROJECT_PREVIEW.md#repair-a-problem-and-rerun). A trusted Godot 4 editor runs a temporary copy. Only run projects you trust.

## Integration and limits

- The desktop, local browser host and CLI share file review and language services. [Lese](LESELANG_CONTROL.md#inspect-a-source-folder) can inspect saved files and propose selected changes. The editor retains control of draft application and confirmed saves.
- The built-in GDScript index matches declarations by name. Godot provides engine diagnostics. TypeScript, rust-analyzer and clangd are [optional local tools](LANGUAGE_SERVICES.md#opt-into-local-tools). They are not bundled.
- Source sessions stay separate from Viento author projects, recent workspaces and project archives. Keep your own source backup. No author assets or external engines are bundled with the application.

[Verification](test-results/release-0.4.2/README.md) · [Installation and platform scope](STATUS.md#versions-and-delivery) · [Previous release](RELEASE_0.4.1.md) · [Roadmap](ROADMAP.md)
