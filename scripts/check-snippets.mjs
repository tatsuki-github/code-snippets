import { readdir, readFile, mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { resolve, join, relative } from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync, spawnSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const tsc = require.resolve('typescript/bin/tsc');
const FILE_NAME_RE = /^(?:[\w.-]+\.(?:ts|tsx|js|jsx|css|json|py|sh|ps1|sql|go|ya?ml|toml|md|rs|java|kt|rb|php|cs|swift|c|cpp|h|hpp|html|scss|tf|hcl|bicep|conf|service|timer)|Dockerfile(?:\.[\w-]+)?)$/;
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
  const otherFiles = [];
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
      otherFiles.push({ name: f.name, path: p, title: s.title });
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
    const run = (cmd, args) =>
      spawnSync(cmd, args, {
        encoding: 'utf8',
        env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
      });
    const looksLikeStub = (r) =>
      r.status === 9009 ||
      /not recognized|用語|was not found|No pyvenv|Microsoft Store/i.test(
        `${r.stderr || ''}${r.stdout || ''}${r.error?.message || ''}`,
      );
    const which = spawnSync(process.platform === 'win32' ? 'where.exe' : 'which', ['python'], {
      encoding: 'utf8',
    });
    const fromPath = (which.status === 0 ? which.stdout : '')
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
      .filter((p) => !/WindowsApps/i.test(p));
    const home = process.env.USERPROFILE || process.env.HOME || '';
    const candidates = [
      process.env.PYTHON,
      process.env.CONDA_PREFIX ? join(process.env.CONDA_PREFIX, process.platform === 'win32' ? 'python.exe' : 'bin/python') : null,
      home ? join(home, 'miniconda3', 'python.exe') : null,
      home ? join(home, 'anaconda3', 'python.exe') : null,
      ...fromPath,
      'python3',
      'python',
      'py',
    ].filter(Boolean);
    let pythonCmd = null;
    let pythonArgsPrefix = ['-m', 'py_compile'];
    for (const cmd of candidates) {
      if (cmd === 'py') {
        const probe = run(cmd, ['-3', '-c', 'import sys; print(sys.executable)']);
        if (!probe.error && probe.status === 0 && !looksLikeStub(probe)) {
          pythonCmd = cmd;
          pythonArgsPrefix = ['-3', '-m', 'py_compile'];
          break;
        }
        continue;
      }
      const probe = run(cmd, ['-c', 'import sys; print(sys.executable)']);
      if (!probe.error && probe.status === 0 && !looksLikeStub(probe) && !/WindowsApps/i.test(probe.stdout || '')) {
        pythonCmd = cmd;
        break;
      }
    }
    if (!pythonCmd) {
      throw Error('Python not available; install a real interpreter (Windows Store stub is not enough)');
    }
    // py_compile は複数のファイルを 1 回で検査でき、失敗したファイル名をエラーに含める（1 ファイルずつ起動すると遅い）
    for (let i = 0; i < pyFiles.length; i += 100) {
      const batch = pyFiles.slice(i, i + 100);
      const r = run(pythonCmd, [...pythonArgsPrefix, ...batch]);
      if (r.status !== 0) {
        throw Error(`Python py_compile failed: ${r.stderr || r.stdout || r.status}`);
      }
      pyChecked += batch.length;
    }
  }
  // Syntax checks for other languages run only when the toolchain is installed.
  const SYNTAX = {
    sh: ['bash', (p) => ['-n', p]],
    rb: ['ruby', (p) => ['-c', p]],
    swift: ['swiftc', (p) => ['-parse', p]],
    c: ['clang', (p) => ['-fsyntax-only', p]],
    cpp: ['clang++', (p) => ['-fsyntax-only', '-std=c++17', p]],
    go: ['gofmt', (p) => ['-e', p]],
    php: ['php', (p) => ['-l', p]],
    rs: ['rustfmt', (p) => ['--emit', 'stdout', '--edition', '2021', p]],
  };
  const syntaxChecked = {};
  const syntaxSkipped = new Set();
  const available = new Map();
  const hasTool = (cmd) => {
    if (!available.has(cmd)) available.set(cmd, !spawnSync(cmd, ['--version'], { encoding: 'utf8' }).error);
    return available.get(cmd);
  };
  for (const f of otherFiles) {
    const ext = f.name.split('.').pop();
    if (ext === 'json') {
      try {
        JSON.parse(await readFile(f.path, 'utf8'));
      } catch (e) {
        throw Error(`Invalid JSON: ${f.title}/${f.name}: ${e.message}`);
      }
      continue;
    }
    const entry = SYNTAX[ext];
    if (!entry) continue;
    const [cmd, argsOf] = entry;
    if (!hasTool(cmd)) {
      syntaxSkipped.add(ext);
      continue;
    }
    const r = spawnSync(cmd, argsOf(f.path), { encoding: 'utf8' });
    if (r.status !== 0) {
      throw Error(`${cmd} syntax check failed: ${f.title}/${f.name}\n${r.stderr || r.stdout}`);
    }
    syntaxChecked[ext] = (syntaxChecked[ext] || 0) + 1;
  }
  console.log(
    `${snippets.length} snippets: metadata checked; TypeScript=${tsFiles.length}; Python=${pyChecked}/${pyFiles.length}; syntax=${JSON.stringify(syntaxChecked)}${syntaxSkipped.size ? `; skipped(no toolchain)=${[...syntaxSkipped].join(',')}` : ''}`,
  );
} finally {
  await rm(dir, { recursive: true, force: true });
}
