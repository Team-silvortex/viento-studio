import { sourceFocus } from '../../engine/editor-navigation.mjs';
import { revealSourceOffset } from './app-source-reveal.js';

// Render navigation outcomes on the current text surface. Focus can be
// handed off after the initiating dialog closes, independently of the read.
export function createEditorNavigationView(host) {
  const { document, statusElement, status, busy, show, revealSteps, position, loadingText, t } = host;
  let previous, message;
  function loading(active) {
    if (active) {
      previous = statusElement?.textContent;
      message = loadingText();
      status(message);
    } else if (statusElement?.textContent === message) {
      status(previous === message ? '' : previous);
    }
  }

  function notice(reason) {
    const message = {
      'draft-mode': '草稿来源定位需要源码模式；当前内容已保留。',
      'draft-stale': '草稿已变化，请重新预览后定位；当前内容和光标已保留。',
      'draft-unavailable': '草稿没有可精确定位的字段范围；当前内容和光标已保留。',
      'author-unavailable': '无法打开原文，请刷新目录后重试。',
      dirty: '当前文档有未保存草稿，已保留内容和光标；请保存或取消修改后再定位来源。',
      unavailable: '已打开文档，但无法精确定位来源。请刷新构建或场景预览后重试。',
    }[reason];
    status(t(message));
    return true;
  }

  function present(target, selection, diagnostic, current) {
    const { editor } = host;
    const value = editor.value, exact = selection.status === 'exact';
    const { start = 0, end = 0 } = selection;
    const reveal = () => {
      editor.setSelectionRange?.(start, end);
      revealSourceOffset(editor, value, start);
    };
    if (exact) {
      reveal();
      status(t(target.mode === 'draft' ? '已定位草稿字段：{0}' : '已定位来源字段：{0}', target.propertyPath || '/'));
    } else if (selection.status === 'source') {
      editor.setSelectionRange?.(0, 0);
      status(t('已打开原文「{0}」。', target.sourcePath));
    } else if (selection.status === 'stale') status(t('原文已变化，已打开当前文档；请刷新构建或场景预览后重新定位。'));
    else if (selection.status === 'approximate') status(t('该字段没有独立的原文位置，已打开来源文档，未选择近似范围。'));
    else status(t('已打开文档，但无法精确定位来源。请刷新构建或场景预览后重试。'));
    if (diagnostic) show(diagnostic);
    return { focus: sourceFocus({
      current: () => current() && host.editor === editor && editor.value === value,
      blocked: () => busy() || document.querySelector?.('dialog[open]'),
      focus: () => editor.focus({ preventScroll: true }),
      reveal() {
        reveal();
        editor.scrollIntoView?.({ block: 'nearest' });
        if (diagnostic) revealSteps();
        position();
      },
    }) };
  }

  return Object.freeze({ loading, notice, present });
}
