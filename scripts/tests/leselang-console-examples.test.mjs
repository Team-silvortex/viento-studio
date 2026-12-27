// The console data is passive. Cross-check each advertised call with the
// actual portable contract, including declarations shared by film sections.
import assert from 'node:assert/strict';
import test from 'node:test';
import path from 'node:path';
import { createNodeOperationHost } from '../vendor/leselang/node/index.js';
import { createOperationRegistry } from '../vendor/leselang/operations/index.js';
import { LESELANG_WORLD_SCOPES, leselangWorldScope } from '../../engine/leselang-scopes.mjs';
import { consoleScopes, createConsoleDrafts, consoleHint } from '../../web/modules/leselang-console.js';
import { profileIssueKey } from '../../web/modules/progress-profile-feedback.js';
import { exclude } from './helpers/module-boundaries.mjs';
import en from '../../web/i18n/en.js';
import ja from '../../web/i18n/ja.js';

const translated = key => {
  assert.equal(typeof key, 'string');
  assert.ok(en[key], 'English: ' + key);
  assert.ok(ja[key], 'Japanese: ' + key);
};

test('console sections match the allowed scopes and provide translated, well-typed examples', () => {
  const expected = LESELANG_WORLD_SCOPES.filter(item => item.console).map(item => item.scope);
  assert.deepEqual(Object.keys(consoleScopes).sort(), ['world', ...expected].sort());
  for (const [scope, section] of Object.entries(consoleScopes)) {
    const { operations } = leselangWorldScope(scope === 'world' ? undefined : scope);
    const covered = new Set();
    translated(section.title);
    if (section.loaded) translated(section.loaded);
    assert.ok(Object.isFrozen(section.examples));
    for (const [key, entry] of Object.entries(section.examples)) {
      const where = scope + '/' + key;
      translated(entry.title);
      for (const canEdit of [true, false]) {
        const hint = consoleHint(scope, key, canEdit);
        if (hint) translated(hint);
      }
      const match = entry.source.match(/^fn main\(([^)]*)\) = (studio\.[\w.]+)\(([^)]*)\)$/);
      assert.ok(match, where);
      const [, params, name, call] = match;
      const operation = operations.find(o => o.name === name);
      assert.ok(operation, where + ' calls ' + name);
      covered.add(name);
      const args = JSON.parse(entry.arguments || '{}');
      assert.equal(params, Object.keys(args).map(k => k + ': string').join(', '), where);
      const supplied = call ? call.split(', ').map(pair => pair.split(': ')) : [];
      assert.deepEqual(supplied.map(([k]) => k).sort(), Object.keys(operation.parameters).sort(), where);
      const used = [];
      for (const [parameter, value] of supplied) {
        const type = operation.parameters[parameter];
        if (type === 'string' && value === '""') continue;
        if (type === 'string') {
          assert.equal(typeof args[value], 'string', where);
          used.push(value);
        } else if (type === 'integer') assert.match(value, /^-?\d+$/, where);
        else if (type === 'boolean') assert.match(value, /^(?:true|false)$/, where);
        else assert.fail('Missing example check for ' + type);
      }
      assert.deepEqual(used.sort(), Object.keys(args).sort(), where);
    }
    // World has a deliberately small starter selection. Named sections
    // cover every operation exposed by that scope.
    if (scope !== 'world') assert.deepEqual([...covered].sort(), operations.map(o => o.name).sort(), scope);
  }
});

test('one draft per console, shared profile messages and no imported host or DOM controller', async () => {
  const drafts = createConsoleDrafts();
  for (const [scope, section] of Object.entries(consoleScopes)) {
    const [id, entry] = Object.entries(section.examples)[0];
    assert.deepEqual(drafts[scope], { example: id, source: entry.source, arguments: entry.arguments });
    drafts[scope].source = 'changed';
    assert.equal(createConsoleDrafts()[scope].source, entry.source);
  }
  for (const field of ['slot', 'fields', 'version', 'duplicate']) {
    const key = profileIssueKey('progress_profile_' + field);
    translated(key);
    assert.equal(profileIssueKey('leselang_progress_profile_' + field), key);
  }
  assert.equal(profileIssueKey('constructor'), '');
  await exclude('web/modules/leselang-console.js', /^(?:scripts\/|node:|web\/modules\/app-|web\/i18n\/)/);
});


// Use an inert handler for each exact SDK signature. A successful dispatch here
// proves the shipped example compiles and reaches its declared port. Separate
// domain suites exercise the real handlers, permissions and publication paths.
const executable = process.env.VIENTO_LESELANG_TEST_WORKER;
test('each console example executes one declared call in the native Lese VM', {
  skip: executable && path.isAbsolute(executable) ? false : 'Set VIENTO_LESELANG_TEST_WORKER for the Rust VM',
}, async () => {
  const returns = { string: 'ok', boolean: true, string_list: ['ok'], optional_string: null };
  for (const [scope, section] of Object.entries(consoleScopes)) {
    const { operations } = leselangWorldScope(scope === 'world' ? undefined : scope);
    const calls = [];
    const registry = createOperationRegistry(operations.map(schema => ({
      ...schema, handle: args => {
        calls.push({ name: schema.name, args });
        return returns[schema.result];
      },
    })));
    const host = createNodeOperationHost({ profile: 'lese.operations', executable, registry,
      grants: () => [...new Set(operations.map(row => row.capability))],
      observe: () => calls.length, verify: ({ before, after, report }) => after === before + 1 && report.effects === 1 });
    try {
      for (const [id, item] of Object.entries(section.examples)) {
        const plan = { summary: 'Console example ' + scope + '/' + id, source: item.source, inputMode: 'named_strings',
          arguments: JSON.parse(item.arguments || '{}') };
        const signal = AbortSignal.timeout(15000);
        const count = calls.length;
        const report = await host.execute(plan, signal);
        assert.equal(await host.verify(report, plan, signal), true, plan.summary);
        assert.equal(calls.length, count + 1, plan.summary);
        const { name, args } = calls[count];
        assert.ok(item.source.includes(name + '('), plan.summary);
        for (const [key, value] of Object.entries(plan.arguments)) assert.equal(args[key], value, plan.summary);
      }
    } finally { host.close(); }
  }
});
