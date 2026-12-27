# Testing a model adapter offline

[Driver contract](../../LESE_HARNESS.md#embed-a-provider) · [Example requests and recorded replies](adapter-vectors.json) · [Browser](README.md) · [Desktop](desktop.md)

A driver has one job per call. Translate **one** card to the provider and return **one** complete Lese program. Viento owns subsequent turns, compiler checks, user permissions and the save path. These examples let an adapter author check that split without a provider account.

## Use the examples

The [record](adapter-vectors.json) contains four synthetic conversations under `vectors`. Each `requests[i]` contains a card, its serialized UTF-8 size, a full reply and an equivalent list of decoded stream events.

- Send only **`requests[i].card`** through a test transport. The outer object, property, fixture identities, goals for other runs, expected outcomes and replies belong to the test.
- Keep the sequence of message roles and contents. In particular, consecutive user messages can carry a separate saved scalar. A repair includes the rejected assistant program and compiler location. Its card omits the earlier saved scalar.
- For an SDK adapter, use a test transport that returns the SDK's own shape for each recorded reply. Compare your adapter's normalized output to `reply`. For streams, deliver `chunks` in order and verify a single final event and clean end of stream. The final event alone is insufficient.
- Pass cancellation through the host. In the interrupted case the offline worker sent its first partial string, the caller cancelled and the child exited. The caller received no complete program.

A provider can generate different valid programs. Exact matching here tests deterministic translation of a recorded exchange. Future changes to the Studio card should be reviewed against the pinned example before replacing it.

| Goal or condition | Turns | Expected effect |
| --- | ---: | --- |
| Add 25 with read permission | 2 | Read `100`, review `125` |
| Add 34 with read and correction | 3 | Read `100`, receive a type error, review `134` |
| Add 25 without read permission | 1 | Ask for a value, preserving multilingual text and an emoji |
| Compose a track in one property | 1 | Report that the request is outside the available actions |
| Attempt a forbidden read or return a fabricated receipt | 1 | Stop the visit |
| Return an invalid numeric argument after observing, with repair disabled | 2 | Stop after the failed compilation |
| Missing or duplicate final event, late text or process error after the final event | 1 | Reject the stream with no retry |
| Cancellation during the stream | 1 | Stop the request and wait for child exit |

## Run the four recorded conversations

From the repository root, prepare the [pinned Linux worker](../../LESELANG_CONTROL.md#prepare-the-local-execution-tool) in its default cache and leave `VIENTO_LESELANG_WORKER` unset. The compiler correction requires known diagnostic support. This example uses only the [synthetic fixture](../../../scripts/tests/fixtures/predecessor/v3.json) and creates a temporary project.

```sh
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { runLeselang } from './scripts/leselang.mjs'
import { collectLeseReply } from './engine/leselang-model-port.mjs'

const load = async name => JSON.parse(await fs.readFile(name, 'utf8'))
const data = await load('docs/test-results/lese-harness/adapter-vectors.json')
const { files, synthetic } = await load('scripts/tests/fixtures/predecessor/v3.json')
assert.equal(synthetic, true)
const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-replay-'))
for (const [name, bytes] of Object.entries(files)) {
  const dest = path.resolve(root, name)
  assert(dest.startsWith(root + path.sep))
  await fs.mkdir(path.dirname(dest), { recursive: true })
  await fs.writeFile(dest, bytes, { flag: 'wx' })
}
for (const v of data.vectors) {
  const args = ['harness', '--root', root, '--object', data.object,
    '--property', data.property, '--goal', v.goal, '--allow-draft']
  if (v.allowObservation) args.push('--allow-observation')
  if (v.allowRepair) args.push('--allow-repair')
  const { target } = await runLeselang([...args, '--card'])
  args.push('--expected-revision', target.baseRevision)
  let reference
  for (const stream of [false, true]) {
    let i = 0
    const result = await runLeselang(args, {
      requestModel(card, { signal }) {
        const turn = v.requests[i++]
        assert.deepEqual(card, turn.card)
        const options = { maxOutputBytes: card.maxOutputBytes, signal }
        return stream ? collectLeseReply(turn.chunks, options) : turn.reply
      }
    })
    assert.equal(i, v.requests.length)
    assert.equal(result.status, 'verified')
    assert.equal(result.result.phase, v.expected)
    assert.equal(result.result.value ?? result.result.note, v.value ?? v.note)
    if (stream) assert.deepEqual(result.result, reference)
    else reference = result.result
    for (const [name, bytes] of Object.entries(files)) {
      assert.equal(await fs.readFile(path.join(root, name), 'utf8'), bytes)
    }
  }
  console.log(v.variant, v.expected, v.requests.length)
}
JS
```

The replay runs both reply forms. It checks the exact outgoing card at every step, the two completed outcomes and the bytes of all ten input files. It prints `normal review 2`, `repair review 3`, `clarify ask 1` and `unsupported unsupported 1`.

## Recorded experiment

On 27 December 2026 the development entry and the [prepared Linux runtime](portable.md) each ran 19 scenarios through the CLI embedding function and the same local 0.5.1 Rust worker. Each host made 27 local requests. A separate Python test process per request received just the card as UTF-8 JSON on standard input, with an empty working directory and a minimal environment. It returned a complete JSON object or line-delimited events. The test adapter checked process exit before accepting a reply. This test transport adds no interpreter or network dependency to Studio.

The two reports were byte-identical. The seven successful example cards and all case outcomes are retained. The replay above covers the four successful conversations. See [stream validation tests](../../../scripts/tests/leselang-model-port.test.mjs) and [VM and permission tests](../../../scripts/tests/leselang-property-harness.test.mjs) for failure cases. No live provider, billing, network timing or model quality was measured.
