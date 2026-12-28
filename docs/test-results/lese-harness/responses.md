# Field suggestions with four OpenAI models

28 December 2026 · Linux x86_64 · Working tree after 0.4.3 · [Author guide](../../LESE_HARNESS.md) · [Case results and token counts](responses.json) · [Synthetic data and expected outcomes](../../../scripts/tests/fixtures/leselang-field-study.json)

A trusted test host supplied the [Responses driver](../../../scripts/adapters/node-openai-responses.mjs) to Studio. Each task concerned one saved field in a disposable project. The driver received a goal and a small Lese action card. Only an explicit read grant could add the current value. The host ran the real LeseLang 0.5.1 Rust worker, protocol 4. The shipping editor stayed offline.

## First attempts

| Model | First set | New cases | Requests | Input / output tokens | Median time per case | Estimated USD |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `gpt-6-luna` | 28/30 | 11/12 | 67 | 15,001 / 6,235 | 2.25 s | 0.00462 |
| `gpt-6.1-terra` | 30/30 | 12/12 | 67 | 15,001 / 3,112 | 3.23 s | 0.03056 |
| `gpt-6.2-sol` | 30/30 | 11/12 | 66 | 14,766 / 2,027 | 2.42 s | 0.04980 |
| `gpt-6.3-astra` | 30/30 | 12/12 | 67 | 15,001 / 2,026 | 3.49 s | 0.20105 |

Each model attempted each goal once. **164 of 168** attempts met the goal and the specified observation requirement. Models received the same initial card per case. The starting model rotated across cases. The second set used an updated boolean instruction and the embedded CLI. Timing includes local validation and varies with host and service load. The two sets are distinct workloads. These results describe this fixture only.

Prices use [standard short-context rates](https://developers.openai.com/api/docs/pricing) on the test date and reported input and output tokens. No cached input was reported. The host requested low reasoning effort, standard service, no tools and no stored response. It limited output to 1,536 tokens except in deliberate truncation checks. The table excludes all other runs.

### What counted

The first 30 cases exercised the field visit directly. They covered Chinese, English and Japanese instructions, arithmetic, exact text, switches, missing information, unsupported work and narration. The narration check tested its length, punctuation and required opening and ending. Literary quality was outside scope.

The 12 new cases used the embedded CLI on the same data. They included speaker-specific changes, tags, line endings, frame timing and joint edits outside one field. A valid Lese program alone was insufficient. The check compared the value exactly, checked a specified shape, or required clarification or refusal as recorded in the fixture. The expected answer never entered a card. The harness checked the author files after each attempt. For the 87 correct proposals in the first set it also checked that handoff succeeded once and could not be repeated. No comparison saved a change.

### Four misses and separate follow-ups

| Case | First attempt | Independent check |
| --- | --- | --- |
| `wrong-kind` | Luna proposed plain text for a switch. Local validation returned `world_property_value_invalid`. | The card now says what to do when a literal is incompatible with a switch. All four models returned `unsupported` and all four still inverted a switch correctly. |
| `bignum` | Luna read the saved identifier. The service marked the next response complete, but the adapter rejected it and reported a transport error. The original response shape was discarded, so the precise cause is unknown. | All four models incremented the 26-digit identifier correctly in a fresh trial. The adapter now reports unusable completed responses separately from failed connections. |
| `rail-time` | Sol asked before reading. Luna read once and asked. Neither supplied the expected time. The Japanese phrase `現在の時刻` could refer to the current clock. | The independent `rail-saved` variant explicitly identified the departure time saved in the selected field. All four read 21:40, added 2 h 45 min and subtracted 12 min to get 00:13. |

The follow-ups leave the original scores intact. Each model asked for a missing value when the new switch goal had no read grant. No first attempt needed a compiler correction.

## Controls and author handoff

- **Correction.** A deliberately malformed local program passed an unquoted number. Each model corrected it once with and once without a prior granted read. The eight correction requests received the failed program and the local compiler code and position. The prior observation was omitted.
- **Terminal replies.** Two actual 16-token limits stopped before verification. The earlier run had a generic connection message. The new run reported `leselang_model_incomplete` and retained the counts. A cancelled request had no usage receipt and was never retried. A competing edit blocked an old suggestion with `leselang_world_changed`. HTTP denial, rate limiting, refusal, duplicate JSON, mixed outputs and damaged streams use [offline tests](../../../scripts/tests/leselang-openai-responses.test.mjs).
- **Editor.** A temporary host confined Sol to six synthetic requests. It asked for the original title without a read grant. With a grant it proposed changing `青岚渡口` to `青岚渡口（夜航）`. An explicit handoff, source preview and apply saved it. A separate change to the display switch was applied and undone after inspecting the inverse. Author input invalidated a narration suggestion. Cancelling that draft preserved the saved empty value.
- **Reopen.** A fresh read of all 13 author files found only the expected title change in `documents/places/harbor.json`. The BOM, CRLFs and boolean type survived. The browser used a development host. This run makes no claim about an installed GUI, a persistent assistant, another provider or unattended publication.

The two scored sets used 267 requests. An initial CLI check used eight, the separate correction and stop checks used eleven, the author workflow used six, the three repeated cases on all four models plus a second truncation check used 21 requests, and the clarified wording used eight requests. Of 321 requests, 320 reported usage. The cancelled request remains unconfirmed. The public record contains aggregate counts, timing, card fingerprints and synthetic source hashes. It omits provider identifiers for individual requests, raw responses, credentials and account details.

## Repeat the checks

Follow the [worker setup](../../LESELANG_CONTROL.md#prepare-the-local-execution-tool) and set `VIENTO_LESELANG_TEST_WORKER` to its absolute executable path. From the repository root, run the following offline checks. Confirm that no native cases were skipped.

```sh
node --test --test-concurrency=1 scripts/tests/leselang-{model-port,property-harness,property-draft,openai-responses,field-study,harness-cli}.test.mjs
```

The [study runner](../../../scripts/tests/leselang-field-study.mjs) has no default driver or case list. Its [reference tests](../../../scripts/tests/leselang-field-study.test.mjs) check all 43 goals, a wrong but valid proposal, a stopped turn and cancellation. To examine the request bounds without contacting a provider, run the following.

```sh
node --input-type=module - <<'JS'
import { fieldStudyPlan } from './scripts/tests/leselang-field-study.mjs'
console.table(fieldStudyPlan(['switch', 'wrong-kind', 'rail-saved']))
JS
```

A trusted host can call `runFieldStudy({ ids, requestModel, signal })` with explicit selected IDs and the [opt-in adapter](../../LESE_HARNESS.md#openai-responses-in-a-node-host). This runs those goals on a new synthetic project and can incur charges. Review the plan, host permissions and available budget first. A failed visit stops the run. Do not automatically restart the list. Current cards include the revised switch guidance, so a new run may differ from the first set.

The [browser checks](README.md) also work with the updated offline fixture. The injected driver now makes one extra request for a counted truncation, checks the model label, and verifies that the reason and usage are in view. The unversioned variant checks those lines at 390 px.
