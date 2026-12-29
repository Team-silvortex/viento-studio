# Harbor Light · 渡口的灯

29 December 2026 · [Original project](Harbor-Light.viento.zip) · [Revised project](Harbor-Light-Revision.viento.zip) · [Preview](story.png) · [Browser record](story.json) · [CLI record](story-cli.json)

The author wants to keep the outline, rewrite one line and leave the rest of the scene to the editor. In this original Chinese example, Ahe gives up her seat on the last boat so that strangers coming home can find the landing. The author’s note asks that nobody be written in as a person she is waiting for.

The local rule deliberately offers a shorter outline that leaves out her reason. Its prose combines prewritten text with the current dialogue. This makes a stale line or a changed outline easy to spot. It also shows the limit of the check. Even if the outline stays intact, a reader still has to judge whether the prose preserves Ahe’s motive.

## Try the change

Use the working tree after 0.4.5 with the [local Lese worker](../../LESELANG_CONTROL.md#prepare-the-local-execution-tool). The two archives are snapshots of **one** project and chapter. Import the original into an empty destination. Use a separate destination for the revision if you want to compare them. Keep the original archive.

1. Open **渡口的灯** in the Literature project and choose **Edit → Fields → Template rules**. Select **渡口的灯 · 试改大纲与正文**. Inspect the three inputs, allow this local check and start preview. The rule offers two changes, to **大纲** (outline) and **正文** (prose).
2. Pause preview. Keep **大纲** and **台词** (dialogue). In **台词**, replace `我今晚不走了。` with `总得有人替他们留盏灯。` Leave **正文** open to the rule.
3. Resume. The only proposed change should be the prose. It should quote the new line. The outline still includes `她自愿留下守灯`. **作者手记** (author’s note) stays outside the rule.
4. Use the suggestion in the field draft, then undo the fill. The prose returns to `阿禾退了票，又回到灯下。` and the new dialogue remains. Apply the refreshed suggestion again. Save explicitly and reopen the chapter. The rule should be idle.

## Observed results

The prepared Linux service ran in Chrome 159 with bundled Node 24.20.0 and the LeseLang 0.5.1 Rust worker. The chapter and its named rule came from an isolated project fixture. The editor received a verified import of that fixture.

| Check | Observation |
| --- | --- |
| Pause and resume | Zero checks during the paused edit. One fresh check on resume. Two changed rows became one. |
| Draft, undo and save | Three local checks in total, zero model requests, one explicit document save. The file was unchanged before that save. |
| Reopen and import | Both archives passed native verification and were restored separately. Project and document IDs matched. Each restored chapter matched its expected bytes. |
| Read-only CLI replay | The bundled CLI ran the saved rule on each restored chapter with its own reviewed revision and `--local-inputs --preserve f1,f2`. Each result kept its own outline and dialogue. The revision reproduced the saved prose. Neither file changed. |

To repeat the CLI check, follow [Inspect and test from the CLI](../../TEMPLATE_RULES.md#inspect-and-test-from-the-cli) with `--draft documents/chapters/harbor-light.md` and `--rule harbor-light`. Add `--preserve f1,f2` to the final check. Read the revision separately for each snapshot.

This is a single-document check with a deterministic rule. It did not exercise a model, autonomous rewriting, an installed GUI or semantic comparison across scenes. For the other editor cases and the earlier failures, see the [field handback report](README.md).
