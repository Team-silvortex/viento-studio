# Review, save and undo one field

[Author guide](../../LESE_HARNESS.md#edit-a-title-a-description-or-a-switch) · [Results](authoring.json) · [Browser requests, source hashes and test output](authoring.json.gz)

On 28 December 2026, the working tree after 0.4.2 passed a local Chrome run and 103 focused checks. The [browser workflow](../../../scripts/tests/world-property-author-smoke.mjs) entered through **World & objects → Edit property → Lese field suggestion**. It used the standard manual panel and the pinned LeseLang 0.5.1 Rust worker, protocol 4. All work was confined to disposable projects. The editor used local HTTP. There was no live model, external provider, desktop rebuild or installation.

## What the author can verify

| Action | Observed result |
| --- | --- |
| Correct a reply | The compiler selected just `12` after a Chinese and emoji prefix. The full program stayed editable. Preparing a fresh card cleared prior read access and required another explicit check. Closing the panel also cleared unused permissions. [See the correction](author-correction.png). |
| Rename a scene | The diff marked only the change from 午后 to 暮色. Taking the suggestion, setting it aside and restoring it generated no World requests. Holding Enter on Preview made one preview. A separate press applied the edit. |
| Undo the rename | Opening the inverse and cancelling left the new title intact. Opening it again and confirming restored all 13 files byte for byte, including the JSON source's BOM and CRLFs. [See the reverse diff](author-undo.png). |
| Write a description | An empty string was visible. The author edited the suggestion before applying it. After HTTP 200 the test dropped the response. Further typing survived a read-only check and the next preview used the saved text as its baseline. There was no replay or inferred undo. |
| Change a switch | The card explained the two valid strings. A mistaken localized value stayed editable. After correction the boolean selector and preview fit at 390 CSS pixels in English, Japanese and Simplified Chinese. [See the narrow layout](author-switch-en.png). |
| Detect an outside edit | The fixture appended a single CRLF after the confirmed switch edit. Every parsed value remained the same. The host rejected the reverse preview and preserved the extra line. |
| Inspect a long narration | The inspector expanded and collapsed the complete value. Both suggestion and source comparisons revealed the changed words and emoji at the end. Pasting 262,147 UTF-16 units preserved the last characters and blocked preview, apply and staging. Reset and cancel left the file alone. |

**Eight World previews and four explicit applies** covered the rename, its undo, the edited description and the switch. The preview count includes a cancelled inverse and a rejected stale inverse. The browser made ten draft inspections and six draft checks. There were zero requests to `/api/leselang/apply`. Reloading the page and independently reading World confirmed the original title, revised description and disabled switch. Only `documents/places/market.json` differed from the initial 13 author files. The receipt separates the last Studio save from the fixture's later blank line.

## Failures and limits

A successful save originally replaced the catalog object and lost the undo offer. A later draft could also lose preview access during a recheck. The editor now recognizes the exact catalog refresh it requested. A same-ID replacement or loss of permission expires the old review. A separate keyboard test reproduced a real apply from holding Enter through preview. The final run required a new key press.

The [13 author tests](../../../scripts/tests/world-property-author.test.mjs) also cover an edit between reverse preview and confirmation, a lost undo receipt and a JSON escape that ordinary scalar serialization could not restore exactly. An inexact inverse stops before publication. Undo covers one acknowledged single-field save in the open World. It provides no persistent history or batch rollback.

Three earlier browser attempts stopped for harness reasons. One read the input before adoption finished, one clicked the new expansion control and one sent an incomplete Enter event. The final test waits for an actionable preview, selects the full accessible name and sends the key text. The trace includes those failures and the two editor failures. The first test runner invocation only reported a child-process failure. Direct per-file TAP provided the individual failures and final counts.

The 103 cases across seven files are counted once each, with zero skipped. The final checkout supplied the browser run and 77 cases for field authoring, World and projection controls. The other 26 cases covered editor lifecycle, native field visits, translation coverage and browser imports in the isolated copy before final keyboard and UI adjustments. The recorded evidence applies to this source slice. It does not certify a current desktop binary, a release or the whole project.

## Reproduce

Use the [normal local worker cache](../../LESELANG_CONTROL.md#prepare-the-local-execution-tool), Node and Chrome on Linux. From the repository root, run the following with a prepared worker. The browser test prints a new evidence directory under `/tmp` and removes its disposable project and profile.

```sh
worker="${XDG_CACHE_HOME:-$HOME/.cache}/io.viento.studio/toolchains/leselang/8452f423459db66140f47a055ff5073d23055693/leselang-agent-worker"
export VIENTO_LESELANG_TEST_WORKER="$worker"
unset VIENTO_LESELANG_WORKER VIENTO_FIELD_REVIEW_OUTPUT
node scripts/tests/world-property-author-smoke.mjs /usr/bin/google-chrome
node --test-reporter=tap scripts/tests/world-property-author.test.mjs
```

For the surrounding checks, the [results file](authoring.json) lists each test file, its hash, where it ran and the hash of its TAP output. The compressed trace also pins the browser's 167 input files and records the request sequence. The three linked screenshots are original browser captures.
