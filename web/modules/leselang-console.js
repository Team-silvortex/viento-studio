// Presentation only. The portable scope registry owns access and admission.
// Examples are grouped by domain. The first item opens in a new draft.
import { inputScopes } from './leselang-console-input.js';
import { sceneScopes } from './leselang-console-scene.js';
import { filmScopes } from './leselang-console-film.js';

export const consoleScopes = Object.freeze({
  world: {
    title: '工程控制',
    examples: {
      summary: { title: '读取工程概况', source: 'fn main() = studio.world.summary()', arguments: '' },
      objects: { title: '列出对象', source: 'fn main() = studio.objects.page(search: "", type_ref: "", offset: 0)', arguments: '' },
      property: { title: '提出字段修改', source: 'fn main(object_id: string, property_path: string, value: string) = studio.property.propose_set(object_id: object_id, property_path: property_path, value: value)', arguments: '{\n  "object_id": "",\n  "property_path": "",\n  "value": ""\n}' },
      behavior: { title: '创建行为提案', source: 'fn main(scene_object_id: string, document_type: string, source_path: string, content: string) = studio.behavior.propose_create(scene_object_id: scene_object_id, document_type: document_type, source_path: source_path, content: content)',
        arguments: JSON.stringify({ scene_object_id: '', document_type: '', source_path: 'documents/behaviors/new-behavior.json',
          content: JSON.stringify({ format: 'viento-scene-behaviors', schemaVersion: 1, sceneObjectId: '', bindings: [{ bindingId: '', instanceId: '',
            implementation: { backendId: 'org.viento.godot4', language: 'gdscript', sourceObjectId: '' }, parameters: { clip_id: '' }, events: [] }] }, null, 2) }, null, 2) },
    },
  },
  ...inputScopes,
  ...sceneScopes,
  ...filmScopes,
});

for (const section of Object.values(consoleScopes)) {
  for (const item of Object.values(section.examples)) Object.freeze(item);
  Object.freeze(section.examples);
  Object.freeze(section);
}

export function createConsoleDrafts() {
  return Object.fromEntries(Object.entries(consoleScopes).map(([key, { examples }]) => {
    const [example, { source, arguments: args }] = Object.entries(examples)[0];
    return [key, { example, source, arguments: args }];
  }));
}

export function consoleHint(scope, example, editable) {
  const { hint, requiresEditHint } = consoleScopes[scope];
  if (!editable && (!hint || requiresEditHint)) return '当前工程为只读；可查询，但不能应用修改提案。';
  return (typeof hint === 'function' ? hint(example) : hint) || '';
}
