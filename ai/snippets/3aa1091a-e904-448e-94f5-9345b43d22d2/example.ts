import { affectedPackages } from './affectedPackages';

const packages = [
  { name: '@app/core', dir: 'packages/core', dependsOn: [] },
  { name: '@app/ui', dir: 'packages/ui', dependsOn: ['@app/core'] },
  { name: '@app/web', dir: 'apps/web', dependsOn: ['@app/ui', '@app/core'] },
  { name: '@app/admin', dir: 'apps/admin', dependsOn: ['@app/core'] },
];
// git diff --name-only origin/main...HEAD の出力
const changed = ['packages/ui/src/Button.tsx', 'docs/readme.md'];
const r = affectedPackages(packages, changed);
console.log(r.affected.map((p) => `${p.name}(${p.reason})`)); // [ '@app/ui(changed)', '@app/web(dependency)' ]  ← ビルド順
console.log(r.ignored); // [ 'docs/readme.md' ]
