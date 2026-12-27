# Lese field suggestions

Use **World & objects → Edit property → Lese field suggestion** to try a small change to a saved string, number or boolean. The standard editor runs locally. You supply the goal and paste a Lese reply. A host can supply the same reply through a model adapter.

**Source 0.4.3.** The [author workflow](test-results/lese-harness/authoring.md) covers a scene title, description, display switch, long narration and confirmed undo. The [input checks](test-results/lese-harness/limits.md) cover full-length pastes, manual input, a streaming adapter and the real local Rust worker. The [prepared runtime comparison](test-results/lese-harness/portable.md) covers 17 scalar edits and compares message sizes in projects of up to 130 objects. The [Linux desktop runs](test-results/lese-harness/desktop.md) also checked a fresh process and two external changes. Viento ships no external model service, credentials, background agent or automatic saves.

## Try a suggestion

1. [Prepare the local worker](LESELANG_CONTROL.md#prepare-the-local-execution-tool). Open a registered document in an editable project. Finish or keep a copy of any open draft before switching tasks.
2. Open **World & objects**, choose the object and click **Edit property** beside a numeric field. Expand **Lese field suggestion**. The panel is available while the selected field is unchanged and no edit queue or recovery is pending.
3. Enter a goal such as “Add 25 to this number”. Choose whether to let the next request see the saved value and whether to allow one compiler correction. Both grants start off. They expire with this suggestion.
4. Click **Prepare action card**. In a host with an adapter, the button says **Request suggestion** and shows an upper bound on requests. The goal itself is shared with that adapter. Leave private details out of it.
5. For local replay with the read grant, paste the following program into **Lese reply** and click **Check reply**.

```lese
fn main() = studio.draft.observe()
```

If the next card shows `100`, try this second reply. You can also start with a replacement and leave both grants off.

```lese
fn main() = studio.draft.replace(value: "125")
```

6. Compare the two values. **Use in draft** checks the saved selection again and fills the input. You can now edit the draft yourself. **Preview change** shows the actual source edit. **Apply change** publishes it through the normal World command.
7. Reopen the object to inspect the saved value. If the save response was lost, use **Check saved value**. Viento reads the saved source without sending another write. A matching version confirms the field and preserves any later typing. If the original version remains, inspect your draft and preview again. If a third version appears, keep a copy of your work and refresh.

A verified program proves that one local visit completed. It says nothing about whether a suggested value meets the author's goal. Numeric suggestions remove surrounding whitespace before preview. Ordinary direct edits retain the source formatting rules of their document.

**If the button stays disabled**, enter a nonblank goal or reply and check the message below the input. A goal can use 2,048 UTF-8 bytes and a reply 8,192. A Chinese character such as `旅` uses three bytes. [An oversized paste stays intact](test-results/lese-harness/desktop-byte-limit.png) so you can shorten it yourself.

### Review changes with the keyboard

The editor labels the saved value, the proposed value and your draft separately. In a comparison, use **Tab** or **Shift+Tab** to focus either side and the arrow keys to read a long passage. Both panes highlight the change. Narrow windows stack the panes. Empty strings have a label. For whitespace-only text, a separate note counts spaces, tabs, line breaks and other whitespace without changing the input.

An identical suggestion puts focus on **Cancel suggestion**. After adoption, **Unsaved** means the text is still in your draft. Editing it again invalidates any previous preview. If another edit is already staged, choose **Stage this change** and review the batch. Cancelling an edit returns focus to the field you opened. See the [keyboard and narrow-window check](test-results/release-0.4.3/README.md#field-review).

### Edit a title, a description or a switch

Choose the corresponding field before preparing a card. For a text title you can try `fn main() = studio.draft.replace(value: "Evening market")`. For a display switch use `fn main() = studio.draft.replace(value: "false")`. The reply uses quoted text even for booleans. The editor presents a choice of two values. You can also edit the field directly.

| While reviewing | What you can do |
| --- | --- |
| Incorrect reply | For a local compiler or value error, correct the retained reply. A located compiler error selects the offending text. Choose **Prepare a new action card** and then **Check reply**. The old grants have expired. |
| Suggested value | Compare the highlighted text with the saved value. An empty string is labelled. Long comparisons scroll to the changed span. **Use in draft** puts the value in the editor for you to revise. |
| Unsaved draft | **Revert to saved value** sets the draft aside. **Restore draft** brings it back until you type another edit or leave the field. Either action invalidates the preview. Neither touches the source. |
| Exact source | **Preview change** shows the file, quoting and escaping. Press **Apply change** only after reviewing both sides. When using the keyboard, release Enter and press it again to confirm. |
| Saved field | Choose **Preview undo** for the last confirmed single-field change on that object. Inspect the reverse diff, then choose **Cancel undo** or **Confirm undo**. |

A direct edit accepts up to 262,144 UTF-16 units under the World command contract. An oversized paste stays editable with an excess count. This is separate from the smaller byte limits on Lese messages.

### Taking over

Edit the field yourself, cancel the request or close the suggestion panel. The old result loses its right to fill the draft. A late provider completion cannot restore that right, even after you undo the edit. Revisiting a goal requires a new selection check and new permissions. A page exit cancels local participation. A remote adapter may still be finishing its own work.

## Reproduce a review from the CLI

Run the following in a POSIX shell at the repository root with the worker available. This creates a disposable project from the [ten-file fixture](../scripts/tests/fixtures/predecessor/v3.json). The saved field starts at `100`. The reply files and review output live outside the project.

```sh
work=$(mktemp -d)
node --input-type=module - "$work" <<'JS'
import fs from 'node:fs/promises'
import path from 'node:path'

const root = process.argv[2]
const seed = JSON.parse(await fs.readFile('scripts/tests/fixtures/predecessor/v3.json', 'utf8'))
for (const [name, data] of Object.entries(seed.files)) {
  const file = path.join(root, 'project', name)
  await fs.mkdir(path.dirname(file), { recursive: true })
  await fs.writeFile(file, data)
}
JS

set -- node scripts/leselang.mjs harness --root "$work/project" \
  --object aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa \
  --property /properties/field-1 --goal 'Add 25 to this number' \
  --allow-draft --allow-observation

"$@" --card > "$work/selection.json"
revision=$(node -p 'require(process.argv[1]).target.baseRevision' "$work/selection.json")
printf '%s\n' 'fn main() = studio.draft.observe()' > "$work/read.lese"
printf '%s\n' 'fn main() = studio.draft.replace(value: "125")' > "$work/change.lese"
"$@" --expected-revision "$revision" --reply "$work/read.lese" --reply "$work/change.lese"
```

Expect `status` equal to `verified`, `result.phase` equal to `review` and `result.value` equal to `"125"`. The original ten files remain unchanged. The [CLI checks](../scripts/tests/leselang-harness-cli.test.mjs) also exercise stale revisions, surplus replies and denied flags.

`--card` returns a **local envelope** with `target` and `card`. Only `card` belongs at the adapter boundary. `--expected-revision` pins a reply run to `target.baseRevision`. Pass `--allow-repair` only if a failed program and its compiler position may be included in a later request. A run accepts either a card request, ordered UTF-8 reply files or a host-injected function. There is no `--apply`, provider selector or credential flag here.

## Embed a provider

The design follows Kyuubiki's [action cards](https://github.com/Team-silvortex/kyuubiki/blob/0bbdf81340dc66e8af4c822937cf41b01cc7ae27/apps/hub-gui/ui/hub-harness-cards.js), [model protocol](https://github.com/Team-silvortex/kyuubiki/blob/0bbdf81340dc66e8af4c822937cf41b01cc7ae27/apps/hub-gui/ui/hub-model-protocol.js) and [local visit](https://github.com/Team-silvortex/kyuubiki/blob/0bbdf81340dc66e8af4c822937cf41b01cc7ae27/apps/desktop-shared/src/lese-visit.ts) at `0bbdf813`. Viento gives the author control over one selected property. The host keeps object identity, permissions, source access, execution and publication.

Start with the [offline adapter examples](test-results/lese-harness/adapter.md). They contain four conversations, seven cards and matching complete and streaming replies that can be replayed against the local worker. The [desktop comparison](test-results/lese-harness/embedding.md) shows how to switch transport formats at startup and check that a fresh ordinary editor can reopen the saved work.

An embedding application calls `initApp({ requestModel })` **once** in its own startup module. The [standard entry](../web/app.js) leaves that function unset. An embedding CLI calls `runLeselang(argv, { requestModel, signal })` from [scripts/leselang.mjs](../scripts/leselang.mjs). Use the same selection, revision and grant flags as above, omitting `--card` and `--reply`. The driver receives only a card and two controls.

```ts
type Card = Readonly<{
  output: 'lese'
  messages: readonly Readonly<{
    role: 'system' | 'user' | 'assistant'
    content: string
  }>[]
  maxOutputBytes: number
}>
type Reply = {
  finish: 'complete'
  text: string
  usage?: { inputTokens: number, outputTokens: number }
}
type RequestModel = (card: Card, options: {
  signal: AbortSignal
  onProgress: (stage: 'connecting' | 'requesting' | 'receiving') => void
}) => Promise<Reply> | Reply
```

An offline startup module can use a one-line reply to exercise a clarification. Replace only the function when integrating a provider.

```js
import { initApp } from './modules/app-runtime.js'

initApp({
  requestModel(card, { signal, onProgress }) {
    signal.throwIfAborted()
    onProgress('receiving')
    return {
      finish: 'complete',
      text: 'fn main() = studio.draft.ask(note: "What value should I use?")'
    }
  }
})
```

Keep endpoints, model selection, credentials, raw events, error bodies and billing inside a trusted host adapter. For external services use a host bridge that retains credentials outside the browser. Handle abort in the bridge and close the upstream stream. Do not add a silent fallback or a second provider call inside the adapter. The program, project and page settings cannot choose an adapter.

### Streaming

Translate the provider protocol to one or more `{ delta: string }` events followed by one `{ finish: 'complete', usage? }` and a clean end of stream. Pass the decoded iterable to [collectLeseReply](../engine/leselang-model-port.mjs) with `{ maxOutputBytes: card.maxOutputBytes, signal }`. The [offline adapter](../scripts/tests/fixtures/leselang-driver.js) exercises this path. Missing, duplicate, truncated or contradictory completions cannot enter the VM. Progress is limited to three stage names. Token counts are optional nonnegative integers.

The portable adapter accepts up to eight messages, 65,536 UTF-8 bytes of message content and an output bound up to 32,768 bytes. The field visit enforces smaller budgets. A goal has 2,048 bytes, a program 8,192 bytes, a value 4,096 bytes and a note 1,024 bytes. Each model request has a two-minute deadline in the editor. Manual replay allows ten minutes per reply.

### Connecting a new driver

Keep the choice of provider in the embedding application. The [model port](../engine/leselang-model-port.mjs) only deals with one card and one reply. Start with a test transport. Let the same adapter handle the recorded examples and then replace only its transport configuration when the host is ready.

| Check before connecting | What must happen |
| --- | --- |
| Inspect the outgoing request | Preserve message order, including consecutive user messages. Send only the card content required for this turn. Keep the local selection envelope, event log and earlier conversations in Studio. |
| Return a tool call, refusal, partial answer or token-limit stop | Stop without passing any text to the VM. Only an unambiguous complete text response qualifies. A model may express a clarification through the typed `ask` operation. |
| End a stream after a partial character, duplicate the final event or fail after it | Discard the reply. Wait for both provider completion and clean transport termination. Never truncate to fit. |
| Cancel while waiting | Propagate `signal` upstream and close the stream. The editor revokes handoff immediately. Remote work or billing may still be in progress. |
| Disable automatic SDK retries and fail a request | Make one transport attempt. Only the host can authorize another turn. Never translate a connection failure into a compiler correction. |
| Switch the provider | Repeat the [adapter checks](test-results/lese-harness/adapter.md) with the new driver. Keep the task, local visit and save path unchanged. |

Before enabling a remote host, show the author which service receives the goal, what may be shared and how many calls the current grants permit. Test the provider's real stop reasons, abort behavior, usage reporting and error handling separately. The bundled offline checks establish none of those external guarantees.

## Host contract

The [task loop](../engine/leselang-harness.mjs) coordinates a [field visit](../engine/leselang-property-harness.mjs). It keeps stage, round, progress, optional usage and sanitized compiler positions in memory. Program text and field values stay out of the event list. The local review carries the program and selected target so the author can inspect them.

| Host action | Data the driver may see | Maximum calls added |
| --- | --- | --- |
| Prepare | Goal, field kind, Lese syntax, available signatures and limits | 1 |
| Observe, if granted | Saved kind and value on the next turn | 1 |
| Repair, if granted | Unsuccessful program and a compiler code with a valid UTF-8 range when available | 1 |
| Verify, take, preview, apply, recheck | No request | 0 |

A repair after an observation does not append the saved field again. A failed program can itself contain a value. Only the author's explicit repair grant permits forwarding that program. Neither the card nor the adapter options include the World, object ID, source path, revision, session token or apply function.

### Typed operations and permissions

The local editor advertises `leselangPropertyDraft` alongside `leselangControl`. `POST /api/leselang/run` accepts the separate `property-draft` scope with `step` equal to `inspect` or `check`. Both steps require `allowDraft: true` and a live host grant. `check` also requires `source`. `allowObservation` defaults to false. The host binds `worldId`, `baseRevision`, `objectId`, `objectRevision`, `sourceRevision` and `propertyPath` from the current saved selection. The ordinary 32-operation registry remains separate.

| Operation | Grant | Local result |
| --- | --- | --- |
| `studio.draft.replace(value: string)` | `studio.draft.prepare` | Reviewed scalar with predicted source and World revisions |
| `studio.draft.ask(note: string)` | `studio.draft.prepare` | Question for the author |
| `studio.draft.unsupported(note: string)` | `studio.draft.prepare` | Reason to stop |
| `studio.draft.observe()` | `studio.draft.observe` | One selected value for a later card |

The [disposable VM](../scripts/lib/leselang-draft-vm.mjs) seals one intent and returns a random receipt. The program must return that exact string. The host verifies the result, profile, effect count and change of VM state. It reads the selected field again and checks replacement text with the ordinary zero-write planner. A draft receipt has no entry in the proposal ledger. It cannot authorize `/api/leselang/apply`.

The host permits one correction only for an isolated compiler failure explicitly marked `dispatched: false`. A worker selected by executable path alone has unknown diagnostic support. A timeout, an incomplete response, an unverified receipt, rejection by the document planner or an unknown publication outcome ends the attempt.

### Publication and recovery

[Preview verification](../engine/world-property-review.mjs) checks the action, author, target, source range, values and expected revisions. [The editor session](../engine/world-property-session.mjs) consumes the review before dispatch. A successful response must agree with the preview and a separate fresh read of that field. A failed acknowledgement leaves a pending review in memory. Rechecking can preserve later typing on a confirmed new revision. It never publishes.

Undo is a new reviewed `property.set` operation. It requires an acknowledged change, a matching readback and the same live World session. The editor retains at most one such opportunity. Refreshing World, closing it, changing projects, losing access or applying another field change retires it. A later read alone cannot establish authorship. Batch changes and recovered writes do not get this button.

If a later edit changes even a line ending, refresh and inspect the source. If the inverse would alter the original quoting or escape spelling, exact undo stops. The host checks the original source bytes through the source revision and checks the exact replaced text as well as the object and World revisions.

Ordinary [Lese property proposals](../scripts/lib/leselang-service.mjs) use the same checks. Once dispatched, their IDs stay consumed even if the response is lost. On `leselang_apply_unknown`, inspect the saved World before taking another action. Pending reviews and agent sessions do not survive restart.

For a different author task, implement a separate visit, its grants, a local validator and a human handoff. Reuse the driver and the bounded task loop. Require fresh evidence for each new write path.
