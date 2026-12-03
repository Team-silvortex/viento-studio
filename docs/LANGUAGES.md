# Interface languages

[Retained Chinese reference](LANGUAGES.zh-CN.md) · [Documentation policy](DOCUMENTATION.md)

Open Settings → Interface language in the library or editor and choose Simplified Chinese, English or Japanese. Switching is immediate and offline. The current first-use default remains Simplified Chinese; **English-first documentation does not change this UI preference**.

## What is translated

Library/editor actions, saves/conflicts, media, exports, known diagnostics and application-owned native-dialog titles follow the selected language. Author source, filenames, character names, project-defined labels/types/templates and metadata keys remain unchanged. System picker buttons and unknown raw platform/parser diagnostics belong to their provider.

Switching preserves document/search/filter/tree state, source/section/field drafts, caret, save location and media state. Untouched default project names can change language; a user-entered name is retained. Generated Content headings follow display/export language; author-written headings remain source data. Old layouts need rebuilding to acquire this distinction.

IME composition confirmation must not trigger save or conflict choices; search waits for composition end. Narrow toolbars wrap, and long translations must not obscure controls/content. Android offers the same UI languages but has separate media/export limitations.

## Preference storage and races

Desktop uses the Tauri configuration directory's preferences.json, separate from workspace selection and recent projects. Browser uses origin-local `viento-ui-language`, synchronized across same-origin tabs. Android uses local WebView storage. Clearing site/app data or uninstalling removes the preference. Preferences never enter author archives.

Hosts subscribe to notifications before reading the initial value. New notifications win over late read/save results; irrelevant storage events are ignored. Delete/clear resets the default. Invalid settings are reported rather than silently rewritten as a successful default read. Failed saves retain the confirmed language; timed-out requests are aborted and may be retried. The settings selector/close controls are temporarily locked during save and then restored; progress/errors also retranslate.

## Export language

Reader exports freeze the interface language **when export starts**. Offline navigation, attachment/download labels, footer, Markdown media labels and package README use that language even if the UI later switches. HTML declares lang. Sources, metadata and media remain exact; project/media names and captions are not automatically translated. Complete author archives contain no local language preference.

## Developer contract

`web/i18n/languages.js` shares the browser/service language list; native enums must agree. Static markup uses data-i18n and dynamic messages use t()/parameter templates. English/Japanese dictionaries currently use Chinese UI keys with `{0}` placeholders. Do not translate arbitrary DOM or author strings. Use explicit uiMessage/asUiMessage structures for nested messages that must retranslate; ordinary string parameters remain unchanged. Matching is exact, not normalized by spaces or full-width characters.

Backend user messages carry `{key,values}` plus compatible raw errors. Frontend diagnostics accepts known dictionary keys and constrained nested structures; paths/labels remain raw parameters. Add both dictionaries for new diagnostics rather than replacing arbitrary error fragments.

`i18n-coverage.test.mjs` uses Acorn to check marked UI/export/backend strings, key agreement, duplicates, empty values, placeholders and host lists. Acorn is development-only. Settings tests exercise real modules, controlled async ordering and HTTP timeout cancellation; native-window acceptance is separate. Desktop preparation generates `desktop/ui/i18n/` from the shared source; do not maintain or commit a second dictionary copy.

See [Testing](TESTING.md), the retained reference and original [translation](TRANSLATION_REFINEMENT_b.4.3.md)/[input](USABILITY_INPUT_b.4.3.md) reports for native test switches and historical scope.

<!-- Compatibility anchors for links into the retained Chinese guide. -->
<a id="界面语言"></a>
<a id="导出语言"></a>
<a id="存储与迁移"></a>
<a id="增加语言"></a>
