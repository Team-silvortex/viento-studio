import test from 'node:test';
import assert from 'node:assert/strict';
import { revealWritingCaret, revealSourceOffset } from '../../web/modules/app-source-reveal.js';

function fixture(text = '第一行\nlong_unbroken_word_ending_here\n😀tail\n') {
  let value = text, removed = 0, creates = 0, fail = '', duringMeasure = () => {};
  const mirrors = [], ranges = [], computed = { fontFamily: 'monospace', fontSize: '15px', fontWeight: '400', fontStyle: 'normal',
    fontStretch: 'normal', fontVariant: 'normal', fontFeatureSettings: 'normal', fontVariationSettings: 'normal',
    lineHeight: '28.5px', letterSpacing: '0.4px', wordSpacing: '1px', textIndent: '0px', textTransform: 'none',
    textRendering: 'auto', direction: 'ltr', tabSize: '4', whiteSpace: 'pre-wrap', wordBreak: 'normal',
    overflowWrap: 'break-word', paddingTop: '24px', paddingRight: '30px', paddingBottom: '24px', paddingLeft: '30px' };
  let row = { top: 800, left: 640, height: 24 };
  const document = {
    defaultView: { getComputedStyle: () => computed },
    createElement(tag) {
      creates++; assert.equal(tag, 'div');
      const element = { style: {}, attributes: {}, text: '', firstChild: null,
        setAttribute(name, content) { this.attributes[name] = content; },
        set textContent(content) { this.text = content; this.firstChild = { data: content }; },
        set innerHTML(_) { throw Error('must never parse source as markup'); },
        getBoundingClientRect() { if (fail === 'mirror') throw Error('no layout'); return { top: 100, left: 20 }; },
        remove() { removed++; const index = mirrors.indexOf(this); if (index >= 0) mirrors.splice(index, 1); } };
      return element;
    },
    body: { append(element) { mirrors.push(element); if (fail === 'append') throw Error('append failed'); } },
    createRange() {
      if (fail === 'range') throw Error('range failed');
      const range = { start: null, end: null,
        setStart(node, offset) { this.start = { node, offset }; },
        setEnd(node, offset) { this.end = { node, offset }; },
        getBoundingClientRect() { duringMeasure(); if (fail === 'measure') throw Error('measurement failed'); return row; } };
      ranges.push(range); return range;
    },
  };
  const textarea = { ownerDocument: document, clientWidth: 320, clientHeight: 200, wrap: 'soft', readOnly: false,
    selectionStart: 2, selectionEnd: 7, selectionDirection: 'backward', scrollTop: 17, scrollLeft: 9,
    get value() { return value; }, set value(_) { throw Error('navigation cannot rewrite source'); },
    focus() { throw Error('measurement cannot change focus'); }, setSelectionRange() { throw Error('measurement cannot change selection'); },
    dispatchEvent() { throw Error('measurement cannot dispatch input'); } };
  return { textarea, document, computed, mirrors, ranges, text, removed: () => removed, creates: () => creates,
    setValue: content => { value = content; }, setRow: next => { row = next; }, fail: step => { fail = step; },
    duringMeasure: callback => { duringMeasure = callback; } };
}

function blockFixture() {
  const h = fixture(), { document, textarea } = h;
  document.activeElement = textarea;
  const frame = { scrollTop: 0, clientHeight: 100, clientTop: 0, scrollHeight: 280,
    getBoundingClientRect: () => ({ top: 40 }) };
  const list = { scrollTop: 0, clientHeight: 120, clientTop: 0, scrollHeight: 1500,
    getBoundingClientRect: () => ({ top: 100 - frame.scrollTop }),
    contains: editor => editor === textarea, closest: name => name === '.content-frame' ? frame : null };
  Object.assign(textarea, { scrollTop: 0, clientHeight: 982, clientTop: 1,
    getBoundingClientRect: () => ({ top: 105 - frame.scrollTop - list.scrollTop }) });
  return { ...h, list, frame, reveal: () => revealWritingCaret(textarea, list) };
}

test('a wrapped field reveals its backward selection inside the control and above the current footer', () => {
  const h = blockFixture(), { textarea, frame } = h;
  const footer = { clientHeight: 38, getBoundingClientRect: () => ({ top: 102 }) };
  Object.assign(textarea, { clientHeight: 76, scrollHeight: 824,
    contains: control => control === textarea, closest: () => frame });
  revealWritingCaret(textarea, textarea, footer);
  assert.equal(h.ranges[0].start.offset, 2);
  assert.equal(textarea.scrollTop, 654);
  const rowBottom = textarea.getBoundingClientRect().top + 1 + (800 - 100) + 24 - textarea.scrollTop;
  assert.equal(rowBottom, 96);
  assert.equal(frame.scrollTop, 80);
  assert.deepEqual([textarea.selectionStart, textarea.selectionEnd, textarea.selectionDirection], [2, 7, 'backward']);
});

test('an overflowing textarea uses the real last line when the mirror wraps one line earlier', () => {
  for (const direction of ['forward', 'backward']) {
    const h = blockFixture(), { textarea } = h;
    Object.assign(textarea, { clientHeight: 90, scrollHeight: 780, selectionEnd: h.text.length,
      selectionStart: h.text.length - 2, selectionDirection: direction,
      contains: input => input === textarea, closest: () => null });
    revealWritingCaret(textarea);
    const end = textarea.scrollHeight - parseFloat(h.computed.paddingBottom) - textarea.scrollTop;
    assert.equal(end, textarea.clientHeight - 6);
    assert.ok(700 - textarea.scrollTop >= 0, 'the previous line is still visible');
    textarea.selectionStart = textarea.selectionEnd;
    textarea.scrollTop = 0;
    revealWritingCaret(textarea);
    assert.equal(h.creates(), 1, 'no second mirror needed for a collapsed end');
    assert.equal(textarea.scrollTop, 672);
  }
});

test('a translated sticky toolbar reserves the top of the field scroller', () => {
  const h = blockFixture(), { textarea } = h;
  const fields = { clientHeight: 180, clientTop: 0, scrollHeight: 600, scrollTop: 130,
    getBoundingClientRect: () => ({ top: 80 }),
    querySelector: () => ({ getBoundingClientRect: () => ({ bottom: 180 }) }) };
  Object.assign(textarea, { clientHeight: 140, scrollHeight: 824, selectionStart: 0, selectionEnd: 0,
    classList: { contains: name => name === 'doc-field-input' }, contains: input => input === textarea,
    closest: selector => selector === '.doc-field-editor' ? fields : null,
    getBoundingClientRect: () => ({ top: 210 - fields.scrollTop }) });
  revealWritingCaret(textarea);
  assert.equal(textarea.getBoundingClientRect().top + 1 + 24, 186);
  assert.equal(h.creates(), 0);
});

test('a word split by wrapping stays together if it fits, otherwise its active end takes priority', () => {
  for (const [height, expectedTop] of [[52, 644], [260, 616]]) {
    const h = blockFixture();
    h.duringMeasure(() => h.setRow({ top: 800, left: 70, height: h.ranges[0].end.offset === 7 ? height : 24 }));
    h.reveal();
    assert.equal(h.list.scrollTop, expectedTop, 'selection height ' + height);
    assert.equal(h.frame.scrollTop, 80);
    assert.equal(h.creates(), 1);
    assert.deepEqual([h.textarea.selectionStart, h.textarea.selectionEnd, h.textarea.selectionDirection], [2, 7, 'backward']);
  }
});

test('a backward block selection reveals its active end in both scroll containers without changing the selection', () => {
  const h = blockFixture();
  h.reveal();
  assert.equal(h.ranges[0].start.offset, 2);
  const rowBottom = h.textarea.getBoundingClientRect().top + 1 + (800 - 100) + 24;
  assert.equal(rowBottom, 134);
  assert.equal(h.list.scrollTop, 616);
  assert.equal(h.frame.scrollTop, 80);
  h.reveal();
  assert.deepEqual([h.list.scrollTop, h.frame.scrollTop, h.textarea.scrollTop], [616, 80, 0]);
  assert.deepEqual([h.textarea.selectionStart, h.textarea.selectionEnd, h.textarea.selectionDirection], [2, 7, 'backward']);
  assert.equal(h.removed(), 2);
});

test('a stale block, lost focus or a failed measurement leaves the reading position alone', () => {
  for (const phase of ['detached', 'inactive', 'hidden', 'measure', 'focus moved']) {
    const h = blockFixture();
    if (phase === 'detached') h.list.contains = () => false;
    if (phase === 'inactive') h.document.activeElement = null;
    if (phase === 'hidden') h.textarea.clientHeight = 0;
    if (phase === 'measure') h.fail('measure');
    if (phase === 'focus moved') h.duringMeasure(() => { h.document.activeElement = null; });
    h.reveal();
    assert.deepEqual([h.list.scrollTop, h.frame.scrollTop, h.mirrors.length], [0, 0, 0], phase);
  }
});

test('appending or returning to the first line of a long block avoids copying the whole text into a mirror', () => {
  const h = blockFixture();
  h.textarea.selectionStart = h.textarea.selectionEnd = h.text.length;
  h.reveal();
  assert.ok(h.list.scrollTop > 0 && h.frame.scrollTop > 0);
  h.textarea.selectionStart = h.textarea.selectionEnd = 0;
  h.reveal();
  const first = h.textarea.getBoundingClientRect().top + 1 + 24;
  assert.ok(first >= h.list.getBoundingClientRect().top && first >= 40 && first < 140);
  assert.equal(h.creates(), 0);
});

test('viewport reveal measures full text at a midword offset with the exact textarea width and wrapping styles', () => {
  const h = fixture(), offset = h.text.indexOf('unbroken') + 4; let mirror;
  h.duringMeasure(() => { mirror = h.mirrors[0]; });
  assert.equal(revealSourceOffset(h.textarea, h.text, offset), true);
  assert.equal(mirror.text, h.text + '\u200b', 'the word suffix must stay present to preserve real wrap');
  assert.deepEqual(h.ranges[0].start, { node: mirror.firstChild, offset });
  assert.deepEqual(h.ranges[0].end, { node: mirror.firstChild, offset: offset + 1 });
  for (const [key, expected] of Object.entries(h.computed)) assert.equal(mirror.style[key], expected, key);
  assert.equal(mirror.style.width, '320px'); assert.equal(mirror.style.boxSizing, 'border-box');
  assert.equal(mirror.style.visibility, 'hidden'); assert.equal(mirror.attributes['aria-hidden'], 'true');
  assert.equal(h.textarea.scrollTop, 612); assert.equal(h.textarea.scrollLeft, 0);
  assert.equal(h.removed(), 1); assert.equal(h.mirrors.length, 0);
});

test('EOF including an empty final logical line measures the appended marker and emoji measures a whole code point', () => {
  for (const text of ['', 'one', 'one\n', '\ufeff\n']) {
    const h = fixture(text);
    assert.equal(revealSourceOffset(h.textarea, text, text.length), true);
    assert.equal(h.ranges[0].start.offset, text.length); assert.equal(h.ranges[0].end.offset, text.length + 1);
    assert.equal(h.removed(), 1);
  }
  const h = fixture(), emoji = h.text.indexOf('😀');
  assert.equal(revealSourceOffset(h.textarea, h.text, emoji), true);
  assert.equal(h.ranges[0].start.offset, emoji); assert.equal(h.ranges[0].end.offset, emoji + 2);
});

test('unwrapped source reveals horizontal position while preserving the source and native selection', () => {
  const h = fixture(); h.textarea.wrap = 'off'; h.textarea.readOnly = true; let whiteSpace;
  h.duringMeasure(() => { whiteSpace = h.mirrors[0].style.whiteSpace; });
  assert.equal(revealSourceOffset(h.textarea, h.text, 6), true);
  assert.equal(whiteSpace, 'pre'); assert.equal(h.textarea.scrollLeft, 460); assert.equal(h.textarea.scrollTop, 612);
  assert.equal(h.textarea.value, h.text);
  assert.deepEqual([h.textarea.selectionStart, h.textarea.selectionEnd, h.textarea.selectionDirection], [2, 7, 'backward']);
});

test('invalid stale or unsupported inputs return without constructing a mirror or moving the viewport', () => {
  for (const change of ['stale', 'negative', 'decimal', 'past-end', 'string-offset', 'non-text', 'oversize', 'zero-width', 'zero-height', 'no-range', 'no-style']) {
    const h = fixture(); let text = h.text, offset = 0;
    if (change === 'stale') h.setValue('different source');
    if (change === 'negative') offset = -1;
    if (change === 'decimal') offset = 0.5;
    if (change === 'past-end') offset = text.length + 1;
    if (change === 'string-offset') offset = '0';
    if (change === 'non-text') text = {};
    if (change === 'oversize') { text = 'x'.repeat(4 * 1024 * 1024 + 1); h.setValue(text); }
    if (change === 'zero-width') h.textarea.clientWidth = 0;
    if (change === 'zero-height') h.textarea.clientHeight = 0;
    if (change === 'no-range') delete h.document.createRange;
    if (change === 'no-style') delete h.document.defaultView.getComputedStyle;
    assert.equal(revealSourceOffset(h.textarea, text, offset), false, change);
    assert.equal(h.creates(), 0); assert.equal(h.textarea.scrollTop, 17); assert.equal(h.textarea.scrollLeft, 9);
  }
  assert.equal(revealSourceOffset(null, '', 0), false);
});

test('a source replacement during measurement never applies the previous document scroll', () => {
  const h = fixture(); h.duringMeasure(() => h.setValue('new source'));
  assert.equal(revealSourceOffset(h.textarea, h.text, 0), false);
  assert.equal(h.textarea.value, 'new source'); assert.equal(h.textarea.scrollTop, 17); assert.equal(h.textarea.scrollLeft, 9);
  assert.equal(h.removed(), 1); assert.equal(h.mirrors.length, 0);
});

test('invalid geometry keeps the existing viewport and always disposes its mirror', () => {
  for (const row of [{ top: NaN, left: 0, height: 24 }, { top: 20, left: Infinity, height: 24 },
    { top: 20, left: 0, height: NaN }, { top: 20, left: 0, height: 0 }, { top: 20, left: 0, height: -1 }]) {
    const h = fixture(); h.setRow(row);
    assert.equal(revealSourceOffset(h.textarea, h.text, 0), false);
    assert.equal(h.textarea.scrollTop, 17); assert.equal(h.textarea.scrollLeft, 9); assert.equal(h.removed(), 1);
  }
});

test('DOM append range and measurement failures remove temporary content without changing editor state', () => {
  for (const phase of ['append', 'range', 'measure', 'mirror']) {
    const h = fixture(); h.fail(phase);
    assert.equal(revealSourceOffset(h.textarea, h.text, 1), false, phase);
    assert.equal(h.mirrors.length, 0); assert.equal(h.removed(), 1); assert.equal(h.textarea.value, h.text);
    assert.equal(h.textarea.scrollTop, 17); assert.equal(h.textarea.scrollLeft, 9);
    assert.deepEqual([h.textarea.selectionStart, h.textarea.selectionEnd, h.textarea.selectionDirection], [2, 7, 'backward']);
  }
});


test('viewport reveal measures using the source language including an explicit unknown author language', () => {
  for (const language of ['', 'ja', 'en', null]) {
    const h = fixture('中文と日本語 😀 wrapped source'); let mirror;
    h.textarea.closest = selector => {
      assert.equal(selector, '[lang]');
      return language === null ? null : { getAttribute: name => { assert.equal(name, 'lang'); return language; } };
    };
    h.duringMeasure(() => { mirror = h.mirrors[0]; });
    assert.equal(revealSourceOffset(h.textarea, h.text, 8), true);
    assert.equal(mirror.attributes.lang, language === null ? undefined : language);
    assert.equal(Object.hasOwn(mirror.attributes, 'lang'), language !== null);
    assert.equal(h.textarea.scrollTop, 612); assert.equal(h.textarea.value, h.text);
    assert.deepEqual([h.textarea.selectionStart, h.textarea.selectionEnd, h.textarea.selectionDirection], [2, 7, 'backward']);
    assert.equal(h.removed(), 1);
  }
});
