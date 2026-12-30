# Studio assistant and Lese field suggestions

Use the [AI assistant](#chat-with-the-built-in-assistant) to discuss an idea, suggest a change to one saved field or [fill a template](#fill-a-template-with-lese). Use **World & objects → Edit property → Lese field suggestion** to try a small change to a saved string, number or boolean. The standard editor runs locally. You supply the goal and paste a Lese reply. A host can supply the same reply through a model adapter.

**Source 0.4.3.** The [author workflow](test-results/lese-harness/authoring.md) covers a scene title, description, display switch, long narration and confirmed undo. The [input checks](test-results/lese-harness/limits.md) cover full-length pastes, manual input, a streaming adapter and the real local Rust worker. The [prepared runtime comparison](test-results/lese-harness/portable.md) covers 17 scalar edits and compares message sizes in projects of up to 130 objects. The [Linux desktop runs](test-results/lese-harness/desktop.md) also checked a fresh process and two external changes. Viento ships no external model service, credentials, background agent or automatic saves.

**Source 0.4.4.** The optional [Node Responses adapter](#openai-responses-in-a-node-host) has been exercised with [four models on synthetic fields](test-results/lese-harness/responses.md). The standard entry still opens in local replay mode.

## Fill a template with Lese

In Studio 0.4.7, the assistant uses the same [field editor](FIELD_EDITING.md) for game characters, literary outlines, film shots and custom documents. A project supplies the document parser, labels and groups. The host supplies the model choices. A Lese program describes what to put in the selected slots. The [browser walkthrough](test-results/lese-harness/workload.md) shows the complete workflow.

For a document with headings and no scalar fields, Fields offers the empty or single-line text under [eligible headings](FIELD_EDITING.md#edit-section-text). A blank page with one title offers a body row. Use the original editor for multi-line dialogue and media. The [0.4.5 starter survey](test-results/lese-harness/template-rules.md#starter-coverage) covers 36 layouts with the native worker.

1. Create a character, outline or shot from its template, or open an existing editable document. Choose **Fields → Fill with assistant**. While in Fields, you can also choose **AI assistant → Fill template**. Cancel to return to the launcher. A discussion you left unfinished keeps its unsent text.
2. Search by field or group and check up to eight entries. **Select visible** works when the resulting selection fits. The order of the source fields assigns `f1`, `f2` and so on, even if you clicked in reverse order. Check the list before sending. Names and group titles can themselves contain private text.
3. Choose **Manual verification** to rehearse locally, or choose a [host-provided model](#choose-a-model). Describe the desired values. For a two-field character you can paste this reply in manual mode.

```lese
fn main() = studio.workload.fill(f1: "Mio", f2: "Harbor pilot")
```

4. Review the **Draft** and **Suggestion** columns. **Revise goal** withdraws the offer and reopens your message. **Use in field draft** checks the inputs and parser again before handing the batch back to Fields. No document has been saved.
5. Edit the result, use **Undo last fill**, or save with the normal document controls. Undo restores the previous draft of the changed rows, including unsaved work. It leaves other rows alone. Editing a filled row retires that batch undo. Saving, leaving Fields or accepting another batch also replaces that opportunity. Each row’s **Reset** still returns to its saved baseline.
6. After saving, reopen the document in **Source** to check the result. If an external editor saved a newer version, keep your draft, compare it with that version and resolve the conflict before requesting another fill.

A template turn shares the goal and selected slot names, labels, groups and scalar kinds. There is no transcript, quote, World read, document path or automatic fallback. Compiler correction is optional and sends only one failed program and its bounded diagnostic in addition to the original instructions and request. Closing the template dialog retires the selection. A program you copy contains its literals, so review it before sharing.

### Run a rule against local values

Select the shot number and scene, then enable **Let Lese use selected values locally** for this turn. Ask for the scene to start with the shot number. The driver receives the input signature and writes a rule. Studio passes the values to the local worker at verification time. Try the program below with a number of `S-07` and a scene of `Quay`.

```lese
fn main(f1: string, f2: string) = studio.workload.fill(f1: f1, f2: concat(left: f1, right: concat(left: " · ", right: f2)))
```

You should see `S-07` and `S-07 · Quay`. Expand **View Lese reply → Copy Lese program**, change the inputs in Fields and start a new manual turn with the same slot order and local inputs enabled. The same source computes a new result. Copying the program carries no host arguments or permission. Review the slot meanings every time.

Each result is a nonempty single line of at most 4,096 UTF-8 bytes, without leading or trailing whitespace. Numbers must be finite JSON numbers expressed as strings. A switch accepts `"true"` or `"false"`. Each local argument is at most 4,096 bytes and all arguments together are at most 16,384 bytes. Use the ordinary editor for long prose, media references and structural edits. Embedded image, audio and video references in a saved or edited value exclude that row from assistant selection. A reply cannot introduce an embedded reference. The parser can infer a new scalar type when you fill a plain text field. Structured files keep their scalar types.

### Keep a rule live while editing

**Source 0.4.5.** A rule can listen to the draft until you leave Fields. Try a label for an exhibition. It needs a code and a title, and the author may prefer a handwritten label.

1. In a disposable Markdown document, enter the following lines in **Source**. Switch to **Fields** and choose **Fill with assistant**.

```text
Code:
Title: Morning mist
Label:
Copies: 2
```

2. Select **Code**, **Title** and **Label**. Choose **Manual verification**, enable **Let Lese use selected values locally**, enter `Create the label only if empty` and prepare the card. Paste the [tested Lese program](../scripts/tests/fixtures/leselang-field-label.lese) and check the reply. With a host model you can ask it for the same conditional behavior. Inspect the actual program before enabling it.
3. Expect a message asking for the missing code. Choose **Start live preview**. Expand **View rule** to compare the program with the `f1` through `f3` badges. Type `H-03` in **Code**. The panel should offer `H-03 · Morning mist`. Type a custom **Label** to see the rule leave your text alone.
4. Clear **Label**, review the difference and choose **Use in field draft**. The editor focuses the changed row. You can undo that batch, make another edit, or choose **Stop preview**. Use **Save changes** to publish. Saving or leaving Fields ends the session. Reopening the document loads the saved values with no running rule.

Live preview uses the latest verified program once you ask it to follow a draft. It has no model connection. Further edits invalidate any pending suggestion immediately. The editor waits for text composition to finish and 350 ms of quiet before checking the latest complete draft. Only the selected values become local VM arguments. Adoption itself never triggers another run. A preview session permits 64 local checks and gives each check or handoff 15 seconds. A timed-out visit, a changed source file or an uncertain handoff requires you to inspect the draft and start a new session.

For an example with three different kinds of input, create the rows `Display: Guide #1`, `Visible: true` and `Level: 1` in that order. Verify the [guide rule](../scripts/tests/fixtures/leselang-visible-guide.lese) with local inputs. The first output already matches. Start live preview, switch visibility off, set the level to zero and turn visibility back on. Read the two different reasons to keep the name. Enter level 8 to see the proposed name `Guide #8`.

The [browser walkthrough](test-results/lese-harness/field-rule.md) also covers undo, a manual replay, an external edit and a byte-for-byte saved-file check.

### Pause, edit and resume

**Source 0.4.6.** Suppose the rule can rewrite your whole exhibition label. You want to choose the title yourself and leave the caption to the rule.

1. Choose **Pause preview**. The old suggestion disappears. Type `夕照` in **Title** and keep **Label** empty. You can continue writing without a check after each edit.
2. Under **Keep my values (optional)**, check **Code** and **Title**. Leave **Label** unchecked. If you check everything, uncheck one field to resume or choose **Stop preview** to finish on your own.
3. Choose **Resume preview**. With code `H-03` and the [tested rewrite](test-results/field-rule-handback/README.md), the only proposed change is **Label** to `H-03 · 夕照`. Check the difference before choosing **Use in field draft**. **Undo last fill** clears that caption and keeps your handwritten title.

The same program can still **read** the protected fields locally. Protection keeps the latest text you typed, including later edits. Pause again to change your selection. Resuming makes no new model request and keeps the original check limit. **Save changes** remains separate. A different file or template needs a fresh review.

Try [Harbor Light](test-results/field-rule-handback/story.md) in a Literature project. Keep an outline, write one line of dialogue and return the prose to a local rule. The walkthrough includes both project snapshots for comparison.

### Reuse a template rule

A [project-owned rule](TEMPLATE_RULES.md) gives the same controller a program and an ordered list of typed paths. **Fields → Template rules** works with the local Lese worker even when the assistant and every model driver are unavailable. The author grants the selected arguments for one document at a time. The picker explains which slot blocks a run if a name is missing, ambiguous or retyped.

To keep a verified live program, choose **View rule → Stage for template editor**. In **Project types and templates**, add it to that same type, inspect any source literals, test with template values and save explicitly. You may also [remap it to another type](TEMPLATE_RULES.md#copy-a-rule-to-another-type). The [CLI](TEMPLATE_RULES.md#inspect-and-test-from-the-cli) can inspect and run one saved declaration against the template defaults or a registered document. It never requests a model or a correction.

### Replay a template from the CLI

Run from the repository root with the [local worker ready](LESELANG_CONTROL.md#prepare-the-local-execution-tool). This example uses a disposable JSON file and needs no model.

```sh
work="$(mktemp -d)"
printf '%s\n' '{"shot":"S-07","scene":"Quay","notes":"keep"}' > "$work/shot.json"
printf '%s\n' 'fn main(f1: string, f2: string) = studio.workload.fill(f1: f1, f2: concat(left: f1, right: concat(left: " · ", right: f2)))' > "$work/label.lese"
node scripts/leselang.mjs workload --draft "$work/shot.json" --list-fields
set -- node scripts/leselang.mjs workload --draft "$work/shot.json" \
  --fields 0,1 --allow-draft --local-inputs --goal 'Prefix the scene with its shot number.'
"$@" --card > "$work/card.json"
revision="$(node -p 'require(process.argv[1]).revision' "$work/card.json")"
"$@" --expected-revision "$revision" --reply "$work/label.lese"
```

The first command lists zero-based field indexes without values. The card contains the selected descriptors. Keep the envelope’s `revision` locally. Replay returns `status: verified`, `result.phase: review` and the two computed strings. Inspect `shot.json` to confirm it still contains `Quay`. After a source or layout change, request a new card and review the indexes again. To use registered groups, supply `--root /path/to/project --draft documents/shots/opening.md`. Without a project, the file extension selects the standard parser. Omit `--local-inputs` for a program with no parameters.

For local replay in 0.4.7, add `--preserve f1` to the card and reply commands to keep the current shot number. The CLI reports the effective values in `result.values` and the protected slots in `result.preserved` for a fill. Use slot names from the ordered field list. A [named rule](TEMPLATE_RULES.md) uses its declared order, which can differ from the file. These commands only preview the result.

## Choose a model

A host can supply a [catalog](../engine/assistant-models.mjs) of providers and models. Open **Select model** and check the provider and model shown before sending. **Manual verification** is the initial choice for a catalog. It keeps the interaction local. In the standard entry there is no registered model.

The chosen driver handles every step of a turn, including a permitted correction or field observation. The picker is locked while that turn is running. Changing the choice retires the old offer and clears the quote and turn grants. It preserves an unsent goal. Earlier replies retain their original destination. A failure never sends the request to a different provider.

### Register choices in a host

Pass one catalog to the chosen entry point. Each driver implements the [same card and result contract](#embed-a-provider). This example uses two offline discussion drivers with the same model ID.

```js
const makeModel = name => ({
  id: 'compact',
  label: 'Compact',
  requestModel(card, { signal }) {
    signal.throwIfAborted()
    if (!card.messages[0].content.includes('studio.assistant.reply(')) return { finish: 'denied' }
    return { finish: 'complete', text: `fn main() = studio.assistant.reply(text: "${name}")` }
  }
})
const modelProviders = [
  { id: 'paper', label: 'Paper Lab', models: [makeModel('Mio')] },
  { id: 'lamp', label: 'Lamp Lab', models: [makeModel('Rin')] }
]
```

- **Private desktop.** In the [launcher](#attach-a-private-desktop-driver), use `attachDesktopAssistant({ modelProviders, maxRequests: 6 })`. Only IDs and labels travel in the catalog response. All models share one active request slot, a request counter and the record of dispatched IDs.
- **Web embedding.** Use `initApp({ modelProviders })` in a trusted startup module for browser-safe adapters. Keep credentials outside the renderer.
- **Embedded CLI.** Import `runLeselang` from [scripts/leselang.mjs](../scripts/leselang.mjs). Call `await runLeselang(['assistant', '--list-models'], { modelProviders })` and select a key such as `lamp/compact`. In `assistant`, `harness` or `workload`, use `--model lamp/compact` in place of `--card` or `--reply`. Preserve the grants and any required `--expected-revision`. Pass the same catalog and an optional abort signal as the second argument.

```js
const { runLeselang } = await import('./scripts/leselang.mjs')
const result = await runLeselang(
  ['assistant', '--goal', 'Suggest a name', '--allow-reply', '--model', 'lamp/compact'],
  { modelProviders }
)
console.log(result)
```

Choose either the catalog or the original `requestModel` and optional `modelLabel` at startup. IDs use up to 64 ASCII letters, digits, dots, underscores or hyphens and start with a letter or digit. Each level requires unique IDs and labels. The catalog accepts up to 24 providers, 64 models per provider and 128 models in total. Unknown choices fail before dispatch. The [offline template host](../scripts/tests/fixtures/leselang-workload-host.mjs) shows how a driver can handle typed field requests.

## Chat with the built-in assistant

Open a project, [prepare the local Lese worker](LESELANG_CONTROL.md#prepare-the-local-execution-tool) and select **AI assistant** in the editor toolbar. The title shows whether a model is connected. The ordinary editor opens in **manual mode**. No account is required to rehearse the workflow. The [browser and two-model check](test-results/lese-harness/assistant.md) shows both modes.

1. Try a starter or ask for a line of dialogue. In manual mode, click **Prepare action card** and review it. To stay local, paste the program below and click **Check reply**. With a connected host, check the destination and request count, then click **Send**.
2. Read the answer. For a follow-up such as “Translate that into English”, select **Quote exchange** on the answer. Expand **Include this exchange** to inspect exactly which question and answer will travel with your message. Remove it to ask an independent question.
3. Press **Enter** for a new line or **Ctrl/⌘ + Enter** to submit. **Stop** withdraws the active request. **Esc** closes the dialog and returns focus to its launcher. A dispatched request may still incur a charge. Late answers cannot replace your next message.

```lese
fn main() = studio.assistant.reply(text: "At dusk a single boat returns to the landing.")
```

Brainstorming receives your message and at most one exchange you select. It cannot read the open document, project tree, selection or unsaved work. You can ask a question while editing source. Save or set aside your edits before switching to a saved field. Keep private details out of any text you send or copy to another service.

**Choose field** opens **World & objects**. Pick an object and click **Open in assistant** beside an editable field. **Back to assistant** returns to the discussion. The field conversation starts separately. You can also enter from the property editor. Choose an unchanged string, number or switch. A new turn sends the goal, field type and any selected exchange. The object name, file path, revision and source stay local. To let the model request the saved value, enable the one-read checkbox for that turn. The optional compiler correction shares a failed program and diagnostic location once. These two grants start off and reset after each submission. A discussion uses at most one request plus one correction. A field may use one additional request after a read.

Compare the saved and suggested values. Click **Use in draft** to have Studio recheck the selection and hand the text back to the editor. Review the draft, choose **Preview change**, then **Apply change** if you want to save. A new message or closing the dialog retires the previous offer. Old suggestions remain historical text. After an ambiguous handoff, check the draft directly. For an uncertain save, use the editor’s [saved-value check](#try-a-suggestion).

**New chat** clears this thread after confirmation and keeps an unsent message. Studio keeps up to 16 turns in memory for the current thread. Reopening the same thread can restore the unsent question. Reloading, leaving the project or retiring a field discards the corresponding conversation. A connected host may have its own retention policy.

### Try a discussion from the CLI

The same visit runs without opening a project. These commands use a disposable reply file and no network.

```sh
work=$(mktemp -d)
set -- node scripts/leselang.mjs assistant --goal 'Describe a quiet landing.' --allow-reply
"$@" --card
printf '%s\n' 'fn main() = studio.assistant.reply(text: "A lantern glows above the water.")' > "$work/answer.lese"
"$@" --reply "$work/answer.lese"
printf '%s\n' '{"goal":"Describe a quiet landing.","text":"A lantern glows above the water."}' > "$work/quote.json"
node scripts/leselang.mjs assistant --goal 'Translate it into Japanese.' --allow-reply --quote "$work/quote.json" --card
```

Expect `status: verified` and `result.phase: answer` on the reply run. The optional `--quote` file is exactly one JSON object with string fields `goal` and `text`. The field `harness` command also accepts it. `--allow-repair` permits one compile correction. The disposable `assistant-reply` registry exposes only `studio.assistant.reply(text: string)`. The host must enable that capability and accept this turn. The operation returns plain text with a 4,096-byte limit. It cannot access saved data, create a proposal or publish a write.

## Try a suggestion

1. [Prepare the local worker](LESELANG_CONTROL.md#prepare-the-local-execution-tool). Open a registered document in an editable project. Finish or keep a copy of any open draft before switching tasks.
2. Open **World & objects**, choose the object and click **Edit property** beside a numeric field. Expand **Lese field suggestion**. The panel is available while the selected field is unchanged and no edit queue or recovery is pending.
3. Enter a goal such as “Add 25 to this number”. Choose whether to let the next request see the saved value and whether to allow one compiler correction. Both grants start off. They expire with this suggestion.
4. Click **Prepare action card**. In a host with an adapter, check the destination next to **Request suggestion** and the maximum number of requests. The goal itself is shared with the adapter. Leave private details out of it. If the host does not name the destination, verify it before proceeding.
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

### Reading the usage line

A connected host shows the number of turns started and the number that reported token counts. The line covers only the last suggestion in this panel. A terminal reply can report usage even if the program never reaches the local worker. Cancellation takes effect in the editor immediately. A provider may still process a request and charge for it. Missing counts do not mean zero cost. Starting a new suggestion clears this display.

| If the suggestion stops | Next step |
| --- | --- |
| Incomplete or invalid reply | Keep the current draft. Try a shorter task or review the host's output limit. No partial program runs. |
| Model refusal | Edit the field manually or change the goal. A model refusal is distinct from a verified Lese request for clarification. |
| Access denied or usage limited | Check the host's access, quota or rate limit. A fresh request needs an explicit action. |
| Timeout or connection failure | Check the service before trying again. The driver never retries or switches models on its own. |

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

An embedding application calls `initApp({ requestModel, modelLabel })` **once** in its own startup module. The [standard entry](../web/app.js) leaves that function unset. An embedding CLI calls `runLeselang(argv, { requestModel, signal })` from [scripts/leselang.mjs](../scripts/leselang.mjs). Use the same selection, revision and grant flags as above, omitting `--card` and `--reply`. The driver receives only a card and two controls.

```ts
type Card = Readonly<{
  output: 'lese'
  messages: readonly Readonly<{
    role: 'system' | 'user' | 'assistant'
    content: string
  }>[]
  maxOutputBytes: number
}>
type Usage = { inputTokens: number, outputTokens: number }
type Reply =
  | { finish: 'complete', text: string, usage?: Usage }
  | { finish: 'incomplete' | 'invalid' | 'refused' | 'denied' | 'limited', usage?: Usage }
type RequestModel = (card: Card, options: {
  signal: AbortSignal
  onProgress: (stage: 'connecting' | 'requesting' | 'receiving') => void
}) => Promise<Reply> | Reply
```

An offline startup module can return a discussion answer or ask for clarification on a field. Replace only the function when integrating a provider.

```js
import { initApp } from './modules/app-runtime.js'

initApp({
  modelLabel: 'Local example',
  requestModel(card, { signal, onProgress }) {
    signal.throwIfAborted()
    onProgress('receiving')
    return {
      finish: 'complete',
      text: card.messages[0].content.includes('studio.assistant.reply(')
        ? 'fn main() = studio.assistant.reply(text: "What mood should the scene have?")'
        : 'fn main() = studio.draft.ask(note: "What value should I use?")'
    }
  }
})
```

Keep endpoints, model selection, credentials, raw events, error bodies and billing inside a trusted host adapter. For external services use a host bridge that retains credentials outside the browser. Handle abort in the bridge and close the upstream stream. Do not add a silent fallback or a second provider call inside the adapter. The program, project and page settings cannot choose an adapter.

The optional `modelLabel` belongs to the embedding host and is shown before the first request. It does not appear on the card. Only `complete` can carry text. Other terminal replies stop the task with a local diagnostic. The model port accepts only the listed fields and copies validated token counts into the event for that turn. A thrown transport exception cannot supply a receipt.

### Attach a private desktop driver

A trusted Node launcher can attach a model to its own authenticated desktop editor. Prepare a project and its indexes as for the normal desktop session. Set the process's private `VIENTO_SESSION_TOKEN`, `DOC_API_HOST=127.0.0.1` and `PORT=0` before importing the server. The desktop launcher owns session setup. Keep all provider credentials in the host. Register the driver once before any request reaches the server.

```js
const { attachDesktopAssistant } = await import('./scripts/doc-site-server.mjs')
const stopAssistant = attachDesktopAssistant({
  requestModel,                    // a trusted implementation of RequestModel
  modelLabel: 'Studio test host',  // shown before sending
  maxRequests: 4                  // shared by all assistant visits
})
// On withdrawal of the host grant, call stopAssistant().
```

The [offline host](../scripts/tests/fixtures/leselang-assistant-host.mjs) and [desktop session check](../scripts/tests/leselang-assistant-desktop-smoke.mjs) exercise the complete startup. The bridge accepts a reconstructed Studio card from the authenticated editor on its own origin. It checks a per-launch binding, reserves each request identifier once and keeps one slot busy until the upstream call settles. A reload keeps the same cap. Closing the bridge aborts pending work and rejects future calls. The server also closes the bridge on shutdown.

The limit is 1–10,000 requests per attached server process. It does not track money across restarts. A paid driver must enforce its own durable cost ceiling, including incomplete and unconfirmed calls. The ordinary server startup, preview and CLI have no enabled desktop driver. There is no account or credential form in the dialog.

### OpenAI Responses in a Node host

The [optional adapter](../scripts/adapters/node-openai-responses.mjs) connects to the [Responses API](https://developers.openai.com/api/reference/python/resources/responses/methods/create). Load it in the trusted Node process. Keep the browser on a narrow, authenticated host bridge. The default editor, static preview and CLI never read provider credentials. The private editor bridge is enabled only by an explicit host registration.

```js
import { createOpenAIResponsesDriver } from './scripts/adapters/node-openai-responses.mjs'
import { runLeselang } from './scripts/leselang.mjs'

// The host supplies its own credential lookup and enforces its spending limit.
export async function review(argv, { model, readApiKey, signal }) {
  const requestModel = createOpenAIResponsesDriver({ model, readApiKey })
  return runLeselang(argv, { requestModel, signal })
}
```

Use the pinned `harness` arguments from the CLI example without any reply files. Choose a compatible model in the host. Pass a function `readApiKey({ signal })` that retrieves the credential on demand. Do not pass a secret to a command line, page, document, action card or source file. Before each turn the host must enforce its own project, authorization and spending policy. Enforce the spending limit separately from the turn limit.

The adapter posts ordered messages to the fixed HTTPS endpoint, rejects redirects and requests standard service, low reasoning effort, no streaming and `store: false`. It sends no tools or conversation identifiers. It defaults to 1,536 output tokens per request. The accepted range is 16–8,192. The independent byte limit on a field program still applies. A successful model response must identify the requested model or its dated snapshot, report valid counts and contain exactly one completed assistant text after any reasoning items. The driver discards provider error bodies, refusal text and reasoning. It does not log or save replies.

Run the [offline checks](../scripts/tests/leselang-openai-responses.test.mjs) before considering a paid call. The [field study](test-results/lese-harness/responses.md#repeat-the-checks) can exercise the embedded CLI without an author project. Its driver is always supplied explicitly.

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

The [task loop](../engine/leselang-harness.mjs) coordinates a [discussion](../engine/leselang-assistant.mjs), [field visit](../engine/leselang-property-harness.mjs) or [template program](../engine/leselang-workload.mjs). It keeps stage, round, progress, optional usage and sanitized compiler positions in memory. Program text and field values stay out of the event list. The local review carries the program and selected target so the author can inspect them.

| Host action | Data the driver may see | Maximum calls added |
| --- | --- | --- |
| Prepare | Goal, any explicitly selected question and reply, field kind for a field visit or selected slot descriptors for a template, Lese syntax, available signatures and limits | 1 |
| Observe, if granted | Saved kind and value on the next turn | 1 |
| Repair, if granted | Unsuccessful program and a compiler code with a valid UTF-8 range when available | 1 |
| Verify, take, preview, apply, recheck | No request | 0 |

A repair after an observation does not append the saved field again. A failed program can itself contain a value. Only the author's explicit repair grant permits forwarding that program. Neither the card nor the adapter options include the World, object ID, source path, revision, session token or apply function.

### Typed operations and permissions

The editor advertises `leselangAssistant` for discussion alongside `leselangPropertyDraft` and `leselangControl`. The [discussion registry](LESELANG_CONTROL.md#incremental-assistant-integration) exposes only the text reply. For template visits the host advertises `leselangWorkload` and separately `leselangWorkloadInputs` for [local arguments](LESELANG_CONTROL.md#template-field-drafts). The following operations belong to the field visit. `POST /api/leselang/run` accepts the separate `property-draft` scope with `step` equal to `inspect` or `check`. Both steps require `allowDraft: true` and a live host grant. `check` also requires `source`. `allowObservation` defaults to false. The host binds `worldId`, `baseRevision`, `objectId`, `objectRevision`, `sourceRevision` and `propertyPath` from the current saved selection. The ordinary 32-operation registry remains separate.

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
