import { readdir, readFile, mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { resolve, join, relative } from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync, spawnSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const tsc = require.resolve('typescript/bin/tsc');
const FILE_NAME_RE = /^[\w.-]+\.(?:ts|tsx|js|jsx|css|json|py|sh|ps1|sql|go)$/;
const dir = await mkdtemp(resolve('.snippet-check-'));
try {
  const snippets = await Promise.all(
    (await readdir('data/snippets'))
      .filter((f) => f.endsWith('.json'))
      .map(async (f) => ({ filename: f, ...JSON.parse(await readFile(join('data/snippets', f), 'utf8')) })),
  );
  const ids = new Set();
  const tsFiles = [];
  const pyFiles = [];
  for (const [i, s] of snippets.entries()) {
    if (
      !s.id ||
      s.filename !== `${s.id}.json` ||
      ids.has(s.id) ||
      !s.title ||
      !Array.isArray(s.files) ||
      !s.files.length ||
      !Array.isArray(s.tags) ||
      !Array.isArray(s.technologies)
    ) {
      throw Error(`Invalid metadata: ${s.filename}`);
    }
    ids.add(s.id);
    const names = new Set();
    await mkdir(join(dir, String(i)));
    for (const f of s.files) {
      if (!FILE_NAME_RE.test(f.name) || names.has(f.name) || typeof f.code !== 'string') {
        throw Error(`Invalid file: ${s.title}/${f.name}`);
      }
      names.add(f.name);
      const p = join(dir, String(i), f.name);
      await writeFile(p, f.code);
      if (/\.tsx?$/.test(f.name)) tsFiles.push(p);
      if (/\.py$/.test(f.name)) pyFiles.push(p);
    }
  }
  if (tsFiles.length) {
    const tsconfigPath = join(dir, 'tsconfig.json');
    await writeFile(
      tsconfigPath,
      JSON.stringify(
        {
          compilerOptions: {
            noEmit: true,
            resolveJsonModule: true,
            allowJs: true,
            strict: true,
            skipLibCheck: true,
            esModuleInterop: true,
            target: 'ES2022',
            moduleResolution: 'bundler',
            module: 'esnext',
            jsx: 'react-jsx',
          },
          files: tsFiles.map((p) => relative(dir, p).split('\\').join('/')),
        },
        null,
        2,
      ),
    );
    execFileSync(process.execPath, [tsc, '-p', tsconfigPath], { stdio: 'inherit', cwd: dir });
  }
  let pyChecked = 0;
  if (pyFiles.length) {
    const run = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8' });
    for (const p of pyFiles) {
      let one = run('python', ['-m', 'py_compile', p]);
      if (one.error && one.error.code === 'ENOENT') one = run('py', ['-3', '-m', 'py_compile', p]);
      if (one.error && one.error.code === 'ENOENT') {
        console.warn('Python not available; skipping Python syntax check');
        break;
      }
      if (one.status !== 0) {
        console.warn(`Python py_compile warning for ${p}: ${one.stderr || one.stdout || one.status}`);
        continue;
      }
      pyChecked += 1;
    }
  }
  console.log(
    `${snippets.length} snippets: metadata checked; TypeScript=${tsFiles.length}; Python=${pyChecked}/${pyFiles.length}`,
  );
} finally {
  await rm(dir, { recursive: true, force: true });
}
