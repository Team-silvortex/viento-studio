// Exercise the form without inspecting a slot. The saved-World Lese route and
// the frozen build derive their identities independently of the reference file.
import assert from 'node:assert/strict';

export async function checkProfileForm({ editor, selection, profile, report, result }) {
  const { click, evaluate, ready, lese } = editor;
  const { worldId, revision, objectId, sourceRevision } = selection;
  const fields = [...profile.keys].reverse().join(', ');
  const recorded = await lese({
    scope: 'progress-profile', expectedWorldId: worldId, expectedRevision: revision,
    source: 'fn main(assembly: string, slot: string, fields: string) = studio.assembly.progress.profile('
      + 'assembly_object_id: assembly, slot_id: slot, content_version: ' + profile.contentVersion + ', fields: fields)',
    arguments: { assembly: objectId, slot: profile.slotId, fields },
  });
  assert.deepEqual(recorded, { worldId, revision, sourceRevision, profile });

  const prefix = '#projectBuildProgress';
  const control = suffix => "document.querySelector('" + prefix + suffix + "')";
  const input = (name, value) => evaluate("(() => { const field = " + control('Draft' + name)
    + "; field.value = " + JSON.stringify(value) + "; field.dispatchEvent(new Event('input', { bubbles: true })) })()");
  const before = report.posts.length;
  await click(prefix + 'Draft');
  await input('Slot', profile.slotId);
  await input('Version', String(profile.contentVersion));
  await input('Keys', fields + ', ' + profile.keys[0]);
  assert.equal(await evaluate(control('Review') + '.disabled'), true);
  assert.equal(await evaluate(control('DraftIssue') + '.hidden'), false);
  await input('Keys', [...profile.keys].reverse().join('\n'));
  await ready(prefix + 'Review');
  await click(prefix + 'DraftDetails > summary');
  await click(prefix + 'DraftSelect');
  const selectionText = await evaluate("(() => { const text = " + control('DraftJson')
    + "; return text.value.slice(text.selectionStart, text.selectionEnd) })()");
  assert.deepEqual(JSON.parse(selectionText), recorded.profile);
  await click(prefix + 'DraftDetails > summary');
  assert.equal(await evaluate(control('Run') + '.disabled'), true);
  assert.equal(report.posts.length, before);
  (result.drafts ??= []).push({ ...recorded, duplicateBlocked: true, selectedJson: true });
}
