import { t, onLanguageChange } from '../i18n/index.js';
import { createAssistantSession } from '../../engine/leselang-assistant-session.mjs';
import { createAssistantDialog } from './studio-assistant-dialog.js';
import { chooseWorkload } from './studio-assistant-workload.js';
import { starterText } from './studio-assistant-messages.js';

// One modal for the application. Discussion and each mounted field own
// separate, memory-only threads. Only the owning field can adopt a review.
export function setupStudioAssistant({ discussion, canPick, pick, template, captureWorkload, ruleControl }) {
  const button = document.getElementById('studioAssistantBtn');
  if (!button) return null;
  const view = createAssistantDialog(), { dialog, el } = view;
  const bindings = new Set();
  let chooser = null, shown = null, following = null, composing = false, disposed = false;
  const own = thread => shown === thread && dialog.open;
  function dismiss() {
    const thread = shown;
    if (!thread) return;
    shown = null;
    composing = false;
    const state = thread.session.snapshot();
    thread.unsent = el('Goal').value || (state.busy && !state.accepting ? state.turns.at(-1).goal : '');
    thread.quoteId = null;
    thread.session.close();
    view.reset();
    if (dialog.open) dialog.close();
    if (thread.workload) {
      bindings.delete(thread.release);
      thread.session.dispose();
    }
    if (thread.launcher?.isConnected && !thread.launcher.hidden) thread.launcher.focus();
  }

  function bind(selection, workload) {
    const port = workload ? template : selection?.port ?? discussion;
    let thread = null, retired = false;
    const available = () => !retired && !disposed && discussion.available()
      && (!selection || selection.current() && port.available())
      && (!workload || workload.current() && port.available());
    function release() {
      const old = thread;
      thread = null;
      if (!old) return;
      if (shown === old) dismiss();
      old.session.dispose();
    }
    function refresh() {
      if (thread && !thread.session.refresh()) release();
      return available();
    }
    function open(launcher) {
      if (shown || chooser || dialog.open || !refresh()) return false;
      if (!thread) {
        const owner = discussion.owner();
        const field = selection;
        const entry = { field, workload, canBindInputs: port.canBindInputs, release, models: port.models, quoteId: null, unsent: '',
          get manual() { return port.mode === 'manual' && !this.session.snapshot().modelKey; },
          get modelLabel() { return this.session.snapshot().modelLabel ?? port.modelLabel; },
        };
        entry.session = createAssistantSession({ port, field, workload,
          current: () => available() && owner === discussion.owner(),
          notify(state) {
            if (shown !== entry) return;
            if (state.retired) { dismiss(); return; }
            view.render(entry, state);
          },
        });
        thread = entry;
      }
      shown = thread;
      shown.opening = Symbol();
      shown.launcher = launcher;
      shown.pick = canPick();
      shown.fill = canFill();
      view.setup(shown);
      view.render(shown, shown.session.snapshot());
      dialog.showModal();
      el('Body').scrollTop = el('Body').scrollHeight;
      el('Goal').focus();
      return true;
    }
    bindings.add(release);
    return Object.freeze({ refresh, open, dispose() { retired = true; release(); bindings.delete(release); } });
  }
  const general = bind();
  const canFill = () => !disposed && !following && Boolean(template && discussion.available() && template.available());
  function openWorkload(launcher, returnToChat = false) {
    if (chooser || shown || !canFill()) return false;
    const draft = captureWorkload();
    if (!draft) return false;
    const owner = discussion.owner();
    const current = () => canFill() && owner === discussion.owner();
    const back = () => { if (launcher?.isConnected) launcher.focus(); };
    chooser = chooseWorkload({ draft, current,
      onCancel(restore) {
        chooser = null;
        if (restore && returnToChat && current() && general.open(button)) el('Fill').focus();
        else back();
      },
      onSelect(workload) {
        chooser = null;
        const binding = bind(undefined, workload);
        if (current() && binding.open(launcher)) {
          shown.focusDraft = draft.focus;
          if (draft.follow && ruleControl) shown.follow = rule => draft.follow({
            binding: rule, control: ruleControl,
            allowed: () => !disposed && owner === discussion.owner() && template.available() && template.canBindInputs?.() === true,
            release: () => { following = null; },
          });
        }
        else { binding.dispose(); back(); }
      },
    });
    return true;
  }
  function refresh() {
    if (disposed) return;
    following?.refresh();
    button.hidden = !discussion.enabled();
    button.disabled = !general.refresh();
    button.title = button.disabled ? t('请先结束编辑或等待工程就绪。') : '';
    chooser?.refresh();
    if (shown) shown.session.refresh();
  }
  const launch = () => { if (!button.hidden && !button.disabled) general.open(button); };
  button.addEventListener('click', launch);
  function update() { if (shown) view.update(shown); }
  function restoreGoal(value) {
    if (!el('Goal').value) el('Goal').value = value;
    update();
    el('Goal').focus();
  }
  async function send() {
    const thread = shown;
    if (!thread || composing || !thread.session.refresh()) return;
    if (!el('Check').hidden) {
      if (!el('Check').disabled) thread.session.submit(el('Reply').value);
      return;
    }
    if (el('Send').hidden || el('Send').disabled) return;
    const goal = el('Goal').value;
    if (el('LocalInputs').checked && thread.canBindInputs?.() !== true) {
      el('LocalInputs').checked = false;
      el('InputGrant').hidden = true;
      el('Status').textContent = t('本地参数权限已撤回。请重新确认目标。');
      return;
    }
    const input = { goal, quoteId: thread.quoteId, localInputs: el('LocalInputs').checked,
      allowObservation: el('Observe').checked, allowRepair: el('Repair').checked };
    el('Goal').value = '';
    el('LocalInputs').checked = el('Observe').checked = el('Repair').checked = false;
    thread.quoteId = null;
    const opening = thread.opening;
    const submission = thread.session.send(input);
    const last = thread.session.snapshot().turns.at(-1)?.id;
    if (own(thread) && !el('Stop').hidden) el('Stop').focus({ preventScroll: true });
    if (own(thread)) el('Body').scrollTop = el('Body').scrollHeight;
    await submission;
    if (!own(thread) || thread.opening !== opening) return;
    const state = thread.session.snapshot();
    if (state.busy || state.turns.at(-1)?.id !== last) return;
    const focus = document.activeElement;
    if (focus === document.body || focus === dialog || focus === el('Stop') || focus === el('Goal')) {
      // Start at the first selected slot, even when the confirmation button
      // is below the fold. Enter must never confirm a newly arrived batch.
      const result = thread.workload && el('Log').lastElementChild?.querySelector('.assistant-batch-review, .assistant-keep');
      if (result) {
        result.focus({ preventScroll: true });
        result.scrollIntoView({ block: 'nearest' });
        const body = el('Body');
        if (result.clientHeight > body.clientHeight) {
          body.scrollTop += result.getBoundingClientRect().top - body.getBoundingClientRect().top - 8;
        }
      } else (el('Take') ?? el('Goal')).focus();
    }
  }
  function stop() {
    if (!shown) return;
    const state = shown.session.snapshot();
    if (shown.session.cancel()) restoreGoal(state.accepting ? '' : state.turns.at(-1).goal);
  }
  el('ModelPicker').addEventListener('change', () => {
    const thread = shown, picker = el('ModelPicker');
    if (!thread?.models) return;
    const previous = thread.session.snapshot();
    const key = picker.value;
    if (key === previous.modelKey) return;
    if (!thread.session.selectModel(key) || !own(thread)) {
      picker.value = previous.modelKey;
      return;
    }
    // Keep the author's unsent words. Quotes and grants belong to one
    // destination and a review cannot be taken after changing it.
    thread.quoteId = null;
    el('LocalInputs').checked = el('Observe').checked = el('Repair').checked = false;
    view.destination(thread);
    view.update(thread);
    el('Status').textContent = t('已切换模型。引用和本轮授权已清除。');
  });
  el('Revise').addEventListener('click', () => {
    if (!shown?.workload || el('Revise').disabled) return;
    const { reviewId, ruleId, turns } = shown.session.snapshot();
    if (shown.session.revise(reviewId ?? ruleId)) restoreGoal(turns.at(-1).goal);
  });
  el('FollowFields').addEventListener('click', () => {
    if (!shown?.follow || following || el('FollowFields').disabled) return;
    const { session, follow } = shown;
    const rule = session.takeRule(session.snapshot().ruleId);
    if (rule) following = follow(rule);
    if (!following) {
      if (shown) el('Status').textContent = t('草稿已变化，请重新选择字段。');
      return;
    }
    dismiss();
    following.start();
  });
  el('TakeFields').addEventListener('click', () => {
    if (!shown?.workload || el('TakeFields').disabled) return;
    const { session, focusDraft } = shown;
    void session.take(session.snapshot().reviewId).then(ok => { if (ok && !shown && !chooser) focusDraft?.(); });
  });
  el('Goal').addEventListener('input', update);
  el('Reply').addEventListener('input', update);
  el('Observe').addEventListener('change', update);
  el('Repair').addEventListener('change', update);
  el('Send').addEventListener('click', send);
  el('Check').addEventListener('click', send);
  el('Stop').addEventListener('click', stop);
  el('Close').addEventListener('click', dismiss);
  el('Fill').addEventListener('click', () => {
    if (!shown || el('Fill').hidden || shown.session.snapshot().busy || !canFill()) return;
    dismiss();
    openWorkload(button, true);
  });
  el('Pick').addEventListener('click', () => {
    if (!shown || shown.field || el('Pick').hidden || shown.session.snapshot().busy || !canPick()) return;
    const owner = discussion.owner();
    const back = () => { if (!disposed && owner === discussion.owner()) general.open(button); };
    dismiss();
    if (!pick(back)) back();
  });
  el('Clear').addEventListener('click', () => {
    if (!shown || el('Clear').disabled || !window.confirm(t('清空当前对话？尚未发送的消息会保留。'))) return;
    shown.quoteId = null;
    shown.session.clear();
    el('LocalInputs').checked = el('Observe').checked = el('Repair').checked = false;
    update(); el('Goal').focus();
  });
  el('Unquote').addEventListener('click', () => {
    if (!shown) return;
    shown.quoteId = null;
    update(); el('Goal').focus();
  });
  async function copyText(row, target, program = false) {
    const thread = shown, text = target.closest('article')?.querySelector(program ? '.assistant-trace pre' : '.assistant-answer .assistant-text');
    const content = program ? row?.source : row?.text;
    if (!text || !content) return;
    const current = () => own(thread) && target.isConnected;
    try {
      await navigator.clipboard.writeText(content);
      if (current()) el('Status').textContent = target.textContent = program ? t('已复制程序，不含本地参数。') : t('回复已复制。');
    } catch {
      if (!current()) return;
      window.getSelection()?.selectAllChildren(text);
      el('Status').textContent = target.textContent = t('请手动复制选中的回复。');
    }
  }
  el('Body').addEventListener('click', event => {
    const target = event.target.closest('button[data-action]');
    if (!shown || !target || target.disabled || !el('Body').contains(target)) return;
    const state = shown.session.snapshot(), id = Number(target.dataset.turn);
    if (state.busy || composing) return;
    const row = state.turns.find(turn => turn.id === id);
    switch (target.dataset.action) {
      case 'starter': restoreGoal(starterText(shown.field?.kind, id)); break;
      case 'copy': void copyText(row, target); break;
      case 'copy-program': if (row?.values || row?.phase === 'keep') void copyText(row, target, true); break;
      case 'quote':
        if (!row || row.text === undefined) return;
        shown.quoteId = id;
        el('Quote').querySelector('details').open = false;
        update(); el('Goal').focus();
        break;
      case 'edit':
        if (!row || el('Goal').value && !window.confirm(t('用这条消息替换输入框里的内容？'))) return;
        el('Goal').value = row.goal; update(); el('Goal').focus();
        break;
      case 'take': void shown.session.take(id); break;
    }
  });
  el('Copy').addEventListener('click', async () => {
    const thread = shown, card = thread?.session.snapshot().card;
    if (!card || !thread.manual) return;
    const current = () => own(thread) && thread.session.snapshot().card === card;
    try {
      await navigator.clipboard.writeText(el('Card').value);
      if (current()) el('CopyStatus').textContent = t('能力卡已复制。');
    } catch {
      if (!current()) return;
      el('CardPanel').open = true;
      el('Card').focus(); el('Card').select();
      el('CopyStatus').textContent = t('请手动复制选中的能力卡。');
    }
  });
  dialog.addEventListener('compositionstart', () => { composing = true; });
  dialog.addEventListener('compositionend', () => { composing = false; });
  dialog.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.isComposing || composing || event.keyCode === 229) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') event.preventDefault();
    if (event.key !== 'Enter') return;
    if (event.repeat && event.target.tagName === 'BUTTON') event.preventDefault();
    if ((!event.ctrlKey && !event.metaKey) || event.altKey || event.shiftKey
      || ![el('Goal'), el('Reply')].includes(event.target)) return;
    event.preventDefault();
    if (!event.repeat) void send();
  });
  dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
  dialog.addEventListener('close', () => { if (!dialog.open) dismiss(); });
  function leave() {
    following?.stop();
    chooser?.close();
    for (const release of bindings) release();
  }
  const unsubscribe = onLanguageChange(() => { chooser?.close(); if (shown) { dismiss(); } refresh(); });
  function reflow() {
    if (!shown || !dialog.open) return;
    if (document.activeElement === el('Take')) el('Take').scrollIntoView({ block: 'nearest' });
  }
  window.addEventListener('resize', reflow);
  window.addEventListener('pagehide', leave);
  refresh();
  return Object.freeze({ refresh, canFill, openWorkload, attachField: selection => bind(selection), dispose() {
    disposed = true;
    leave(); general.dispose();
    bindings.clear();
    button.removeEventListener('click', launch);
    window.removeEventListener('pagehide', leave);
    window.removeEventListener('resize', reflow);
    unsubscribe?.();
    button.hidden = true;
    dialog.remove();
  } });
}
