// Two offline adapters intentionally reuse one model id. Each validates the
// exact card it is prepared to answer. No credentials or remote requests.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { attachDesktopAssistant } from '../../doc-site-server.mjs';
import { complete } from '../helpers/leselang-property-fixture.mjs';
import { workloadInstructions, localWorkloadInstructions } from '../../../engine/leselang-workload.mjs';

function synthetic(id, label, goal, group, names, values) {
  return { id, label, requestModel(card) {
    const fields = names.map((name, index) => ({ slot: 'f' + (index + 1), group, label: name, kind: 'string' }));
    assert.deepEqual(card.messages, [{ role: 'system', content: workloadInstructions },
      { role: 'user', content: JSON.stringify({ goal, fields }) }]);
    const args = values.map((v, i) => fields[i].slot + ': ' + JSON.stringify(v)).join(', ');
    return complete('fn main() = studio.workload.fill(' + args + ')');
  } };
}

attachDesktopAssistant({ maxRequests: 5, modelProviders: [
  { id: 'paper', label: 'Paper Lab', models: [
    { id: 'label', label: 'Label', async requestModel({ messages }) {
      const fields = ['Code', 'Title', 'Label'].map((label, i) => ({ slot: 'f' + (i + 1), group: '', label, kind: 'string' }));
      assert.deepEqual(messages, [{ role: 'system', content: localWorkloadInstructions },
        { role: 'user', content: JSON.stringify({ goal: 'Create the label only if empty', fields }) }]);
      return complete(await fs.readFile(new URL('leselang-field-label.lese', import.meta.url), 'utf8'));
    } },
    synthetic('compact', 'Compact', '港口的引航员', '基本信息', ['名称', '定位'], ['星野澪', '引航员']),
    synthetic('writer', 'Writer', '另一位引航员', '基本信息', ['名称', '定位'], ['白川', '见习引航员']),
    { id: 'rules', label: 'Rules', requestModel({ messages }) {
      const fields = ['镜头号', '所属场次'].map((label, i) => ({ slot: 'f' + (i + 1), group: '镜头信息', label, kind: 'string' }));
      assert.deepEqual(messages, [{ role: 'system', content: localWorkloadInstructions },
        { role: 'user', content: JSON.stringify({ goal: '把镜头号加到场次开头，用间隔号隔开', fields }) }]);
      return complete('fn main(f1: string, f2: string) = studio.workload.fill(f1: f1, f2: concat(left: f1, right: concat(left: " · ", right: f2)))');
    } },
  ] },
  { id: 'lamp', label: 'Lamp Lab', models: [
    synthetic('compact', 'Compact', '暮色中的码头', '镜头信息', ['镜头号', '所属场次', '景别', '视角', '运镜', '预计时长'],
      ['S-07', '渡口', '中景', '平视', '缓慢推近', '6 秒']),
  ] },
] });
