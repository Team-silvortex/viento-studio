const issues = {
  progress_profile_slot: '槽位名以小写英文字母开头，只能用小写字母、数字和连字符，最多 32 个字符。',
  progress_profile_version: '内容版本须为 1 到 1000000000 的整数。',
  progress_profile_fields: '请填写 1 到 32 个有效字段。每个字段以英文字母开头，可含数字、下划线、点和连字符，最多 64 个字符。',
  progress_profile_duplicate: '有重复的存档字段，请保留一个。',
};

// The same field diagnostics appear in the Playtest panel and the console.
export function profileIssueKey(code) {
  if (typeof code !== 'string') return '';
  const field = code.replace(/^leselang_/, '');
  return Object.hasOwn(issues, field) ? issues[field] : '';
}
