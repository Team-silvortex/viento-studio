import { t } from '../i18n/index.js';
import { leselangTextIssue, leselangErrorCode } from '../../engine/leselang-values.mjs';

export function assistantFailure(code, kind) {
  if (code === 'rate_limited') return t('本机请求过于频繁。草稿已保留，请稍后手动重试。');
  if (code === 'leselang_workload_inputs') return t('本地参数每项最多 4096 字节，合计最多 16384 字节。请减少字段或关闭本地参数。');
  if (code === 'leselang_workload_source_changed') return t('无法确认原文件仍是同一版本。草稿已保留，请核对文件后再试。');
  if (code === 'leselang_workload_forbidden') return t('当前模板填写不可用，请重新选择字段。');
  if (code === 'leselang_workload_structure') return t('建议会改变字段结构，未采用。请检查字段类型和格式。');
  if (code === 'leselang_workload_selection') return t('请选择可填写的普通字段。');
  if (code === 'leselang_handoff_stale') return t('草稿已变化，请重新选择字段。');
  if (code === 'leselang_assistant_handoff') return t('未能确认交接结果。请核对字段草稿，这条建议不会重复采用。');
  if (code === 'leselang_reply_forbidden') return t('当前未获准讨论，请检查宿主权限。');
  if (code === 'leselang_busy') return t('Lese 正在处理另一次操作，请稍后再试。');
  if (code === 'leselang_execution_failed') return t('Lese 编译未通过。请检查回复中的函数名和引号。');
  if (code === 'leselang_draft_unverified') return t('未能验证这条回复，请检查后再试。');
  return suggestionFeedback({ errorCode: code }, kind);
}

// HTML maxlength silently drops a paste's tail in UTF-16 code units. A valid
// prefix is not the program the author supplied. Keep the full input editable.
export function validInput(input, hint, bytes, emptyHint = '') {
  const issue = leselangTextIssue(input.value, bytes, { nonempty: true });
  const message = issue === 'too-long' ? t('输入已保留，请缩短至 {0} 字节以内（UTF-8）。', bytes)
    : issue === 'invalid' ? t('文本中有无效字符，请检查后再试。') : '';
  const show = Boolean(message) && input.getAttribute('aria-invalid') !== 'true';
  const note = issue === 'empty' ? emptyHint : message;
  hint.hidden = !note;
  if (hint.textContent !== note) hint.textContent = note;
  input.setAttribute('aria-invalid', String(Boolean(message)));
  if (show && document.activeElement === input) hint.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  return !issue;
}

export function suggestionFeedback(error, kind) {
  const code = leselangErrorCode(error);
  if (code === 'leselang_world_changed') return t('已保存的字段发生变化。请刷新后重新选择。');
  if (code === 'leselang_worker_unavailable') return t('需要本地 Lese 运行环境才能验证建议。');
  if (code === 'leselang_model_timeout') return t('等待回复超时，本次建议已取消。');
  if (code === 'leselang_model_unavailable') return t('未收到模型回复。请检查连接。');
  if (code === 'leselang_model_reply_invalid') return t('模型回复格式不符合要求，未执行。请重新描述目标。');
  if (code === 'leselang_model_incomplete') return t('模型回复不完整，未执行。请缩短目标或输出内容。');
  if (code === 'leselang_model_refused') return t('模型拒绝了本次请求。可修改目标或手动编辑。');
  if (code === 'leselang_model_denied') return t('无法访问模型。请检查宿主的凭据和模型权限。');
  if (code === 'leselang_model_limited') return t('已达到模型服务的用量或速率限制。请检查额度或稍后再试。');
  if (code === 'leselang_execution_failed') {
    const diagnostic = error?.payload?.diagnostics?.[0];
    if (diagnostic?.phase === 'compile' && diagnostic.code === 'argument_type_mismatch')
      return t('Lese 编译失败（{0}）。请用双引号包住参数值，数字和开关也一样。', diagnostic.code);
    if (diagnostic?.phase === 'compile' && diagnostic.code) return t('Lese 编译失败（{0}）。', diagnostic.code);
  }
  if (['leselang_editor_unavailable', 'leselang_proposal_forbidden', 'leselang_handoff_stale'].includes(code))
    return t('当前字段已无法接收建议，请重新选择。');
  if (code === 'world_property_value_invalid') return kind === 'boolean'
    ? t('请用字符串 "true" 或 "false" 表示开关。') : t('值与属性类型不符，请检查数字或布尔值。');
  if (code === 'world_property_roundtrip') return t('此值会改变其他字段或文档结构，请使用原文编辑器。');
  if (code === 'world_projection_invalid') return t('建议值不符合投影模板，请检查字段要求。');
  return t('未能验证单条 Lese 建议。字段草稿保持原样。');
}
