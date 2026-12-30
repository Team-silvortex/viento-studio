import { documentBody } from '../../engine/document-presentation.mjs';
import { displayCategory, usesVientoDisplay } from '../../engine/document-catalog.mjs';
import { sourceFileName } from '../../engine/source-path.mjs';

// The view receives a lookup and a selection request. It never opens a
// source, writes a document or decides whether an editor can be closed.
export function createDocumentView({ document, elements, workspace, getDocByPath, selectDoc, catalog, t,
  labels: CATEGORY_LABELS, tags: CATEGORY_TAG, text: APP_RUNTIME_TEXTS, draw, report }) {
  const { titleEl, subtitleEl, metaEl, sectionEl, galleryEl, contentEl, typeChipEl, groupChipEl, pathChipEl } = elements;
  const LIST_UI_TEXT = APP_RUNTIME_TEXTS.list;
  // A newly created row is made from the confirmed text itself. Its
  // fallback cards still describe the file even before the first rebuild.
  const staleCatalog = doc => typeof doc._sourceRenderedText === 'string'
    && (doc.content !== doc._sourceRenderedText || Boolean(doc.layout || doc.blocks?.length));
  let displayed = null, revision, source;

  function documentLinkButton(reference, className = 'document-link') {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.dataset.ownedPath = reference.path;
    button.textContent = reference.slot ? `${reference.slot} · ${reference.title}` : reference.title;
    button.title = reference.title;
    button.addEventListener('click', () => selectDoc(reference.path));
    return button;
  }

  function renderDocumentNavigation(doc) {
    const owners = catalog().owners(doc), children = catalog().children(doc);
    const parent = owners.length ? getDocByPath(owners[0].path) : doc;
    if (!owners.length && !children.length) return;
    const navigation = document.createElement('nav');
    navigation.className = 'document-navigation';
    navigation.setAttribute('aria-label', t('档案与附属内容'));
    for (const owner of owners) {
      const button = documentLinkButton({ ...owner, title: t`返回 ${owner.title}`, slot: '' });
      navigation.appendChild(button);
    }
    if (parent) {
      const main = documentLinkButton({ path: parent.path, title: t('基本档案') });
      main.classList.toggle('is-active', parent.path === doc.path);
      main.setAttribute('aria-current', parent.path === doc.path ? 'page' : 'false');
      navigation.appendChild(main);
      for (const child of catalog().children(parent)) {
        const button = documentLinkButton(child);
        button.classList.toggle('is-active', child.path === doc.path);
        button.setAttribute('aria-current', child.path === doc.path ? 'page' : 'false');
        navigation.appendChild(button);
      }
    }
    // A child can own further content, so every level remains reachable.
    if (parent !== doc) {
      for (const child of children) navigation.appendChild(documentLinkButton(child));
    }
    return navigation;
  }

  function owned(doc) {
    const direct = catalog().children(doc);
    if (!direct.length) return null;
    const root = document.createElement('div');
    root.className = 'doc-owned-list';
    const visited = new Set([doc.path]);
    const stack = [{ node: root, children: direct }];
    while (stack.length) {
      const { node, children } = stack.pop();
      for (const child of children) {
        const row = getDocByPath(child.path);
        if (!row || visited.has(row.path)) continue;
        visited.add(row.path);
        node.appendChild(documentLinkButton(child, 'doc-owned-item'));
        const descendants = catalog().children(row);
        if (descendants.length) {
          const branch = document.createElement('div');
          branch.className = 'doc-owned-list';
          node.appendChild(branch);
          stack.push({ node: branch, children: descendants });
        }
      }
    }
    return root.childElementCount ? root : null;
  }

  function renderGallery(images, fallbackLabel = APP_RUNTIME_TEXTS.heroSkill.mediaFallbackLabel) {
    if (!galleryEl) {
      return;
    }
    galleryEl.innerHTML = '';
    if (!images || images.length === 0) {
      return;
    }

    for (const url of images) {
      const img = document.createElement('img');
      img.loading = 'lazy';
      img.alt = url;
      draw.image(img, [url], fallbackLabel);
      galleryEl.appendChild(img);
    }
  }

  function renderMeta(doc) {
    metaEl.innerHTML = '';
    const category = displayCategory(doc, workspace());
    titleEl.textContent = staleCatalog(doc) ? sourceFileName(doc.sourcePath || doc.path || '') : doc.meta?.title || doc.title || doc.name;

    if (typeChipEl) {
      typeChipEl.textContent = `${APP_RUNTIME_TEXTS.listMeta.typeLabelPrefix}${CATEGORY_LABELS[category] || category || APP_RUNTIME_TEXTS.list.otherFallback}`;
      typeChipEl.className = `doc-chip ${CATEGORY_TAG[category] || 'other'}`;
    }

    if (groupChipEl) {
      if (doc.group) {
        groupChipEl.textContent = `${LIST_UI_TEXT.status.groupChipPrefix}：${doc.group}`;
        groupChipEl.hidden = false;
      } else {
        groupChipEl.textContent = '';
        groupChipEl.hidden = true;
      }
    }

    if (pathChipEl) {
      pathChipEl.textContent = `${LIST_UI_TEXT.status.pathChipPrefix}：${doc.path || '-'}`;
    }

    if (subtitleEl) {
      const sourceCategory = CATEGORY_LABELS[category] || category || APP_RUNTIME_TEXTS.list.otherFallback;
      const parts = [sourceCategory];
      if (doc.group) {
        parts.push(doc.group);
      }
      parts.push(doc.type || 'txt');
      subtitleEl.textContent = parts.join(' · ');
    }

    const tags = document.createElement('div');
    const tag = document.createElement('span');
    tag.className = `hero-tag ${CATEGORY_TAG[category] || 'other'}`;
    tag.textContent = `${APP_RUNTIME_TEXTS.listMeta.typeLabelPrefix}${CATEGORY_LABELS[category] || category || APP_RUNTIME_TEXTS.list.otherFallback}`;
    tags.appendChild(tag);
    metaEl.appendChild(tags);

    if (staleCatalog(doc)) {
      const notice = document.createElement('span');
      notice.textContent = doc._sourceRenderedText.trim()
        ? t('正在显示最近读取的原文。在编辑模式下选择“刷新预览”可更新卡片。')
        : t('最近读取的原文为空。在编辑模式下选择“刷新预览”可更新卡片。');
      tags.appendChild(notice);
      return;
    }
    const baseCards = draw.metadata(doc);
    let metadataTarget = metaEl;
    if (doc.layout?.schemaVersion === 'viento-layout-v1') {
      const details = document.createElement('details');
      details.className = 'document-file-details';
      const summary = document.createElement('summary');
      summary.textContent = t('文件信息');
      details.appendChild(summary);
      metaEl.appendChild(details);
      metadataTarget = details;
    }
    for (const card of baseCards) {
      metadataTarget.appendChild(card);
    }
  }

  function content(doc) {
    if (!contentEl || !doc) return;
    try {
      const body = documentBody(doc);
      contentEl.replaceChildren();
      if (body.kind === 'source') contentEl.textContent = body.text;
      if (body.kind === 'blocks') {
        const fragment = draw.blocks(body.blocks, body.options);
        if (fragment) contentEl.appendChild(fragment);
      }
      if (body.kind === 'plain') contentEl.textContent = body.paragraphs.filter(draw.visible).join('\n\n');
      const empty = !contentEl.childElementCount && !contentEl.textContent.trim();
      contentEl.classList.toggle('is-empty', empty);
      contentEl.style.display = empty ? 'none' : '';
    } catch (error) {
      failure(error, 'contentRender');
      return false;
    }
    return true;
  }

  function failure(error, context = 'docSwitchRender') {
    displayed = null;
    const detail = report(APP_RUNTIME_TEXTS.runtimeContext[context], error);
    if (contentEl) {
      contentEl.classList.remove('is-empty');
      contentEl.style.display = '';
      const label = context === 'contentRender' ? LIST_UI_TEXT.labels.pathSuffixError : LIST_UI_TEXT.labels.genericRenderFailed;
      contentEl.textContent = label + '：' + detail;
    }
  }

  function show(doc) {
    const legacy = usesVientoDisplay(doc, workspace());
    // An older index cannot describe a newer file. Keep navigation available
    // but never present its cards or images alongside the new source.
    const raw = staleCatalog(doc);
    if (raw) elements.bannerEl?.replaceChildren();
    else draw.banner(doc, legacy);
    renderMeta(doc);
    sectionEl.replaceChildren();
    sectionEl.classList.toggle('document-layout', doc.layout?.schemaVersion === 'viento-layout-v1');
    const navigation = renderDocumentNavigation(doc);
    if (navigation) sectionEl.appendChild(navigation);
    if (!raw) {
      for (const card of draw.cards(doc, legacy)) if (card) sectionEl.appendChild(card);
    }
    renderGallery(raw ? [] : draw.images(doc, legacy), doc.meta?.title || doc.title || doc.name || doc.path);
    if (content(doc) === false) return;
    displayed = doc;
    revision = doc._sourceVersion;
    source = doc._sourceRenderedText;
  }

  function relabel(doc) {
    if (!staleCatalog(doc)) draw.labels(doc, usesVientoDisplay(doc, workspace()));
    const open = metaEl?.querySelector('.document-file-details')?.open;
    renderMeta(doc);
    const details = metaEl?.querySelector('.document-file-details');
    if (details && open !== undefined) details.open = open;
    const navigation = renderDocumentNavigation(doc);
    const previous = sectionEl?.querySelector('.document-navigation');
    if (previous && navigation) previous.replaceWith(navigation);
    else if (navigation) sectionEl?.prepend(navigation);
    else previous?.remove();
  }

  function reset(clear = false) {
    displayed = null;
    source = revision = undefined;
    if (!clear) return;
    for (const element of [elements.bannerEl, titleEl, subtitleEl, metaEl, sectionEl, galleryEl,
      contentEl, typeChipEl, groupChipEl, pathChipEl]) element?.replaceChildren();
    if (contentEl) contentEl.style.display = '';
  }

  return {
    show, reset, relabel, content, failure, owned, metadata: renderMeta, gallery: renderGallery,
    // A first background read supplies a write revision. It does not
    // change the rendered catalog or justify closing the reader's details.
    current: doc => doc === displayed && source === doc._sourceRenderedText
      && (source === undefined || revision === doc._sourceVersion),
  };
}
