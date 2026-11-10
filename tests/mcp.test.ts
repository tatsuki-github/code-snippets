import { beforeAll, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { build } from 'esbuild';
import { CatalogStore } from '../backend/src/catalog/store';
import { defaultReuse, normalizeSnippet } from '../shared/snippet';

beforeAll(async () => {
  await build({
    entryPoints: ['mcp/index.ts'], bundle: true, platform: 'node', format: 'esm',
    packages: 'external', outfile: 'dist-mcp/index.mjs',
  });
});

async function withClient(test: (client: Client) => Promise<void>, directory?: string) {
  const args = [resolve('dist-mcp/index.mjs'), ...(directory ? ['--data-dir', directory] : [])];
  const transport = new StdioClientTransport({ command: process.execPath, args, cwd: tmpdir(), stderr: 'pipe' });
  const client = new Client({ name: 'integration-check', version: '1.0.0' });
  try {
    await client.connect(transport);
    await test(client);
  } finally {
    await client.close();
    await transport.close();
  }
}

function result(response: { content: unknown; isError?: boolean }) {
  const content = response.content as { type: string; text: string }[];
  const text = content.find(item => item.type === 'text')!.text;
  expect(response.isError, text).not.toBe(true);
  return JSON.parse(text);
}

it('a real stdio MCP client searches, reads and bundles without the HTTP app or cwd dependency', async () => {
  await withClient(async client => {
    const tools = await client.listTools();
    expect(tools.tools.map(tool => tool.name).sort()).toEqual([
      'get_integration_bundle', 'get_recipe', 'get_snippet', 'get_snippet_file', 'get_snippet_files', 'search_recipes', 'search_snippets',
    ]);
    expect(tools.tools.every(tool => tool.annotations?.readOnlyHint)).toBe(true);
    const call = async (name: string, args: Record<string, unknown>) => result(await client.callTool({ name, arguments: args }));
    const ready = await call('search_snippets', { readiness: 'ready', limit: 2 });
    expect(ready).toHaveLength(2);
    expect(ready.every((item: { readiness: string }) => item.readiness === 'ready')).toBe(true);
    const drafts = await call('search_snippets', { readiness: 'draft', limit: 2 });
    expect(drafts).toHaveLength(2);
    expect(drafts.every((item: { readiness: string }) => item.readiness === 'draft')).toBe(true);
    const hooks = await call('search_snippets', {
      query: 'useClipboard', readiness: 'ready', target: { packageVersions: { react: '17.0.2' } },
    });
    const clipboard = hooks.find((item: { title: string }) => item.title === 'useClipboard');
    expect(clipboard?.compatibility.issues).toEqual([expect.stringContaining('要求>=18.0.0と実バージョン17.0.2が不一致')]);
    const [{ id }] = await call('search_snippets', { query: 'useNeedsVerticalScroll' });
    const detail = await call('get_snippet', { id });
    expect(detail.files.some((file: { name: string }) => file.name === 'elementNeedsVerticalScroll.ts')).toBe(true);
    const file = await call('get_snippet_file', { id, filename: 'useNeedsVerticalScroll.ts' });
    expect(file.code).toContain('export function useNeedsVerticalScroll');
    const bundle = await call('get_integration_bundle', { ids: [id], target: { framework: 'nextjs', runtime: 'browser' } });
    expect(bundle.guides[0].markdown).toContain("'use client'");
    expect(bundle.usageTemplate.snippets[0].id).toBe(id);
    expect(bundle.placement.files.every((file: { stagingPath: string }) => file.stagingPath.startsWith('snippets/' + id + '/'))).toBe(true);
    const denied = await client.callTool({ name: 'get_snippet_file', arguments: { id, filename: '../../package.json' } });
    expect(denied.isError).toBe(true);
  });
}, 15000);

it('discovers the implementation prompt and runs pinned source obtained over stdio in a fresh consumer', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'snippets-mcp-consumer-'));
  try {
    await withClient(async client => {
      const { prompts } = await client.listPrompts();
      expect(prompts.map(prompt => prompt.name)).toContain('implement_with_snippets');
      const task = '非rootのコンテナでPythonを実行したい';
      const prompt = await client.getPrompt({ name: 'implement_with_snippets', arguments: { task } });
      expect(prompt.messages[0].content).toMatchObject({ type: 'text', text: expect.stringContaining(task) });
      const call = async (name: string, args: Record<string, unknown>) => result(await client.callTool({ name, arguments: args }));
      const results = await call('search_snippets', { query: task, readiness: 'ready', language: 'TypeScript', runtime: 'node', limit: 5 });
      const candidate = results.find((entry: { title: string }) => entry.title === 'Docker隔離ジョブの制約付き起動');
      expect(candidate?.match.mode).toBe('segmented');
      const bundle = await call('get_integration_bundle', {
        ids: [candidate.id], target: { runtime: 'node', packages: {} }, format: 'compact',
      });
      expect(bundle.guides).toEqual([]);
      const [manifest] = bundle.manifest;
      expect(manifest).toMatchObject({ id: candidate.id, checks: expect.arrayContaining([expect.any(String)]), exampleFiles: ['example.ts'] });
      const response = await client.callTool({
        name: 'get_snippet_files', arguments: { id: candidate.id, fingerprint: manifest.fingerprint },
      });
      const fetched = result(response);
      expect(response.structuredContent).toEqual({ result: fetched });
      expect(fetched.fingerprint).toBe(manifest.fingerprint);
      for (const file of fetched.files) {
        const placement = bundle.placement.files.find((entry: { filename: string }) => entry.filename === file.name);
        const output = join(dir, placement.stagingPath);
        await mkdir(dirname(output), { recursive: true });
        await writeFile(output, file.code);
      }
      const fixture = (name: string) => readFile(resolve('examples/docker-isolated-job-argv/samples', name + '.json'), 'utf8');
      const sample = await fixture('scenario');
      const rejected = await fixture('rejected');
      const entry = join(dir, 'demo.mjs');
      await build({
        stdin: {
          contents: [
            "import assert from 'node:assert/strict';",
            "import { run } from './snippets/" + candidate.id + "/example.ts';",
            'assert.throws(() => run(' + rejected + '), /image not approved/);',
            'console.log(JSON.stringify(run(' + sample + ')));',
          ].join('\n'),
          resolveDir: dir, loader: 'ts',
        },
        bundle: true, platform: 'node', format: 'esm', outfile: entry,
      });
      const argv = JSON.parse(execFileSync(process.execPath, [entry], { cwd: dir, encoding: 'utf8' }));
      expect(argv).toEqual(expect.arrayContaining(['--network=none', '--read-only', '--user=65532:65532']));
      expect(argv.at(-1)).toBe('hello; world');
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}, 15000);

it('checks the full dependency set and resolved package versions over stdio', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'snippets-mcp-dependencies-'));
  try {
    const store = new CatalogStore(dir);
    const ranges = ['^18 || ^19', '^19 || ^20', '^18 || ^20'];
    const ids = await Promise.all(ranges.map(async (range, index) => {
      const snippet = normalizeSnippet({
        id: `550e8400-e29b-41d4-a716-44665544000${index}`,
        title: `React helper ${index}`, description: '', technologies: [], category: 'Utilities', tags: [],
        favorite: false, createdAt: '', updatedAt: '', revision: 1,
        files: [
          { name: 'helper.ts', language: 'typescript', code: 'export const value = 1;' },
          { name: 'example.ts', language: 'typescript', role: 'example', code: '' },
        ],
        reuse: {
          ...defaultReuse('React helper'), status: 'ready', runtime: 'universal',
          useCases: ['React component'], steps: ['Import the helper'], checks: ['Render the component'],
          exampleFiles: ['example.ts'], dependencies: [{ name: 'react', range, kind: 'peer', notes: '' }],
        },
      });
      await store.write(snippet);
      return snippet.id;
    }));

    await withClient(async client => {
      const call = async (name: string, args: Record<string, unknown>) => result(await client.callTool({ name, arguments: args }));
      const bundle = (ids: string[], target?: object) => call('get_integration_bundle', { ids, target, format: 'compact' });
      const pair = ids.slice(0, 2);
      expect((await bundle(pair)).conflicts).toEqual([]);
      expect((await bundle(ids)).conflicts).toEqual([expect.stringContaining('全要件を満たすバージョンがありません')]);
      const packages = { react: '^18 || ^20' };
      expect((await bundle(pair, { packages })).conflicts).toEqual([expect.stringContaining('対象^18 || ^20')]);
      const resolved = await bundle(pair, { packageVersions: { react: '19.2.7' } });
      expect(resolved.conflicts).toEqual([]);
      expect(resolved.compatibility).toEqual(pair.map(id => expect.objectContaining({ id, status: 'no-known-conflict', issues: [] })));
      expect((await bundle(pair, { packages, packageVersions: { react: '19.2.7' } })).compatibility[0].issues)
        .toEqual([expect.stringContaining('利用先の宣言')]);

      const [candidate] = await call('search_snippets', {
        query: 'React helper 0', readiness: 'ready', target: { packageVersions: { react: '20.0.0' } },
      });
      expect(candidate.id).toBe(ids[0]);
      expect(candidate.compatibility.issues).toEqual([expect.stringContaining('実バージョン20.0.0が不一致')]);
      const invalid = await client.callTool({
        name: 'get_integration_bundle', arguments: { ids: pair, target: { packageVersions: { react: '^19' } } },
      });
      expect(invalid.isError).toBe(true);
    }, dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}, 15000);

it('exposes recipes, resources, extra prompts and convention-aware files over stdio', async () => {
  await withClient(async client => {
    const call = async (name: string, args: Record<string, unknown>) => result(await client.callTool({ name, arguments: args }));
    const { prompts } = await client.listPrompts();
    expect(prompts.map(p => p.name)).toEqual(expect.arrayContaining(['implement_with_snippets', 'review_with_snippets', 'migrate_to_snippet', 'add_tests_for_snippet']));
    const prompt = await client.getPrompt({ name: 'add_tests_for_snippet', arguments: { snippet: 'jwt' } });
    expect(prompt.messages[0].content).toMatchObject({ text: expect.stringContaining('jwt') });

    const { resourceTemplates } = await client.listResourceTemplates();
    expect(resourceTemplates.map(t => t.uriTemplate)).toEqual(expect.arrayContaining(['snippet://{id}', 'recipe://{name}']));
    const [jwt] = await call('search_snippets', { query: 'jwt', hasTests: true, verifiedOnly: true });
    const guideResource = await client.readResource({ uri: `snippet://${jwt.id}` });
    expect(guideResource.contents[0]).toMatchObject({ mimeType: 'text/markdown', text: expect.stringContaining('## 検証記録') });
    const recipes = await client.readResource({ uri: 'recipe://a2a-agent-card-skill-endpoint' });
    expect(JSON.parse((recipes.contents[0] as { text: string }).text).parts.length).toBeGreaterThan(0);
    expect((await client.listResources()).resources.some(r => r.uri === `snippet://${jwt.id}`)).toBe(true);

    const found = await call('search_recipes', { query: 'Docker 隔離ジョブ', limit: 3 });
    expect(found[0].parts.length).toBeGreaterThan(0);
    const recipe = await call('get_recipe', { name: found[0].name });
    expect(recipe.workflow.length).toBeGreaterThan(0);
    expect((await client.callTool({ name: 'get_recipe', arguments: { name: found[0].name, includeFiles: ['package.json'] } })).isError).toBe(true);

    const { fingerprint } = await call('get_snippet', { id: jwt.id });
    const files = await call('get_snippet_files', {
      id: jwt.id, fingerprint, filenames: ['jwt.test.ts'], conventions: { testRunner: 'jest', fileNaming: 'kebab-case' },
    });
    expect(files.files[0].code).not.toContain('vitest');
    expect(files.adaptation.applied.length).toBeGreaterThan(0);
    const detail = await call('get_snippet', { id: jwt.id });
    expect(detail.runtimeSupport.workers).toBeTruthy();
  });
}, 20000);
