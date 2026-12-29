# ADR 0010 · Return creative work to the agent after an author edit

29 December 2026 · Product direction confirmed by the project owner at the Team Silvortex year-end meeting. Viento Studio maintains this record. The [field preview](../test-results/field-rule-handback/README.md) is a working-tree example. Delegation across a whole project remains a design goal.

## The author's request

“那你重构一下？大纲整体不要动” gives the studio an outcome and a limit. A writer might welcome a different rhythm, a stronger motive and a shorter scene. They still expect the same turning points and ending. Copying the outline byte for byte while changing who made the decisive choice in the scene could break that promise.

The original request illustrates the problem. It supplies no evidence that Studio can judge narrative equivalence. The bounded example below demonstrates how to respect an explicit choice when the editor knows exactly which fields it covers.

## Decision

Keep the work continuous as the author changes how much to do personally. Judge success by what the author can obtain, change and leave to others. An author should be able to watch a cut without learning the tools that made it. An expert should be able to inspect the source of a single choice without taking on responsibility for every remaining step.

| What the author does | What must carry forward |
| --- | --- |
| Directs the rewrite and keeps the outline | The chosen draft, the outcome, what must survive and the limit of the delegation |
| Writes one line of dialogue | That line becomes the basis for subsequent work. An older suggestion loses its claim on it. |
| Edits a scene | Accepted changes elsewhere remain useful. Revisit the parts that relied on the scene the author changed. |
| Reviews a difference | Show the consequence for the work, including any unresolved choice. Distinguish a proposed edit, an accepted draft and a saved version. |
| Watches the result | Play the chosen version. Watching, leaving and returning do not imply approval to replace it or distribute it. |

These are ways to participate in the same work. They require no role selector. The author can move directly from watching to writing, return the rest of the scene and listen again. A collaborator can be another agent. The receiving tool needs the scope and current work, even when the author never opens its interface.

## Where autonomy helps

Continue independent work within the existing grant. A revised line can change delivery timing without changing the casting decision. A useful return tells the author which version they are seeing, what changed, what stayed fixed and what still needs a decision. Keep the reasoning and underlying material available on demand. An ordinary return should not require rereading the conversation or learning the production pipeline.

If shortening a scene would remove the only explanation for a later choice, preserving the outline has become ambiguous. Leave that part open and show the trade-off. A second draft can explore a different ending only when that fits the author's instructions. A successful preview grants no authority to overwrite, approve or publish.

## What we can verify now

In **Fields**, an author can pause a local Lese preview, edit freely and choose the fields to keep. On resume, the same checked program reads the current selected inputs. The host checks the entire result, keeps the author's current values in the protected slots and verifies the resulting draft. The author can adopt and undo the remaining changes as one batch. Only explicit saving changes the file.

The [exhibition label](../LESE_HARNESS.md#pause-edit-and-resume) case narrows three proposed replacements to one. The story case preserves the correct section even when the template lists fields in a different order. The [control contract](../LESELANG_CONTROL.md#template-field-drafts) also covers CLI replay. The permission, budget and decision to protect fields belong to this session. No running program travels in a backup.

## Limits and next evidence

The current preview concerns one open document, one rule and up to eight selected fields. A protected field can still inform other suggestions. A rule can compute a dependent field from its own internal assumptions. Keeping one value does not certify the meaning of another. Text, motion, dialogue and gameplay each need their own evidence.

The next design test is a revision that interrupts an ongoing task. An author changes a line, watches a new preview, then returns the remaining work. Can the studio retain the line, update only dependent work, explain a real conflict and reopen the chosen result without disturbing the original? Measure what had to be restated and what had to be redone. This is a proposal for evaluation, not a new automatic playback or publication capability.

The [two-game milestone](../MILESTONE_0.5.0.md) retains its installation and delivery requirements. The [native migration](0009-progressive-native-studio.md) can change how Studio runs while preserving these author choices. Lese controls allowed host actions. Viento owns creative meaning, drafts and delivery. An engine still determines how a game runs.
