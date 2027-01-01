import { createSceneSource } from '../../engine/editor-scene-source.mjs';
import { createSceneNavigation } from '../../engine/editor-scene-navigation.mjs';
import { createSceneOperations } from '../../engine/editor-scene-operations.mjs';
import { createSceneFieldVisit, createProjectionFieldVisit } from '../../engine/editor-scene-field.mjs';

const messages = {
  behavior: ['行为修改已应用到原文草稿；尚未保存。', '行为修改已应用；文本与已保存版本一致。'],
  audio: ['声音修改已应用到原文草稿；尚未保存。', '声音修改已应用；文本与已保存版本一致。'],
  animation: ['动画修改已应用到原文草稿；尚未保存。', '动画修改已应用；文本与已保存版本一致。'],
  physics: ['物理修改已应用到原文草稿；尚未保存。', '物理修改已应用；文本与已保存版本一致。'],
  layout: ['布局已应用到文本草稿；尚未保存。', '布局已应用；文本与已保存版本一致。'],
  instance: ['实例覆盖已应用到原文草稿；尚未保存。', '实例覆盖已应用；文本与已保存版本一致。'],
  positions: ['批次布局已应用到原文草稿；尚未保存。', '批次布局已应用；文本与已保存版本一致。'],
  fragment: ['共享片段已应用到原文草稿；尚未保存。', '共享片段已应用；文本与已保存版本一致。'],
  placement: ['整组偏移已应用到原文草稿；尚未保存。', '整组偏移已应用；文本与已保存版本一致。'],
  structure: ['片段结构已应用到原文草稿；尚未保存。', '片段结构已应用；文本与已保存版本一致。'],
  placements: ['放置结构已应用到原文草稿；尚未保存。', '放置结构已应用；文本与已保存版本一致。'],
  groups: ['组织分组已应用到原文草稿；尚未保存。', '组织分组已应用；文本与已保存版本一致。'],
  definitions: ['片段定义已应用到原文草稿；尚未保存。', '片段定义已应用；文本与已保存版本一致。'],
  transform: ['3D变换已应用到原文草稿；尚未保存。', '3D变换已应用；文本与已保存版本一致。'],
  objects: ['3D对象操作已应用到原文草稿；尚未保存。', '3D对象操作已应用；文本与已保存版本一致。'],
  environment: ['3D环境修改已应用到原文草稿；尚未保存。', '3D环境修改已应用；文本与已保存版本一致。'],
  properties: ['3D属性修改已应用到原文草稿；尚未保存。', '3D属性修改已应用；文本与已保存版本一致。'],
  translation: ['3D整体移动已应用到原文草稿；尚未保存。', '3D整体移动已应用；文本与已保存版本一致。'],
  alignment: ['3D位置对齐已应用到原文草稿；尚未保存。', '3D位置对齐已应用；文本与已保存版本一致。'],
  distribution: ['3D等距分布已应用到原文草稿；尚未保存。', '3D等距分布已应用；文本与已保存版本一致。'],
  copy: ['3D批量复制已应用到原文草稿；尚未保存。', '3D批量复制已应用；文本与已保存版本一致。'],
  removal: ['3D批量移除已应用到原文草稿；尚未保存。', '3D批量移除已应用；文本与已保存版本一致。'],
};

// One surface for all in-memory source edits. Textarea offsets are measured
// in the displayed value, which may use LF for a CRLF document.
export function createEditorScene(host) {
  const { document, style, status, t, readEditor, digest, sourceTasks, preparers } = host;
  const source = createSceneSource({ readEditor, digest });
  const blocked = () => Boolean(document?.querySelector?.('dialog[open]'));
  const focus = () => { if (!blocked()) host.editor.focus({ preventScroll: true }); };

  function selection() {
    const { editor } = host;
    return { start: editor.selectionStart, end: editor.selectionEnd, top: editor.scrollTop, left: editor.scrollLeft };
  }

  function replace(content, saved) {
    host.replace(content);
    if (saved) {
      const { editor } = host;
      const { start, end, top, left } = saved;
      const length = editor.value.length;
      if (Number.isInteger(start) && Number.isInteger(end)) {
        editor.setSelectionRange?.(Math.min(start, length), Math.min(end, length));
      }
      editor.scrollTop = top;
      editor.scrollLeft = left;
    }
    host.refresh();
  }

  function writeDraft(kind, content) {
    replace(content, selection());
    status(t(messages[kind][readEditor().dirty ? 0 : 1]));
  }

  function prepareFieldEdit(content, owner) {
    const input = host.editor, edit = host.sourceEdit(content);
    if (!edit || !input || input.disabled || input.readOnly) return null;
    return current => {
      const check = () => {
        if (blocked() || input !== host.editor || !current()) throw new Error('The active source changed.');
      };
      let applied = false;
      try {
        check();
        host.insert({ input, start: edit.start, end: edit.end }, edit.text, check);
        edit.accept?.();
        host.refresh();
        const active = source.capture(owner.sourcePath);
        applied = active?.document === owner.document && active.loadToken === owner.loadToken && active.dirty && active.content === content;
      } catch { /* A native edit may already have run. Keep the result and never retry. */ }
      const active = readEditor();
      if (active.document === owner.document && active.loadToken === owner.loadToken) {
        status(t(applied ? '实例字段已应用到原文草稿，可撤销，尚未保存。' : '无法完成实例字段编辑，请核对原文草稿。'));
      }
      return applied;
    };
  }

  const locateScene3DSource = createSceneNavigation(source, {
    value: () => host.editor?.value, claim: host.claim, blocked, focus,
    selection({ start, end }, row) {
      const { editor } = host;
      const lineHeight = Number.parseFloat(style?.(editor)?.lineHeight) || 20;
      const scroll = Math.max(0, row * lineHeight - (editor.clientHeight || 0) / 2);
      return () => {
        editor.setSelectionRange?.(start, end);
        editor.scrollTop = scroll;
      };
    },
    scroll: () => host.editor.scrollIntoView?.({ block: 'nearest' }),
    located: path => status(t('已定位草稿字段：{0}', path)),
  });

  const fieldPorts = { source, digest, token: host.token, open: host.openAuthorSource, prepare: prepareFieldEdit };
  return {
    selection, replace, writeDraft, focus,
    sceneFieldVisit: input => createSceneFieldVisit(input, fieldPorts),
    projectionFieldVisit: (input, options) => createProjectionFieldVisit(input, { ...fieldPorts, readSource: host.readSource }, options),
    scene3DSourceContext: source.scene3DSourceContext,
    getScene3DSourceSnapshot: source.getScene3DSourceSnapshot,
    locateScene3DSource,
    scene3DTransformSourceContext: source.scene3DTransformSourceContext,
    getScene3DTransformSourceSnapshot: source.getScene3DTransformSourceSnapshot,
    ...createSceneOperations({ source, digest, sourceTasks, preparers, writeDraft, focus }),
  };
}
