# 0.3.3 source-release verification

2026-12-03. This record covers the versioned source release prepared from baseline commit `8e757c765850d47626d0302f79a4d5f4e66ee227`; it does not certify a new installation or repeat earlier browser/native authoring sessions.

## Release scope

The [release notes](../../RELEASE_0.3.3.md) describe the existing dirty-behavior script round trip, combined Crystal Courtyard reference flow, Lese execution/catalog separation and English-primary documentation. The four development reports remain byte-for-byte preserved at their original execution dates and source versions:

- [Lese adaptation](../leselang-execution-adaptation/README.md)
- [Reference-game composition](../topdown-game-flow/README.md)
- [Existing behavior script return](../scene-existing-script-return/README.md)
- [English documentation](../english-docs-mainline/README.md)

## Checks

The [machine-readable verification](verification.json) records independent checks:

| Check | Result | Evidence |
| --- | --- | --- |
| Application release check, Node24 with native Lese worker | 10,049 tests: 9,349 passed, 700 conditional skips, zero failures; 2,423 source inputs unchanged | [Result](application-result.json), [full log](application-check.log.gz), [input hashes](application-inputs.json.gz) |
| Rust core CI command | 420 passed, zero failures/ignored; seven tracked lockfiles unchanged | [Result](core-tests-result.json), [log](core-tests.log) |
| Version carriers and actual source archive contents | Eight passed, zero skips/failures | [Version-only audit](version-only-audit.json), [result](version-source-archive-summary.json), [TAP](version-source-archive.tap) |
| Current documentation destinations and anchors | Seventy-eight documents; all local references valid | [Link audit](doc-links.json) |
| Atlas release scope and retained content | Exactly one delivery-cell promotion; 3,431 other cells/reasons, 4,027 preceding evidence objects and 16,158 protected file hashes unchanged | [Independent audit](release-scope-audit.json), [atlas check](atlas-check.json) |

The complete application command also verified release versions, syntax for 1,814 JavaScript files, and API contracts. All 915 application test files were included. These check counts describe this run, not a feature-completion percentage. Conditional skips are not device/tool acceptance, and independent scopes are not added into a coverage percentage.

The nine version carriers use 0.3.3, Android version code 1003003 and macOS build version 1.3.3; dependencies and application identity are unchanged. A packaging regression checks that both root README languages are included byte-for-byte. Only one existing atlas delivery score is promoted; all preceding evidence objects remain intact.

A preliminary link audit found this report's own `doc-links.json` absent while assembling the record. The report was materialized before rerunning the audit; the [preliminary result](preparation/doc-links-before-report-copy.json) is retained separately from final verification.

## Limits

This release commits and pushes source. It does not build or install Studio, create a tag or GitHub Release, or claim Android, Bevy game parity, hardware GPU, full from-blank game creation, persistent progress, thirty-minute play or standalone-game acceptance. The last locally accepted Linux installation remains 0.2.0.
