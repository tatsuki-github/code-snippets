import { CatalogStore } from '../../backend/src/catalog/store';
import { analyzeFiles } from '../../backend/src/catalog/analyze';

function depName(spec: string): string {
  if (spec.startsWith('node:')) return spec.slice(5).split('/')[0];
  if (spec.startsWith('@')) return spec.split('/').slice(0, 2).join('/');
  return spec.split('/')[0];
}

const builtins = new Set([
  'fs', 'path', 'os', 'net', 'http', 'https', 'crypto', 'dns', 'url', 'util', 'stream', 'buffer',
  'child_process', 'events', 'assert', 'readline', 'zlib', 'timers', 'worker_threads',
]);

const store = new CatalogStore();
let fixed = 0;
for (const s of await store.list()) {
  const analysis = analyzeFiles(s.files);
  let changed = false;
  for (const dep of analysis.imports.filter((x) => !x.startsWith('.'))) {
    const name = depName(dep);
    if (!s.reuse.dependencies.some((d) => d.name === name || d.name === `node:${name}`)) {
      s.reuse.dependencies.push({
        name,
        range: null,
        kind: builtins.has(name) ? 'builtin' : 'runtime',
        notes: 'auto-declared',
      });
      changed = true;
    }
  }
  s.reuse.dependencies = s.reuse.dependencies.map((d) => ({
    ...d,
    name: d.name.startsWith('node:') ? d.name.slice(5) : d.name,
  }));
  const uniq = new Map(s.reuse.dependencies.map((d) => [d.name, d]));
  s.reuse.dependencies = [...uniq.values()];
  if (JSON.stringify(analysis.exports) !== JSON.stringify(s.reuse.exports)) {
    s.reuse.exports = analysis.exports;
    changed = true;
  }
  if (changed) {
    s.revision += 1;
    s.updatedAt = new Date().toISOString();
    delete s.verification;
    await store.write(s);
    fixed += 1;
  }
}
console.log(`fixed ${fixed} snippets`);
