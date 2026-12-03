# Existing behavior editor: script creation and explicit return

This working-tree acceptance covers a focused authoring improvement in source **0.3.2**. It does not publish a version, update the installed application, or change an author format, runtime protocol or engine adapter.

## Author workflow

Open an existing valid behavior JSON document in source mode, make raw-source or local behavior-form edits, then select **Create a script and return**. The editor retains the exact source draft, its original saved baseline/version and caret/scroll, while the behavior editor retains all local binding rows and the selected binding. This is a single in-memory continuation; it is not a new persistent draft or game-save format.

Cancel the script chooser, or create and ordinarily save a TXT script. Then explicitly select **Return to scene behavior settings**. The saved scene/script directory and original behavior baseline are checked again. The restored form has no inherited approval: use **Check behavior changes**, review the complete before/after source, **Apply to source draft**, then ordinary **Save**.

Saving a new script registers only that script. The continuation does not relate it to the existing manifest, change a binding's implementation, select a script automatically, or execute author code. Explicit linking remains a separate author action. An unsaved or failed script Save blocks return. A changed original baseline rejects restoration and retains the continuation; restoring those exact baseline bytes permits an explicit retry. Discarding the retained form and raw draft requires a separate confirmation and leaves any current ordinary script draft in its editor.

## Verification

- [Final focused tests](focused-tests.tap): **126 passed, zero failed or skipped** across the actual editor capsule, production correlation host, existing/new coordinators, behavior form and Studio composition root. Runtime cases preserve BOM/CRLF, numeric spelling, Unicode, version, caret/scroll and source ownership. Multi-binding tests retain edits, reject foreign tickets, invalidate prior approval and require a new complete review.
- [Real Chrome report](browser/browser.json): **8 screenshots**, English/Japanese/Chinese entry and review at390px with no horizontal overflow. Cancel/explicit-return, failed transport Save/retry, ordinary Save, return/review/Apply/Save/reopen and concurrent ordinary API baseline-conflict/retry all pass. Exactly one existing behavior source changes and exactly one script plus its registration are added in the disposable copy. Thirteen other binding source ranges and retained trailing raw-source bytes remain exact; the official104-file reference project remains unchanged.
- [Original first-create regression](first-create-regression/browser.json): **3 cases,17 screenshots**, including independent Godot and Bevy authoring, cancellation and changed-source refusal/retry. The success case completes one real Godot plan/build/headless run and observes the event from the explicitly selected second scene instance. This is a regression of the existing path, not a claim that the new continuation runs a complete game.
- [Verification summary](verification.json) records the initially incomplete new runtime fixture and the final successful focused rerun. Earlier failed browser/fixture attempts are retained under [earlier-attempts](earlier-attempts/). The broader application suite belongs to the parent task and is not silently inferred from these126 tests.
- [Source inputs](source-inputs.json) pin the exact accepted production/test files. Existing historical evidence is not rewritten. The English and Japanese entry/review screenshots were visually inspected in addition to automated viewport checks.

## Lese and boundaries

The **16 existing typed Lese domain operations are unchanged**. This continuation owns transient editor navigation and local draft retention; it introduces no persisted domain capability, Lese/DOM operation or engine runtime input. The same ordinary Save and behavior draft publisher remain authoritative. The new GUI continuation is not presented as a fully automated Lese workflow.

This case uses the HTTP editor on Linux Chrome and disposable project copies. It does not cover an installed Tauri application, Android, a crash-resilient multi-document draft store, a whole game authored from blank, native gameplay input, persistent game saves, or a standalone exported game. Force termination can discard an in-memory continuation; the normal unsaved-close guard remains active.
