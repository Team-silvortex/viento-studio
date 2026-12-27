import { profileIssueKey } from './progress-profile-feedback.js';
import { t } from '../i18n/index.js';
import { PREVIEW_PROGRESS_PROFILE_BYTES, parsePreviewProfile } from '../../engine/project-progress-preview.mjs';
import { planProgressProfile, progressProfileTarget } from '../../engine/progress-profile-plan.mjs';

async function readProfile(file) {
  if (!Number.isSafeInteger(file?.size) || file.size < 1 || file.size > PREVIEW_PROGRESS_PROFILE_BYTES) throw Error();
  const bytes = await file.arrayBuffer();
  if (bytes.byteLength !== file.size) throw Error();
  return parsePreviewProfile(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}

// Selection alone never reads a slot. A file is read again before use and an
// inline draft is tied to its exact inputs, even across asynchronous reviews.
export function setupProgressProfileSource(el, { context, locked, changed }) {
  const get = suffix => el('projectBuildProgress' + suffix);
  const choose = get('Choose'), picker = get('Profile'), name = get('Name'), clear = get('Clear');
  const create = get('Draft'), form = get('Form'), slot = get('DraftSlot'), version = get('DraftVersion');
  const keys = get('DraftKeys'), issue = get('DraftIssue'), details = get('DraftDetails');
  const json = get('DraftJson'), select = get('DraftSelect');
  const targetOf = current => progressProfileTarget(current?.build.progressGameId, current?.build.sceneId);
  const signature = () => JSON.stringify([slot.value, version.value, keys.value]);
  let active = false, file = null, draft = null, message = '';

  function reset() {
    active = false;
    draft = file = null;
    message = '';
    form.hidden = clear.hidden = create.hidden = details.hidden = issue.hidden = true;
    create.setAttribute('aria-expanded', 'false');
    details.open = false;
    name.textContent = issue.textContent = picker.value = keys.value = json.value = '';
    slot.value = 'main';
    version.value = '1';
  }
  function refreshDraft() {
    const current = context();
    if (!active || locked() || !current?.canStart) return;
    draft = null;
    try {
      const contentVersion = /^[1-9][0-9]{0,9}$/.test(version.value) ? Number(version.value) : NaN;
      const profile = planProgressProfile(targetOf(current), { slotId: slot.value, contentVersion, fields: keys.value });
      draft = { profile, raw: signature() };
      json.value = JSON.stringify(profile, null, 2);
      message = '';
    } catch (error) {
      json.value = '';
      message = !keys.value && error.errorCode === 'progress_profile_fields' ? ''
        : profileIssueKey(error.errorCode) || '请重新审查所选构建和试玩存档。';
    }
    details.hidden = !draft;
    return true;
  }
  function update() {
    if (refreshDraft()) changed();
  }
  function matches(source) {
    if (!source) return false;
    if (!active) return source === file && picker.files?.[0] === source;
    const target = targetOf(context());
    return source === draft && source.raw === signature()
      && source.profile.gameId === target?.gameId && source.profile.assemblyId === target?.assemblyId;
  }
  function render(current) {
    const disabled = !current.canStart || locked();
    create.hidden = !targetOf(current);
    create.disabled = disabled || active;
    create.setAttribute('aria-expanded', String(active));
    form.hidden = !active;
    issue.textContent = active && message ? t(message) : '';
    issue.hidden = !issue.textContent;
    for (const input of [choose, picker, slot, version, keys]) input.disabled = disabled;
    name.textContent = file?.name || '';
    clear.hidden = !active && !file;
    clear.disabled = clear.hidden || locked();
  }

  choose.addEventListener('click', () => { if (context()?.canStart && !locked()) picker.click(); });
  picker.addEventListener('change', () => {
    if (locked() || !context()?.canStart || active && !picker.files?.length) return;
    active = false;
    draft = null;
    file = picker.files?.length === 1 ? picker.files[0] : null;
    changed();
  });
  clear.addEventListener('click', () => {
    if (locked()) return;
    reset();
    changed();
    choose.focus();
  });
  create.addEventListener('click', () => {
    const current = context();
    if (active || locked() || !current?.canStart || !targetOf(current)) return;
    active = true;
    file = null;
    picker.value = '';
    update();
    keys.focus();
  });
  for (const input of [slot, version, keys]) input.addEventListener('input', update);
  select.addEventListener('click', () => {
    if (!active || !matches(draft)) return;
    json.focus();
    json.select();
  });
  return {
    reset, render, matches, refreshDraft,
    selected: () => active ? draft : file,
    read: async source => {
      if (!matches(source)) throw Error();
      return active ? source.profile : readProfile(source);
    },
  };
}
