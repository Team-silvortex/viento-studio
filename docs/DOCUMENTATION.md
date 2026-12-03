# Documentation policy

English is the primary language for maintained Viento Studio documentation. This policy changes documentation ownership and navigation; it does not change the default UI language or translate author data.

## Canonical pages

Use stable, language-neutral paths such as `GETTING_STARTED.md` and `PROJECT_WORKFLOW.md` for the current English guide. Maintain an English title, explanation, table labels and navigation. Product terms, API identifiers, filenames, source examples, user labels and quoted diagnostics keep their actual spelling. Explain a localized button name when the interface makes it necessary.

| Question | Source of truth |
| --- | --- |
| What is Viento and how do I start? | Root README and Get started |
| What is implemented, released, installed or verified on a platform? | Status |
| How do I perform a task; what does a format mean? | Workflow and the owning subject guide |
| How does the current implementation fit together? | Architecture, modules, engine and middleware guides |
| What should be built next? | Roadmap |
| What must pass before a milestone? | Milestone acceptance gates |
| How do I reproduce verification? | Testing and a feature's test drivers |
| What happened in a particular run or release? | Its immutable report, logs and evidence inventory |
| Why was a design chosen? | ADRs and explicitly labeled design documents |

Do not append the same development diary to the README, status, architecture and roadmap. Update each owning section and link to one scoped verification report.

## Retained translations and history

A `*.zh-CN.md` companion is the exact pre-conversion Chinese reference unless explicitly labeled as a maintained translation. It preserves detail and old terminology while the English guide becomes the entry point. It may describe an earlier source version: current behavior and release/install scope are determined by the English status and owning guide. Do not silently edit a retained reference to make a new test appear historical.

Versioned release notes, bug reports, ADRs, long-term design records, historical snapshots, test results, screenshots, original logs, source fingerprints and third-party documentation remain in their original language. They are records, not competing current manuals. The feature atlas likewise retains evidence notes, score rationales and stable IDs in their recorded language. An English reading guide explains how to interpret it. No score or capability is increased because its documentation was translated.

Existing public paths and heading anchors should remain valid. When translating a heading, retain the former anchor explicitly or update and validate every incoming link. Preserve byte-exact historical material, schema and vendor sources. Generated atlas views must be produced by their generator; review affected evidence and refresh only current source fingerprints when appropriate.

## Changes and acceptance

For every behavior change, update the task guide, status where needed, architecture boundary, roadmap position and affected atlas workflow. Lese control evolves alongside domain capabilities; a UI-only draft or navigation change should explain why its domain operations remain unchanged.

Documentation-only verification covers local file links, rendered heading/HTML anchors, atlas routes, command/file existence, language classification, retained-reference byte hashes and protected-history hashes. External links are reported separately unless actually fetched. Code changes additionally require meaningful tests for their own scope; documentation edits alone do not justify rebuilding every host.

A new English guide should state its actual limits. Distinguish source release, uncommitted changes, browser tests, native engine runs, installed Studio, standalone game output and device acceptance. Test counts belong to the run that produced them; a conditional skip is never a pass or a coverage percentage.
