# Lese field harness verification

Linux x86_64, 27 December 2026. Working tree after 0.4.2. [Author workflow and host contract](../../LESE_HARNESS.md) · [Checks](checks.json) · [Compressed receipts](receipts.json.gz)

**362 focused tests passed with no skips.** Two additional runs used real Chrome, the local HTTP editor, a synthetic registered project and the same local LeseLang 0.5.1 Rust executable. Responses were entered manually or supplied by an offline adapter. No provider account or paid call was used.

| Check | Result |
| --- | --- |
| Manual reply and author takeover | Refused a forged receipt. A clarification left the source untouched. Typing `137` while the browser held a response invalidated it. Undo did not revive it. |
| External editor | A separate edit from `100` to `109` blocked adoption. Refreshing and reselecting produced a fresh review. |
| Publish and reopen | One ordinary preview and one ordinary apply changed `109` to `134`. Both browser runs reopened the same registered object. Neither sent a Lese apply request. |
| Lost response | In the second run the browser dropped HTTP 200 after the file changed. Preview, Apply and Stage stayed disabled until a read-only check confirmed `134`. |
| Driver calls | Each run used six offline requests across separate goals. Two cancelled requests resolved late and were ignored. A stream ending without its final event caused no VM check or retry. |
| Pinned worker | A new goal observed `134` once. One invalid program produced a compiler code and range. The correction omitted the saved value. A checked `159` entered the field draft only. |
| Explicit worker path | With worker revision unknown, compilation failure ended the goal. Only a new author request proposed `159`. |
| Source fidelity | In each run `documents/characters/traveler.md` was the only changed author file. The original BOM, CRLFs, trailing spaces and all other text survived. The regenerated cache entries were checked as JSON. |
| Narrow layout | In a 390 CSS pixel viewport the dialog, field and suggestion panel fit in English, Japanese and Simplified Chinese. |
| Documented CLI example | The local review showed `100` → `125` and the ten original fixture files remained byte-identical. |

[English field panel](field-en.png) · [Driver review](driver-review.png) · [Unconfirmed save](unconfirmed.png)

## Reproduce

Use the [local worker setup](../../LESELANG_CONTROL.md#prepare-the-local-execution-tool) and a Chrome installation. The first run needs the standard Linux cache location. The second deliberately selects the same binary by explicit path. Both use disposable projects. Each run creates a new evidence directory beneath `/tmp`.

```sh
worker="${XDG_CACHE_HOME:-$HOME/.cache}/io.viento.studio/toolchains/leselang/8452f423459db66140f47a055ff5073d23055693/leselang-agent-worker"
export VIENTO_LESELANG_TEST_WORKER="$worker"
unset VIENTO_LESELANG_WORKER VIENTO_HARNESS_LOST_REPLY
VIENTO_HARNESS_DRIVER=pinned node scripts/tests/leselang-harness-smoke.mjs
VIENTO_LESELANG_WORKER="$worker" VIENTO_HARNESS_DRIVER=unversioned \
  VIENTO_HARNESS_LOST_REPLY=1 node scripts/tests/leselang-harness-smoke.mjs
```

To repeat the focused suite, run this from the repository root with the same test worker. For the review-only CLI use the [example](../../LESE_HARNESS.md#reproduce-a-review-from-the-cli).

```sh
node --test --test-concurrency=1 $(node -e '
  const {files} = require("./docs/test-results/lese-harness/checks.json")
  console.log(files.map(name => "scripts/tests/" + name + ".test.mjs").join(" "))
')
```

The small JSON summary records test counts, cases by file, screenshot hashes, worker identity and the tested variants. The compressed JSON preserves the 362 ordered titles, both browser traces, the CLI response and hashes of 199 selected source and fixture files. The driver test substitutes the startup module on one browser reload to provide `initApp({ requestModel })`. The rest of Studio and the VM use the ordinary host.

## Failures found and rechecked

- The initial file comparison counted regenerated indexes as author edits. The final smoke identifies the four expected cache paths explicitly and compares the remaining files.
- The initial numeric test expected direct edits to strip spaces. The text planner preserves those bytes. The draft adapter now previews the exact normalized number it offers for adoption. The tests check both formats.
- The first injected driver run expected compiler repair when an executable path had been set. That path has no revision proof. Separate assertions now require one correction with normal pinned discovery and zero with explicit selection.

These checks cover a single saved property, consent, cancellation and delayed responses in a local browser. They do not establish behavior with a live supplier, remote billing, the installed desktop editor, Android or an autonomous authoring session.
