import { SOURCE_LANGUAGE } from '../../engine/source-contract.mjs';
import { t } from '/i18n/index.js';
import { openSourceWorkspace } from './shell.js';

const toggle = document.getElementById('toggleLese');
toggle.onclick = () => {
  const open = document.querySelector('main').classList.toggle('with-lese');
  toggle.setAttribute('aria-expanded', String(open));
  document.getElementById('lese').hidden = !open;
};

await openSourceWorkspace({
  api: '/api/workspace/', ...SOURCE_LANGUAGE,
  fallback: () => t('源码文件夹'),
  kinds: {
    code: { icon: '{}', label: () => t('代码') },
    config: { icon: '⚙', label: () => t('配置') },
    text: { icon: '¶', label: () => t('文本') },
  },
  counts: project => t('可读取 {0} / {1} 个文件', project.readable, project.files.length),
  empty: () => t('此目录中没有支持的源码文件。'),
  initial: project => project.files.find(f => f.readable && /^readme(?:\.md|\.txt)?$/i.test(f.path))?.path,
  tokens: /\/\/.*|# .*|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\b(?:fn|let|mut|pub|impl|use|mod|trait|struct|enum|match|const|import|export|function|def|class|var|if|else|for|while|return|break|continue|async|await|true|false|null)\b|\b\d+(?:\.\d+)?\b/g,
});
