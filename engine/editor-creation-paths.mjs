import { DOCUMENT_SOURCE_EXTENSIONS, getCreatePathError } from './document-contract.mjs';

// Unregistered historical projects have no type directories in the index.
// These keys also provide the original order of the type chooser.
const historicalDirectories = {
  document: 'documents', character: 'characters', story: 'stories',
  hero: 'design-heros/力量', item: 'design-item/基础/通用', unit: 'design-units/中立',
  skill: 'design-skills/主动', building: 'design-building', backstory: 'backstory/故事',
  scene: 'design-scenes', rule: 'design-rules', template: 'design-template',
};

const normalizeCreatePathValue = value => String(value ?? '').trim().replace(/\\+/g, '/');
const typeId = value => String(value ?? '').trim().toLowerCase();
const referencePath = path => normalizeCreatePathValue(path).replace(/^docs-standard\//, '');

// Read the accepted workspace and labels on demand. Switching projects or
// languages must not keep an old type list, template source or filename.
export function createCreationPaths({ workspace, template, labels, text, messages, t, now = () => new Date() }) {
  const getProjectCreateType = type => workspace()?.documentTypes?.find(definition => definition.id === type);
  const getProjectDocumentsPath = () => workspace()?.paths?.documents === 'documents' ? 'documents' : 'design-data';

  function getCreateTypeDisplayList() {
    const types = workspace()?.documentTypes;
    if (types?.length) return types.map(type => type.id);
    const historical = Object.keys(historicalDirectories).filter(type => template(type));
    return historical.length ? historical : ['hero'];
  }

  function normalizeCreateType(raw) {
    const types = getCreateTypeDisplayList();
    const type = typeId(raw);
    return types.includes(type) ? type : types[0];
  }

  function getCreateDefaultTypeFromActiveContext({ tab = '', category, stored } = {}) {
    const types = getCreateTypeDisplayList();
    const selected = tab.startsWith('type:') ? tab.slice(5) : '';
    return [selected, category, stored, tab].map(typeId).find(type => types.includes(type)) || types[0];
  }

  function getCreateTypeLabel(type) {
    return getProjectCreateType(type)?.label || labels[type] || type || text.list.otherFallback;
  }

  function getCreateDefaultNameByType(type) {
    const definition = getProjectCreateType(type);
    if (definition) return text.create.prefix + definition.label;
    const fallback = template(type);
    if (!fallback) return text.create.defaultName;
    return text.create[type] || (fallback.templateSource?.includes('场景')
      ? text.create.fallbackSceneByTemplateSource : text.create.prefix + getCreateTypeLabel(type));
  }

  function getCreateTemplate(rawType) {
    const type = normalizeCreateType(rawType);
    return getProjectCreateType(type) || template(type);
  }

  function getCreateTemplateContentPath(type) {
    const path = normalizeCreatePathValue(getCreateTemplate(type)?.templateSource);
    return path ? '/' + path.replace(/^\/+/, '') : '';
  }

  function getCreateTypeBasePath(createType, reference = '') {
    const type = normalizeCreateType(createType);
    const definition = getProjectCreateType(type);
    const root = getProjectDocumentsPath();
    const directory = definition ? definition.directory : historicalDirectories[type];
    if (!directory) return root + '/';
    const base = root + '/' + directory + '/';
    // The reference is a file. An old document can have a name that is no
    // longer valid for creation, so check its parent with a fresh filename.
    const parts = referencePath(reference).split('/');
    if (parts[0] === root) parts.shift();
    else if (definition) return base;
    parts.pop();
    const parent = parts.join('/');
    const branch = definition ? directory : directory.split('/')[0];
    if (parent !== branch && !parent.startsWith(branch + '/')) return base;
    if (!definition && parent === branch) return base;
    if (getCreatePathError(parent + '/new.txt')) return base;
    return root + '/' + parent + '/';
  }

  function getCreateFileExtension(type) {
    const project = workspace();
    if (!project?.projectTypes && project?.version !== 3) return 'txt';
    const definition = getProjectCreateType(type);
    const file = definition?.template || definition?.templateSource || '';
    // The settings reader treats a declared, extensionless v2 template
    // as plain text. A type with no template still defaults to Markdown.
    if (project.version === 2 && file && !/\.[^./\\]+$/.test(file)) return 'txt';
    const suffix = file.slice(file.lastIndexOf('.')).toLowerCase();
    return suffix && DOCUMENT_SOURCE_EXTENSIONS.includes(suffix) ? suffix.slice(1) : 'md';
  }

  function ensureMarkdownLikeExtension(path, type) {
    const value = normalizeCreatePathValue(path);
    if (!value || /\.[A-Za-z0-9]+$/.test(value)) return value;
    return value + '.' + getCreateFileExtension(type);
  }

  function getSuggestedCreatePath(reference = '', createType = 'document') {
    const type = normalizeCreateType(createType);
    const base = getCreateTypeBasePath(type, reference);
    const safe = getCreateDefaultNameByType(type).replace(/[<>:"/\\|?*\x00-\x1f\x7f-\x9f]/g, '_');
    const name = Array.from(safe).slice(0, 40).join('');
    const timestamp = now().toISOString().replace(/\D/g, '');
    return base + name + '_' + timestamp + '.' + getCreateFileExtension(type);
  }

  function pathError(value) {
    if (!value) return messages.createPathRequired;
    const reason = messages.createPathValidation;
    if (value.startsWith('/') || /^[A-Za-z]:\//.test(value)) return reason.absolutePath;
    if (value.split('/').some(segment => segment === '.' || segment === '..')) return reason.dotSegment;
    if (!referencePath(value).startsWith(getProjectDocumentsPath() + '/')) return reason.basePrefix;
    if (value.endsWith('/')) return reason.trailingSlash;
    if (/[<>:"|?*]/.test(value)) return reason.invalidChars;
    const error = getCreatePathError(value);
    return error ? t(error) : '';
  }

  const isInvalidCreatePath = path => pathError(normalizeCreatePathValue(path));

  function validateCreatePath(path, type) {
    const value = normalizeCreatePathValue(path);
    let error = pathError(value);
    // For a live create form check the eventual on-disk byte length without
    // inserting the extension while the author is still typing a filename.
    if (!error && type) {
      const final = ensureMarkdownLikeExtension(value, type);
      if (final !== value) error = pathError(final);
    }
    return { isValid: !error, value, message: error ? messages.createPathInvalid + '：' + error : '' };
  }

  return {
    normalizeCreatePathValue, getProjectCreateType, getProjectDocumentsPath,
    getCreateTypeLabel, getCreateTypeDisplayList, getCreateDefaultNameByType, normalizeCreateType,
    getCreateTypeBasePath, getCreateDefaultTypeFromActiveContext, getCreateTemplate, getCreateTemplateContentPath,
    getCreateFileExtension, ensureMarkdownLikeExtension, getSuggestedCreatePath, isInvalidCreatePath, validateCreatePath,
  };
}
