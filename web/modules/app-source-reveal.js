// Read-only viewport adaptation shared by line navigation and verified source
// locations. Full text is measured: cutting a word at the target changes wrap.
function measureSourceOffset(textarea, text, offset, includeSelection = false) {
  if (!textarea || typeof text !== 'string' || text.length > 4 * 1024 * 1024
    || textarea.value !== text || !Number.isSafeInteger(offset) || offset < 0 || offset > text.length) return false;
  const document = textarea.ownerDocument, view = document?.defaultView;
  if (!view?.getComputedStyle || !document.createRange || !textarea.clientWidth || !textarea.clientHeight) return false;
  const computed = view.getComputedStyle(textarea), mirror = document.createElement('div');
  try {
    const style = mirror.style;
    for (const name of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontStretch', 'fontVariant',
      'fontFeatureSettings', 'fontVariationSettings', 'lineHeight', 'letterSpacing', 'wordSpacing',
      'textIndent', 'textTransform', 'textRendering', 'direction', 'tabSize', 'whiteSpace',
      'wordBreak', 'overflowWrap', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft']) style[name] = computed[name];
    Object.assign(style, { position: 'absolute', left: '-100000px', top: '0', visibility: 'hidden',
      pointerEvents: 'none', margin: '0', border: '0', boxSizing: 'border-box', width: `${textarea.clientWidth}px`,
      height: 'auto', minHeight: '0', maxHeight: 'none', overflow: 'visible' });
    if (textarea.wrap === 'off') style.whiteSpace = 'pre';
    // Language also affects fallback fonts and wrapping. Preserve an explicit
    // unknown author language (lang="") instead of inheriting the UI locale.
    const language = textarea.closest?.('[lang]')?.getAttribute?.('lang');
    if (typeof language === 'string') mirror.setAttribute('lang', language);
    mirror.setAttribute('aria-hidden', 'true');
    // A trailing zero-width character gives an empty final logical line a box.
    mirror.textContent = text + '\u200b'; document.body.append(mirror);
    const range = document.createRange();
    range.setStart(mirror.firstChild, offset);
    range.setEnd(mirror.firstChild, offset + (text.codePointAt(offset) > 0xffff ? 2 : 1));
    const row = range.getBoundingClientRect(), box = mirror.getBoundingClientRect();
    const top = row.top - box.top, left = row.left - box.left;
    if (![top, left, row.height].every(Number.isFinite) || row.height <= 0 || textarea.value !== text) return false;
    const caret = { top, left, height: row.height };
    if (includeSelection && textarea.selectionStart < textarea.selectionEnd) {
      range.setStart(mirror.firstChild, textarea.selectionStart);
      range.setEnd(mirror.firstChild, textarea.selectionEnd);
      const bounds = range.getBoundingClientRect();
      const first = Math.min(top, bounds.top - box.top);
      const height = Math.max(top + row.height, bounds.top - box.top + bounds.height) - first;
      if (Number.isFinite(first + height) && height > row.height) caret.selection = { top: first, height };
    }
    return textarea.value === text && caret;
  } catch { return false; }
  finally { mirror.remove(); }
}

export function revealSourceOffset(textarea, text, offset) {
  const row = measureSourceOffset(textarea, text, offset);
  if (!row) return false;
  textarea.scrollTop = Math.max(0, row.top - (textarea.clientHeight - row.height) / 2);
  textarea.scrollLeft = textarea.wrap === 'off' ? Math.max(0, row.left - textarea.clientWidth / 2) : 0;
  return true;
}

// A paragraph grows inside its list. Source and Fields scroll inside the
// textarea itself. In both cases the outer writing pane can clip a line
// after labels wrap or a status notice grows above the bottom edge.
export function revealWritingCaret(editor, scroller = editor, footer) {
  const document = editor?.ownerDocument;
  if (!document || document.activeElement !== editor || !scroller.contains(editor) || !editor.clientHeight) return;
  const text = editor.value;
  const offset = editor.selectionDirection === 'backward' ? editor.selectionStart : editor.selectionEnd;
  const css = document.defaultView.getComputedStyle(editor);
  const height = parseFloat(css.lineHeight);
  // A wrapped textarea and a measuring div can differ by one line. Use
  // the actual last line when the control overflows or grows with its text.
  const collapsed = editor.selectionStart === editor.selectionEnd;
  const tail = editor.selectionEnd === text.length && (scroller !== editor || editor.scrollHeight > editor.clientHeight)
    ? (scroller !== editor ? editor.clientHeight : editor.scrollHeight) - parseFloat(css.paddingBottom) : null;
  const caret = collapsed && offset === 0 ? { top: parseFloat(css.paddingTop), height }
    : collapsed && tail !== null ? { top: tail - height, height }
      : measureSourceOffset(editor, text, offset, true);
  if (!caret || document.activeElement !== editor || !Number.isFinite(caret.top + caret.height)) return;
  if (!collapsed && Number.isFinite(tail)) {
    const top = Math.min(caret.selection?.top ?? caret.top, tail - height);
    caret.selection = { top, height: tail - top };
    if (offset === text.length) Object.assign(caret, { top: tail - height, height });
  }
  const frame = scroller.closest('.content-frame');
  const fields = editor.classList?.contains('doc-field-input') && editor.closest('.doc-field-editor');
  for (const pane of [scroller, fields, frame]) {
    if (!pane?.clientHeight || pane.scrollHeight <= pane.clientHeight) continue;
    const edge = pane.getBoundingClientRect().top + pane.clientTop;
    const bar = pane === fields && pane.querySelector('.doc-field-toolbar');
    const start = bar ? Math.max(edge, bar.getBoundingClientRect().bottom) : edge;
    const end = pane === frame && footer?.clientHeight
      ? Math.min(edge + pane.clientHeight, footer.getBoundingClientRect().top)
      : edge + pane.clientHeight;
    if (end <= start) continue;
    // A single word can straddle two lines. Keep it together when it fits,
    // falling back to the active end for a selection taller than the pane.
    const row = caret.selection?.height <= end - start ? caret.selection : caret;
    const top = editor.getBoundingClientRect().top + editor.clientTop + row.top - editor.scrollTop;
    const margin = Math.min(6, Math.max(0, (end - start - row.height) / 2));
    if (top < start + margin) pane.scrollTop += top - start - margin;
    else if (top + row.height > end - margin) pane.scrollTop += top + row.height - end + margin;
  }
}
