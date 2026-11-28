import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// scripts/catalog/lang-library の各スニペットを、利用可能なツールチェーンで実際にコンパイル・実行して確認する。
// ツールチェーンが無い環境ではその言語のテストをスキップする（CI の Ubuntu では多くが利用可能）。
for (const extra of ['/opt/homebrew/opt/openjdk/bin', '/opt/homebrew/bin']) if (!(process.env.PATH ?? '').includes(extra)) process.env.PATH = `${extra}:${process.env.PATH}`;
process.env.DOTNET_ROOT ??= '/opt/homebrew/opt/dotnet/libexec';
process.env.DOTNET_CLI_TELEMETRY_OPTOUT = '1';
const root = join(__dirname, '..', 'scripts', 'catalog', 'lang-library');
const has = (cmd: string, arg = '--version') => {
  const r = spawnSync(cmd, [arg], { encoding: 'utf8' });
  return !r.error && r.status === 0; // macOS の javac スタブなど、起動はできても失敗するものを除外
};
const run = (cmd: string, args: string[], cwd: string) => spawnSync(cmd, args, { cwd, encoding: 'utf8', timeout: 120_000 });
const tmp = () => mkdtempSync(join(tmpdir(), 'lang-'));
const ls = (d: string) => readdirSync(join(root, d));

describe('Python', () => {
  it.skipIf(!has('python3'))('ユニットテスト', () => {
    const r = run('python3', ['-I', join(__dirname, 'lang', 'test_python_snippets.py')], root);
    expect(r.stderr + r.stdout).toContain('OK');
    expect(r.status).toBe(0);
  });
  it.skipIf(!has('python3'))('追加部品のユニットテスト（safe_zip・detect_encoding・async_limit・json_logging・atomic_file・wareki・mail_message・settings_env）', () => {
    const r = run('python3', ['-I', join(__dirname, 'lang', 'test_python_extra.py')], root);
    expect(r.stderr + r.stdout).toContain('OK');
    expect(r.status).toBe(0);
  });
  for (const f of ls('python').filter((x) => x.endsWith('.example.py'))) {
    it.skipIf(!has('python3'))(`example: ${f}`, () => {
      const d = tmp();
      const impl = f.replace('.example.py', '.py');
      copyFileSync(join(root, 'python', impl), join(d, impl));
      copyFileSync(join(root, 'python', f), join(d, 'example.py'));
      const r = run('python3', ['-I', '-c', "import sys; sys.path.insert(0, '.'); exec(open('example.py').read())"], d);
      expect(r.status, r.stderr).toBe(0);
    });
  }
});

describe('Go', () => {
  const pairs: [string, string][] = [['retry.go', 'example.go'], ['token_bucket.go', 'example_token_bucket.go'], ['slugify.go', 'example_slugify.go'], ['parallel_map.go', 'example_parallel_map.go'], ['chunk.go', 'example_chunk.go']];
  for (const [impl, ex] of pairs) {
    it.skipIf(!has('go', 'version'))(impl, () => {
      const d = tmp();
      copyFileSync(join(root, 'go', impl), join(d, impl));
      copyFileSync(join(root, 'go', ex), join(d, 'example.go'));
      const fmt = run('gofmt', ['-l', '.'], d);
      expect(fmt.stdout.trim(), 'gofmt の差分').toBe('');
      const r = run('go', ['run', impl, 'example.go'], d);
      expect(r.status, r.stderr).toBe(0);
    });
  }
});

describe('Rust', () => {
  const pairs: [string, string][] = [['retry.rs', 'example.rs'], ['slugify.rs', 'example_slugify.rs'], ['lru_cache.rs', 'example_lru_cache.rs'], ['token_bucket.rs', 'example_token_bucket.rs']];
  for (const [impl, ex] of pairs) {
    it.skipIf(!has('rustc'))(impl, () => {
      const d = tmp();
      copyFileSync(join(root, 'rust', impl), join(d, impl));
      copyFileSync(join(root, 'rust', ex), join(d, 'example.rs'));
      const c = run('rustc', ['--edition', '2021', '-o', 'ex', 'example.rs'], d);
      expect(c.status, c.stderr).toBe(0);
      const r = run(join(d, 'ex'), [], d);
      expect(r.status, r.stderr).toBe(0);
    });
  }
});

describe('Ruby', () => {
  for (const [impl, ex] of [['retry_with_backoff.rb', 'example.rb'], ['slugify.rb', 'example_slugify.rb'], ['deep_symbolize.rb', 'example_deep_symbolize.rb']]) {
    it.skipIf(!has('ruby'))(impl, () => {
      const d = tmp();
      copyFileSync(join(root, 'ruby', impl), join(d, impl));
      copyFileSync(join(root, 'ruby', ex), join(d, 'example.rb'));
      const r = run('ruby', ['example.rb'], d);
      expect(r.status, r.stderr).toBe(0);
    });
  }
});

describe('Swift', () => {
  for (const [impl, ex] of [['Retry.swift', 'example.swift'], ['Debouncer.swift', 'example_debouncer.swift'], ['Slugify.swift', 'example_slugify.swift']]) {
    it.skipIf(!has('swiftc'))(impl, () => {
      const d = tmp();
      copyFileSync(join(root, 'swift', impl), join(d, impl));
      copyFileSync(join(root, 'swift', ex), join(d, 'main.swift'));
      const c = run('swiftc', ['-o', 'ex', impl, 'main.swift'], d);
      expect(c.status, c.stderr).toBe(0);
      const r = run(join(d, 'ex'), [], d);
      expect(r.status, r.stderr).toBe(0);
    });
  }
});

describe('C', () => {
  for (const [impl, ex] of [['ring_buffer.h', 'example_ring_buffer.c'], ['str_trim.h', 'example_str_trim.c']]) {
    it.skipIf(!has('cc'))(impl, () => {
      const d = tmp();
      copyFileSync(join(root, 'c', impl), join(d, impl));
      copyFileSync(join(root, 'c', ex), join(d, 'example.c'));
      const c = run('cc', ['-Wall', '-Wextra', '-Werror', '-I.', '-o', 'ex', 'example.c'], d);
      expect(c.status, c.stderr).toBe(0);
      const r = run(join(d, 'ex'), [], d);
      expect(r.status, r.stderr).toBe(0);
    });
  }
});

describe('Shell', () => {
  for (const [impl, ex] of [['retry.sh', 'example.sh'], ['log.sh', 'example_log.sh'], ['require_cmd.sh', 'example_require_cmd.sh']]) {
    it.skipIf(!has('bash'))(impl, () => {
      const d = tmp();
      copyFileSync(join(root, 'shell', impl), join(d, impl));
      copyFileSync(join(root, 'shell', ex), join(d, 'example.sh'));
      const r = run('bash', ['example.sh'], d);
      expect(r.status, r.stderr).toBe(0);
    });
  }
  it.skipIf(!has('bash'))('retry.sh は呼び出し元シェルのオプション（set -u）を変更しない', () => {
    const d = tmp();
    copyFileSync(join(root, 'shell', 'retry.sh'), join(d, 'retry.sh'));
    const r = run('bash', ['-c', 'source ./retry.sh; case $- in *u*) echo SET_U;; esac'], d);
    expect(r.stdout).not.toContain('SET_U');
  });
});

describe('Kotlin', () => {
  for (const [impl, ex] of [['retry.kt', 'example.kt'], ['slugify.kt', 'example_slugify.kt']]) {
    it.skipIf(!has('kotlinc', '-version') || !has('java', '-version'))(impl, () => {
      const d = tmp();
      copyFileSync(join(root, 'kotlin', impl), join(d, impl));
      copyFileSync(join(root, 'kotlin', ex), join(d, 'example.kt'));
      const c = run('kotlinc', [impl, 'example.kt', '-include-runtime', '-d', 'app.jar'], d);
      expect(c.status, c.stderr).toBe(0);
      const r = run('java', ['-cp', 'app.jar', 'ExampleKt'], d);
      expect(r.status, r.stderr).toBe(0);
    });
  }
});

describe('C#', () => {
  for (const [impl, ex] of [['Retry.cs', 'Example.cs'], ['Slugify.cs', 'ExampleSlugify.cs'], ['TokenBucket.cs', 'ExampleTokenBucket.cs']]) {
    it.skipIf(!has('dotnet'))(impl, () => {
      const d = tmp();
      // インストール済み SDK のメジャーバージョンに合わせる（CI と開発機で .NET のバージョンが異なるため）
      const major = Number.parseInt(run('dotnet', ['--version'], d).stdout, 10);
      writeFileSync(join(d, 'app.csproj'), `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net${major}.0</TargetFramework><Nullable>enable</Nullable><ImplicitUsings>disable</ImplicitUsings><TreatWarningsAsErrors>true</TreatWarningsAsErrors></PropertyGroup></Project>`);
      copyFileSync(join(root, 'csharp', impl), join(d, impl));
      copyFileSync(join(root, 'csharp', ex), join(d, 'Example.cs'));
      const r = run('dotnet', ['run', '--nologo'], d);
      expect(r.status, r.stdout + r.stderr).toBe(0);
    });
  }
});

describe('Java / PHP', () => {
  it.skipIf(!has('javac', '-version') || !has('java', '-version'))('Java', () => {
    for (const [impl, ex, cls] of [['Retry.java', 'Example.java', 'Example'], ['Slugify.java', 'ExampleSlugify.java', 'ExampleSlugify'], ['TokenBucket.java', 'ExampleTokenBucket.java', 'ExampleTokenBucket']]) {
      const d = tmp();
      copyFileSync(join(root, 'java', impl), join(d, impl));
      copyFileSync(join(root, 'java', ex), join(d, ex));
      const c = run('javac', [impl, ex], d);
      expect(c.status, c.stderr).toBe(0);
      const r = run('java', [cls], d);
      expect(r.status, r.stderr).toBe(0);
    }
  });
  it.skipIf(!has('php', '--version'))('PHP', () => {
    for (const [impl, ex] of [['retry.php', 'example.php'], ['slugify.php', 'example_slugify.php']]) {
      const d = tmp();
      copyFileSync(join(root, 'php', impl), join(d, impl));
      copyFileSync(join(root, 'php', ex), join(d, ex));
      expect(run('php', ['-l', impl], d).status).toBe(0);
      const r = run('php', [ex], d);
      expect(r.status, r.stderr + r.stdout).toBe(0);
    }
  });
});
