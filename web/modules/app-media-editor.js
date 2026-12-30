import { t, onLanguageChange, translateMessage, asUiMessage, uiMessage } from '../i18n/index.js';
import { MEDIA_MAX_BYTES, mediaKindForName, mediaMarkup } from '../../engine/media-format.mjs';
import { loadMediaAssets, uploadMediaFile, prepareDraftMedia } from './app-doc-service.js';
import { renderMedia } from './app-media-render.js';

export function setupMediaEditor(adapter) {
  const get = (id) => document.getElementById(id);
  const button = get('docMediaInsertBtn'), dialog = get('docMediaDialog');
  const picker = get('docMediaFileInput'), importer = get('docMediaImportBtn');
  const list = get('docMediaList'), search = get('docMediaSearch'), kind = get('docMediaKind');
  const message = get('docMediaMessage'), progress = get('docMediaProgress'), progressLabel = get('docMediaProgressLabel');
  const cancel = get('docMediaAbortBtn'), close = get('docMediaCloseBtn'), more = get('docMediaMoreBtn');
  const preview = get('docMediaPreview'), surface = document.querySelector('.doc-editor-surface');
  let assets = null, limit = 60, lastInput = null, context = null, aborter = null, insertion = null;
  let previewTimer = null, previewGeneration = 0, previewSignature = '', listGeneration = 0;
  let previewAborter = null;
  let lastPreviewRequestAt = 0, previewPath = '', previewType = '';
  const fileSize = (bytes) => bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  let notice = 0;
  const status = (text, error = false) => {
    message.textContent = text;
    message.classList.toggle('is-error', error);
    return ++notice;
  };
  const inserted = text => (adapter.inserted || adapter.status)(text);
  const textInput = (node) => ['TEXTAREA', 'INPUT', 'SELECT'].includes(node?.tagName) && surface.contains(node);
  const needsField = () => context?.field && !context.input;
  const selectField = () => t('请先在可见的文本字段中选择素材插入位置。');
  // The surface also contains auxiliary controls such as find/replace fields.
  // Only the draft adapter can identify which input owns authored content;
  // its fallback source must never authorize a file import into another input.
  const editableInput = (node) => textInput(node) && adapter.getContext(node)?.input === node;
  const auxiliaryInput = (node) => textInput(node) && !editableInput(node);
  const capture = (preferredInput = null) => {
    // A file drop does not necessarily move focus from the previous block.
    if (editableInput(preferredInput)) lastInput = preferredInput;
    else if (editableInput(document.activeElement)) lastInput = document.activeElement;
    return adapter.getContext(lastInput);
  };
  const pausePreview = () => preview.querySelectorAll('audio, video').forEach((player) => player.pause());
  function showPreview(media) {
    const signature = JSON.stringify(media);
    preview.hidden = !adapter.isEditable() || media.length === 0;
    if (signature === previewSignature) return;
    previewSignature = signature;
    pausePreview();
    preview.replaceChildren();
    if (!media.length) return;
    const title = document.createElement('h3');
    title.dataset.i18n = '素材预览';
    title.textContent = t('素材预览');
    preview.appendChild(title);
    media.forEach((item) => preview.appendChild(renderMedia(item)));
  }
  function schedulePreview() {
    clearTimeout(previewTimer);
    const generation = ++previewGeneration;
    // Stop obsolete reads before waiting for the next debounce or leaving edit.
    // Preview cancellation is independent of an explicit media import/insert.
    previewAborter?.abort(); previewAborter = null;
    if (!adapter.isEditable()) { preview.hidden = true; pausePreview(); return; }
    const current = capture();
    // A template can change its path or parser before the new source arrives.
    // Stop the previous draft's players even while that load keeps editing busy.
    if (current?.path !== previewPath || current?.documentType !== previewType) {
      previewPath = current?.path; previewType = current?.documentType; showPreview([]);
    }
    if (adapter.isBusy()) return;
    // Structured keys can be escaped, and incomplete syntax may hide every
    // literal hint. Only the parser can distinguish that from removing media.
    const structured = /\.(json|ya?ml)$/i.test(current?.path || '');
    if (!current || (!structured && !/(?:asset:|\/asset-files\/|!?\[.*\]\(|\bsrc\b|媒体)/.test(current.content))) { showPreview([]); return; }
    previewTimer = setTimeout(async () => {
      const request = new AbortController();
      previewAborter = request;
      try {
        lastPreviewRequestAt = Date.now();
        const result = await prepareDraftMedia(current.content, current.path, [], current.documentType, request.signal);
        if (generation === previewGeneration && adapter.isEditable()) showPreview(result.media || []);
      } catch { /* Keep the last preview while a source is incomplete. */ }
      finally { if (previewAborter === request) previewAborter = null; }
    }, Math.max(350, 1000 - (Date.now() - lastPreviewRequestAt)));
  }
  function clearList() {
    assets = null; limit = 60;
    list.replaceChildren(); more.hidden = true;
  }
  function renderList() {
    // A read in progress or a failed read is different from an empty catalogue.
    if (!assets) return;
    const query = search.value.trim().toLocaleLowerCase();
    const selectedKind = context?.mediaReference || kind.value;
    const filtered = assets.filter((asset) => (!selectedKind || asset.kind === selectedKind) && asset.name.toLocaleLowerCase().includes(query));
    list.replaceChildren();
    for (const asset of filtered.slice(0, limit)) {
      const item = document.createElement('button');
      item.type = 'button'; item.className = 'doc-media-choice';
      item.dataset.assetId = asset.id; item.title = asset.name;
      const disabled = asset.status !== 'available' || adapter.isBusy();
      item.disabled = disabled || !!needsField();
      if (asset.kind === 'image' && asset.status === 'available') {
        const thumbnail = document.createElement('img');
        thumbnail.src = asset.url; thumbnail.loading = 'lazy'; thumbnail.alt = '';
        item.appendChild(thumbnail);
      } else {
        const thumbnail = document.createElement('span');
        thumbnail.className = 'doc-media-kind-icon'; thumbnail.textContent = asset.kind === 'audio' ? '♫' : asset.kind === 'video' ? '▶' : '▧';
        item.appendChild(thumbnail);
      }
      const label = document.createElement('span'); label.textContent = asset.name; item.appendChild(label);
      const detail = document.createElement('small');
      detail.textContent = `${t({ image: '图片', video: '视频', audio: '音频' }[asset.kind])} · ${fileSize(asset.size)}${asset.status === 'available' ? '' : t(' · 离线或缺失')}`;
      item.appendChild(detail);
      const selectable = control => dialog.open && list.contains(control) && !control.disabled && !adapter.isBusy();
      item.addEventListener('click', () => { if (selectable(item)) void insertExisting(asset); });
      if (adapter.exportAsset) {
        const card = document.createElement('div'); card.className = 'doc-media-card'; card.appendChild(item);
        const button = document.createElement('button'); button.type = 'button'; button.className = 'doc-btn doc-btn-ghost doc-asset-export';
        button.textContent = t('导出原文件'); button.dataset.assetId = asset.id;
        button.setAttribute('aria-label', t('导出原文件：{0}', asset.name));
        button.disabled = disabled;
        button.addEventListener('click', () => { if (selectable(button)) adapter.exportAsset(asset); });
        card.appendChild(button); list.appendChild(card);
      } else list.appendChild(item);
    }
    more.hidden = filtered.length <= limit;
    if (!filtered.length) {
      const empty = document.createElement('p'); empty.textContent = t('没有匹配的素材，可以从电脑导入。'); list.appendChild(empty);
    }
  }
  async function refreshList({ keepNotice = false } = {}) {
    const generation = ++listGeneration;
    clearList();
    // The catalogue and the import have separate outcomes. A late read
    // can still supply the choices without replacing the import message.
    const reading = keepNotice ? null : status(t('正在读取作品素材…'));
    try {
      const result = await loadMediaAssets();
      if (generation !== listGeneration || !dialog.open) return;
      assets = result.assets || []; renderList();
      if (reading === notice) status(needsField() ? selectField() : t`作品中有 ${assets.length} 份图片、视频和音频。`);
    } catch (error) {
      if (generation === listGeneration && dialog.open && reading === notice) status(error.message, true);
    }
  }
  function setBusy(busy) {
    adapter.setBusy(busy);
    importer.disabled = busy; close.disabled = busy; search.disabled = busy; kind.disabled = busy || !!context?.mediaReference;
    const importing = busy && !!aborter;
    picker.disabled = busy; cancel.hidden = !importing && !insertion;
    cancel.dataset.i18n = insertion ? '取消插入' : '取消导入';
    cancel.textContent = t(cancel.dataset.i18n);
    progress.hidden = !importing; progressLabel.hidden = !importing;
    list.querySelectorAll('button').forEach((item) => { item.disabled = busy || assets?.find((asset) => asset.id === item.dataset.assetId)?.status !== 'available'; });
  }
  async function insert(selected, signal) {
    const target = context;
    const checkDraft = (selection = target) => {
      if (signal?.aborted) throw new DOMException(t('已取消导入'), 'AbortError');
      const current = target && adapter.getContext(target.input);
      if (!target?.input || context !== target || !adapter.isEditable() || !current || current.path !== target.path
        || current.session !== target.session || current.epoch !== target.epoch
        || current.start !== selection.start || current.end !== selection.end || current.mediaReference !== target.mediaReference
        || current.input !== target.input || current.content !== target.content || current.documentType !== target.documentType) {
        throw new Error(t('正在编辑的文档已变化，请重新选择插入位置。'));
      }
    };
    checkDraft();
    const insertText = (range, text) => {
      // A modal makes the document inert. Hand focus back only after the
      // selection is verified, keeping the editor busy through the edit.
      dialog.close();
      try {
        checkDraft();
        adapter.insertText(range, text, checkDraft);
      } catch (error) {
        if (context === target && adapter.isEditable() && !dialog.open) dialog.showModal();
        throw error;
      }
    };
    if (target.field) {
      // A field owns the insertion point; its serializer escapes structured strings.
      if (target.mediaReference) {
        if (selected.length !== 1) throw new Error(t('此字段只能引用一份素材。'));
        if (selected[0].kind !== target.mediaReference) throw new Error(t('请选择与此字段类型一致的素材。'));
        insertText({ ...target, start: 0, end: target.input.value.length }, `asset:${selected[0].id}`);
      } else insertText(target, selected.map(mediaMarkup).join('\n'));
    } else if (/\.(json|ya?ml)$/i.test(target.path)) {
      status(t('正在准备素材引用…'));
      const result = await prepareDraftMedia(target.content, target.path, selected.map((asset) => asset.id), target.documentType, signal);
      checkDraft();
      if (!result?.content || typeof result.content !== 'string' || result.content === target.content) {
        throw new Error(t('未收到更新后的正文，草稿保持不变。'));
      }
      const edit = adapter.sourceEdit?.(result.content);
      if (edit) {
        insertText({ ...target, start: edit.start, end: edit.end }, edit.text);
        edit.accept?.();
      } else adapter.replaceSource(result.content);
      showPreview(result.media || []);
    } else {
      insertText(target, `\n\n${selected.map(mediaMarkup).join('\n\n')}\n\n`);
    }
    adapter.changed();
  }
  function releaseInsertion(request) {
    if (request !== insertion) return;
    insertion = null;
    setBusy(false);
    schedulePreview();
  }
  function cancelAction() {
    if (aborter) return aborter.abort();
    if (!insertion) return;
    // Preparing a reference is read-only. Release the dialog now even
    // when the parser cannot interrupt work it has already started.
    const request = insertion;
    request.abort();
    releaseInsertion(request);
    status(t('已取消插入。'));
  }
  async function insertExisting(asset) {
    if (adapter.isBusy()) return;
    const request = new AbortController();
    insertion = request;
    setBusy(true);
    try {
      await insert([asset], request.signal);
      if (insertion !== request) return;
      if (dialog.open) dialog.close();
      inserted(t('已插入素材，保存文档后生效。'));
    } catch (error) { if (insertion === request) status(error.message, true); }
    finally { releaseInsertion(request); }
  }
  async function importFiles(files, captured = null) {
    if (!adapter.isEditable() || adapter.isBusy() || !files.length) return;
    context = captured || context || capture();
    if (needsField()) { adapter.status(selectField()); picker.value = ''; return; }
    const invalid = files.find((file) => !mediaKindForName(file.name) || file.size > MEDIA_MAX_BYTES);
    if (invalid) {
      const text = !mediaKindForName(invalid.name) ? t`不支持 ${invalid.name} 的格式。` : t`${invalid.name} 超过 256 MB。`;
      status(text, true); adapter.status(text); picker.value = ''; return;
    }
    if (context?.mediaReference && (files.length !== 1 || mediaKindForName(files[0].name) !== context.mediaReference)) {
      const text = files.length !== 1 ? t('此字段只能引用一份素材。') : t('请选择与此字段类型一致的素材。');
      status(text, true); adapter.status(text); picker.value = ''; return;
    }
    if (context?.mediaReference) kind.value = context.mediaReference;
    const fromDraft = !dialog.open;
    if (fromDraft) { ++listGeneration; clearList(); dialog.showModal(); }
    aborter = new AbortController();
    setBusy(true);
    const imported = [];
    try {
      for (const [index, file] of files.entries()) {
        status(t`导入 ${index + 1}/${files.length}：${file.name}`);
        progress.value = 0;
        const result = await uploadMediaFile(file, { signal: aborter.signal, onProgress: (loaded, total) => {
          const percent = total ? Math.min(100, Math.round(loaded / total * 100)) : 0;
          progress.value = percent; progressLabel.textContent = `${percent}% · ${percent === 100 ? t('正在登记素材…') : fileSize(loaded)}`;
        } });
        imported.push(result.asset);
      }
      await insert(imported, aborter.signal);
      if (dialog.open) dialog.close();
      inserted(t`已插入 ${imported.length} 份素材，保存文档后生效。`);
    } catch (error) {
      const text = t('{0}{1}', error.name === 'AbortError' ? uiMessage('已取消导入。') : asUiMessage(error.message),
        imported.length ? uiMessage(' 已导入的 {0} 份素材可从作品素材列表重新选择。', imported.length) : '');
      status(text, error.name !== 'AbortError'); adapter.status(text);
      if (imported.length) {
        ++listGeneration;
        // Upload responses already confirm registration. Recovery must not wait
        // for another catalogue request or hide these files behind old filters.
        const recovered = new Map(imported.map((asset) => [asset.id, asset]));
        assets = [...recovered.values(), ...(assets || []).filter((asset) => !recovered.has(asset.id))];
        search.value = ''; kind.value = context?.mediaReference || ''; limit = 60;
        renderList();
      } else if (fromDraft && dialog.open) void refreshList({ keepNotice: true });
    } finally { aborter = null; setBusy(false); schedulePreview(); picker.value = ''; }
  }
  surface.addEventListener('focusin', (event) => {
    if (editableInput(event.target)) lastInput = event.target;
    else if (event.target.classList?.contains('doc-field-input')) lastInput = null;
  });
  surface.addEventListener('input', (event) => {
    if (!textInput(event.target) || editableInput(event.target)) schedulePreview();
  });
  surface.addEventListener('paste', (event) => {
    const files = Array.from(event.clipboardData?.files || []);
    if (!files.length || !adapter.isEditable()) return;
    if (auxiliaryInput(event.target)) return;
    event.preventDefault(); void importFiles(files, capture(event.target));
  });
  surface.addEventListener('dragover', (event) => {
    if (adapter.isEditable() && Array.from(event.dataTransfer?.types || []).includes('Files')) {
      event.preventDefault();
      const auxiliary = auxiliaryInput(event.target);
      surface.classList.toggle('is-media-drop', !auxiliary);
      if (auxiliary) event.dataTransfer.dropEffect = 'none';
    }
  });
  surface.addEventListener('dragleave', () => surface.classList.remove('is-media-drop'));
  surface.addEventListener('drop', (event) => {
    surface.classList.remove('is-media-drop');
    const files = Array.from(event.dataTransfer?.files || []);
    if (!files.length || !adapter.isEditable()) return;
    event.preventDefault();
    if (auxiliaryInput(event.target)) return;
    void importFiles(files, capture(event.target));
  });
  button.addEventListener('click', () => {
    if (!adapter.isEditable() || adapter.isBusy()) return;
    context = capture(); kind.value = context?.mediaReference || ''; kind.disabled = !!context?.mediaReference;
    importer.disabled = picker.disabled = !!needsField();
    dialog.showModal(); void refreshList();
  });
  importer.addEventListener('click', () => picker.click());
  picker.addEventListener('change', () => void importFiles(Array.from(picker.files || [])));
  cancel.addEventListener('click', cancelAction);
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', (event) => { if (adapter.isBusy()) { event.preventDefault(); cancelAction(); } });
  dialog.addEventListener('close', () => {
    // The previous dialog's queued close may arrive after it has reopened.
    if (dialog.open) return;
    ++listGeneration; context = null; clearList();
  });
  search.addEventListener('input', () => { limit = 60; renderList(); });
  kind.addEventListener('change', () => { limit = 60; renderList(); });
  more.addEventListener('click', () => { limit += 60; renderList(); });
  onLanguageChange(() => {
    if (dialog.open) renderList();
    message.textContent = translateMessage(message.textContent);
  });
  return { refresh() { button.hidden = !adapter.isEditable(); button.disabled = adapter.isBusy(); schedulePreview(); } };
}
