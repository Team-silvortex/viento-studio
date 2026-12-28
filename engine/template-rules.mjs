// Workspace format only. Opening a project, inspecting a build or checking
// a backup needs no editor, model or execution service.
import { userError, userMessage } from './user-message.mjs';
import { captureDataRecord, utf8TextIssue } from './plain-data.mjs';

export const MAX_TEMPLATE_SLOTS = 8;
export const MAX_TEMPLATE_PROGRAM_BYTES = 8192;
export const MAX_TEMPLATE_RULES = 8;
const invalid = (issue = '模板联动规则无效，请检查标识、名称、字段和 Lese 源码。') =>
  userError(issue, 422, 'template_rule_invalid');
const name = text => !utf8TextIssue(text, 256, { nonempty: true }) && text.trim() === text
  && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(text);
export const pathValid = path => Array.isArray(path) && path.length > 0 && path.length <= 8 && path.every(name);
const formats = new Set(['text', 'sections', 'json', 'yaml']);
const kinds = new Set(['string', 'number', 'boolean']);
const key = path => JSON.stringify(path);

function record(value, keys) {
  const data = captureDataRecord(value, keys);
  if (!data) throw invalid();
  return data;
}

function validateProgram({ format, slots, source }, index) {
  if (!formats.has(format)) throw invalid();
  if (!Array.isArray(slots) || !slots.length || slots.length > MAX_TEMPLATE_SLOTS) {
    throw invalid(userMessage`第${index}条规则需要 1 至 8 个参数。`);
  }
  const paths = new Set();
  for (const value of slots) {
    const { kind, path } = record(value, ['path', 'kind']);
    if (!kinds.has(kind) || !pathValid(path) || paths.has(key(path))) throw invalid();
    paths.add(key(path));
  }
  if (utf8TextIssue(source, MAX_TEMPLATE_PROGRAM_BYTES, { nonempty: true })) {
    throw invalid(userMessage`第${index}条规则的 Lese 源码不能为空或超过 8192 字节。`);
  }
}

export function validateTemplateRules(rules) {
  if (!Array.isArray(rules) || rules.length > MAX_TEMPLATE_RULES) throw invalid();
  const ids = new Set();
  for (const [n, value] of rules.entries()) {
    const rule = record(value, ['id', 'label', 'format', 'slots', 'source']);
    if (typeof rule.id !== 'string' || !/^[a-z][a-z0-9_-]{0,63}$/.test(rule.id)) {
      throw invalid(userMessage`第${n + 1}条规则的标识须以小写字母开头，只能包含小写字母、数字、下划线和连字符，最多 64 个字符。`);
    }
    if (ids.has(rule.id)) throw invalid(userMessage`规则标识“${rule.id}”已被使用。`);
    ids.add(rule.id);
    if (!name(rule.label)) throw invalid(userMessage`请为第${n + 1}条规则填写可见的名称，最多 256 字节。`);
    validateProgram(rule, n + 1);
  }
}

export const freezeSlots = slots => Object.freeze(slots.map(({ path, kind }) =>
  Object.freeze({ path: Object.freeze([...path]), kind })));

export function capturePortableRule(value) {
  const program = record(value, ['format', 'slots', 'source']);
  validateProgram(program, 1);
  return Object.freeze({ ...program, slots: freezeSlots(program.slots) });
}

// Copy a declaration across types without substituting similarly labelled
// fields. A different layout always requires explicit choices for every slot.
export function planTemplateRuleCopy(rule, { format, fields }) {
  validateTemplateRules([rule]);
  if (!formats.has(format) || !Array.isArray(fields)) throw invalid();
  const unique = new Map();
  for (const field of fields) {
    if (!pathValid(field?.path)) continue;
    const id = key(field.path);
    unique.set(id, unique.has(id) || field.issue || !kinds.has(field.kind) ? null : field);
  }
  const targets = freezeSlots([...unique.values()].filter(Boolean));
  const source = rule.source, slots = freezeSlots(rule.slots);
  const parameters = slots.map(slot => {
    const choices = targets.filter(field => field.kind === slot.kind);
    const match = rule.format === format && choices.find(field => key(field.path) === key(slot.path));
    return Object.freeze({ slot, choices: Object.freeze(choices), suggested: match?.path });
  });
  function resolve(paths) {
    if (!Array.isArray(paths) || paths.length !== parameters.length) return;
    const selected = parameters.map(({ choices }, i) => choices.find(field => key(field.path) === key(paths[i])));
    if (selected.some(field => !field) || new Set(selected).size !== selected.length) return;
    return Object.freeze({ source, format, slots: Object.freeze(selected) });
  }
  return Object.freeze({ parameters: Object.freeze(parameters), resolve });
}
