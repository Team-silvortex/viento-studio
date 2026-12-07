import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { cleanBuildOutputs } from '../scripts/adapters/node-build-cleanup.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

// Preserve the existing trusted development API and default all-output policy.
export async function cleanBuilds(appRoot, options = {}) {
  const report = await cleanBuildOutputs(appRoot, options);
  return report.targets.map(target => target.relative);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { values } = parseArgs({ strict: true, allowPositionals: false, options: {
      'dry-run': { type: 'boolean' }, json: { type: 'boolean' }, scope: { type: 'string', default: 'all' },
    } });
    const report = await cleanBuildOutputs(root, { dryRun: values['dry-run'] === true, scope: values.scope });
    if (values.json) console.log(JSON.stringify(report, null, 2));
    else {
      const files = report.targets.map(target => target.relative);
      console.log(`${report.dryRun ? '将清理' : '已清理'} ${files.length} 个构建项：${files.join(', ') || '无'}`);
    }
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
