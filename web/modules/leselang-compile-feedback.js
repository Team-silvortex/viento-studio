// Defer translation so an open console can change language without re-running.
export function compileFeedback(detail, t) {
  if (detail?.phase !== 'compile') return;
  switch (detail.code) {
    case 'unknown_operation': return () => t('当前操作目录中找不到 {0}。请检查名称或操作范围，草稿已保留。', detail.operation);
    case 'argument_type_mismatch': return () => t('{0} 的参数 {1} 需要 {2}，实际为 {3}。草稿已保留。', detail.operation, detail.parameter, detail.expected, detail.actual);
    case 'syntax_call_depth_exceeded': return () => t('调用嵌套过深，请拆分表达式。草稿已保留。');
    case 'control_source_rejected': return () => t('程序超过编译限制，请拆分后重试。草稿已保留。');
  }
}

const display = source => source.replace(/\r\n?/g, '\n');
const splitsCharacter = (source, offset) => /\r\n|[\uD800-\uDBFF][\uDC00-\uDFFF]/.test(source.slice(offset - 1, offset + 1));

// The worker reports offsets in the original string. A textarea folds CRLF
// to LF, including when editing a rule carried over from another project.
export function compileSelection(field, source, detail) {
  const { start, end } = detail?.utf16 ?? {};
  if (detail?.phase !== 'compile' || typeof source !== 'string' || typeof field?.setSelectionRange !== 'function'
    || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end <= start || end > source.length
    || splitsCharacter(source, start) || splitsCharacter(source, end)) return;
  const value = display(source);
  if (field.value !== value) return;
  return () => {
    if (field.value !== value || field.isConnected === false) return;
    field.focus();
    field.setSelectionRange(display(source.slice(0, start)).length, display(source.slice(0, end)).length);
  };
}
