# Switching model drivers in the Linux editor

[Host interface](../../LESE_HARNESS.md#embed-a-provider) · [Offline requests](adapter-vectors.json) · [Recorded checks](embedding.json)

Two isolated Linux desktop hosts reviewed the same proposed edit through different local transports. Both opened the same [synthetic project](../../../scripts/tests/fixtures/predecessor/v3.json) in **World & objects → Edit property → Lese field suggestion**. The author chose **Use in draft**, **Preview change** and **Apply change**. Opening each copy in a fresh process of the ordinary editor showed the saved value `125` and the manual reply field. All ten author files matched across the copies.

![A reviewed Lese program suggests 125 for the selected field. The previous value remains 100 until the author adopts the suggestion.](embedded-review.png)

## Where a driver belongs

Use [`initApp({ requestModel })`](../../../web/modules/app-runtime.js) in the embedding application's startup module. The [default entry](../../../web/app.js) takes no adapter. Keep the chosen transport and its configuration in the host. A project, Lese program or card has no way to select another driver through this interface.

The [task loop](../../../engine/leselang-harness.mjs) requests one program per turn. The same [field visit](../../../engine/leselang-property-harness.mjs) prepares the next card, checks the program with the local worker and rechecks the selection before handing the author plain text. A driver does not plan the next turn. It can finish the current reply, forward progress or stop. A failed or partial response ends the request.

| What changed in each test host | Complete reply | Stream |
| --- | --- | --- |
| Outgoing representation | Ordered pairs of role and text plus a byte limit | Ordered actor and line objects plus a byte limit |
| Incoming representation | One text part and an explicit end reason | UTF-8 lines containing text fragments and one final event |
| Deliberate failure | A plausible program with a length stop | A truncated UTF-8 character after the final event |
| Expected behavior | Reject the response | Reject the entire stream |

These are synthetic formats. For a real provider, map its documented finish reasons conservatively, bound its transport buffers and close the upstream request on abort. Keep credentials out of the web view. The byte limit measures Lese source. If a provider requires a token budget, handle that separately.

## Reproduce the adapter boundary

Run this smaller example from the checkout root with Node. It uses [the same seven cards](adapter.md), compares both reply formats and exercises two failures and cancellation. It takes decoded stream events. The desktop test also split the encoded messages into individual bytes and used a strict UTF-8 decoder.

```sh
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { captureLeseCard, captureLeseReply, collectLeseReply } from './engine/leselang-model-port.mjs'

const data = JSON.parse(readFileSync('docs/test-results/lese-harness/adapter-vectors.json', 'utf8'))
const turns = data.vectors.flatMap(v => v.requests)
const signal = new AbortController().signal

// Each test transport below has a different request and a different reply.
function complete(send) {
  return async (card, { signal }) => {
    signal.throwIfAborted()
    const turns = card.messages.map(m => [m.role, m.content])
    const r = await send({ turns, maxBytes: card.maxOutputBytes }, signal)
    signal.throwIfAborted()
    if (Object.keys(r).length !== 2 || !Object.hasOwn(r, 'stopped') || r.stopped !== 'end' ||
        !Object.hasOwn(r, 'body') || !Array.isArray(r.body) || r.body.length !== 1) {
      throw Error('Incomplete reply')
    }
    return captureLeseReply({ text: r.body[0], finish: 'complete' }, card.maxOutputBytes)
  }
}
function streamed(open) {
  return async (card, { signal }) => {
    signal.throwIfAborted()
    const messages = card.messages.map(m => ({ actor: m.role, line: m.content }))
    const events = await open({ messages, ceiling: card.maxOutputBytes }, signal)
    async function* translate() {
      for await (const event of events) {
        signal.throwIfAborted()
        if (Object.keys(event).length !== 1) throw Error('Mixed event')
        if (Object.hasOwn(event, 'part')) yield { delta: event.part }
        else if (Object.hasOwn(event, 'stop') && event.stop === 'done') yield { finish: 'complete' }
        else throw Error('Unrecognized event')
      }
    }
    return collectLeseReply(translate(), { maxOutputBytes: card.maxOutputBytes, signal })
  }
}

for (const t of turns) {
  const card = captureLeseCard(t.card)
  const full = complete((payload, stop) => {
    assert.equal(stop, signal)
    assert.deepEqual(payload.turns, t.card.messages.map(m => [m.role, m.content]))
    assert.equal(payload.maxBytes, t.card.maxOutputBytes)
    return { body: [t.reply.text], stopped: 'end' }
  })
  const stream = streamed((payload, stop) => {
    assert.equal(stop, signal)
    assert.deepEqual(payload.messages, t.card.messages.map(m => ({ actor: m.role, line: m.content })))
    assert.equal(payload.ceiling, t.card.maxOutputBytes)
    return t.chunks.map(e => 'delta' in e ? { part: e.delta } : { stop: 'done' })
  })
  assert.deepEqual(await full(card, { signal }), t.reply)
  assert.deepEqual(await stream(card, { signal }), t.reply)
}
assert.equal(turns.length, 7)
const first = captureLeseCard(turns[0].card)
const text = turns[0].reply.text
const cut = complete(() => ({ body: [text], stopped: 'length' }))
const lateError = streamed(async function* () {
  yield { part: text }
  yield { stop: 'done' }
  throw Error('Tail error')
})
await assert.rejects(cut(first, { signal }), /Incomplete reply/)
await assert.rejects(lateError(first, { signal }), /Tail error/)
let called = false
await assert.rejects(complete(() => { called = true })(first, { signal: AbortSignal.abort() }),
  { name: 'AbortError' })
assert.equal(called, false)
console.log('7 cards, 14 matching replies, 2 failed replies rejected, 1 cancelled before sending')
JS
```

To try a new SDK offline, supply its recorded response shape through a fake transport, then give the resulting driver to the [worker replay](adapter.md#run-the-four-recorded-conversations). In the callback, compare the outgoing card with the expected turn and return the driver's reply. Keep the expected answer on the test side. Exercise the controls below before enabling a host that sends real author data.

## What the desktop runs checked

On 28 December 2026 each custom host used one private startup module and the same 1,454 other runtime files. [Runtime checks](../../../desktop/runtime-check.mjs) verified the manifests before and after the runs. The Studio binary, Node sidecar, core WASM and local Lese 0.5.1 worker matched. The tests used isolated homes, displays, audio and caches.

Each completed desktop run made ten offline requests across seven clicks of **Request suggestion**. The test transport checked the exact card order and contents against the recorded examples. Neither application loaded a network provider.

| Author action | Calls | Verified result |
| --- | ---: | --- |
| Cancel a pending request | 1 | The adapter saw the abort and returned `166` late. No adoption became available. |
| Type `137` while waiting | 1 | The late `166` lost its right to fill the field. The ordinary preview showed `137`. Resetting the field did not restore the reply. |
| Receive an incomplete response | 1 | No usable draft or automatic retry. |
| Ask for a change without read permission | 1 | The clarification preserved Chinese, Japanese and an emoji. |
| Ask for work outside this field | 1 | The author saw the reason to stop. |
| Allow one observation and one correction | 3 | A numeric argument failed to compile. The corrected string `"134"` passed. Taking it and restoring `100` kept the goal text with both permissions cleared and the reply gone. |
| Ask for 25 more with one observation | 2 | The reviewed value was `125`. Only **Apply change** changed `documents/characters/traveler.md`. Both review screenshots were byte-identical. |

The [record](embedding.json) separates the ten author files from five generated cache entries and the empty session lock. Four processes exited normally, including the two fresh starts in the standard host. The two earlier attempts stopped on incorrect test assumptions. The apply button was disabled and still present. A keyboard shortcut folded an already open panel after a field reset. Neither attempt changed an author file. The final keyboard checks inspected both conditions explicitly.

These results cover a local model boundary, real editor controls and one scalar field. They establish no live service compatibility, model quality, remote cancellation, usage accounting or billing. No installed application was changed.
