import { it, expect } from 'vitest';
import { spawn } from 'node:child_process';
import { request } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { normalizeSnippet } from '../shared/snippet';
import { analyzeFiles } from '../backend/src/catalog/analyze';

const get = (host: string) => new Promise<number>((res, rej) => {
  const r = request({ host: '127.0.0.1', port: 20083, path: '/api/snippets', headers: { Host: host } }, (m) => { m.resume(); res(m.statusCode ?? 0); });
  r.on('error', rej); r.end();
});

it('API は Host がローカル以外のリクエスト（DNS リバインディング）を拒否する', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'snippet-host-'));
  const child = spawn(process.execPath, [resolve('node_modules/tsx/dist/cli.mjs'), resolve('backend/src/index.ts')], { env: { ...process.env, PORT: '20083', SNIPPETS_DIR: dir }, stdio: 'pipe' });
  try {
    await new Promise((ok, ng) => { child.stdout.once('data', ok); child.once('exit', (c) => ng(Error(`server failed (${c})`))); setTimeout(() => ng(Error('startup timed out')), 15000).unref(); });
    expect(await get('evil.example.com:20083')).toBe(403);
    expect(await get('127.0.0.1:20083')).toBe(200);
    expect(await get('localhost:10081')).toBe(200);
  } finally {
    child.kill();
    await new Promise<void>((r) => (child.exitCode !== null ? r() : child.once('exit', () => r())));
    await rm(dir, { recursive: true, force: true });
  }
}, 20000);

it('normalizeSnippet: files に null が混ざっても TypeError ではなく検証エラーになる', () => {
  expect(() => normalizeSnippet({ title: 't', description: '', technologies: [], category: 'x', tags: [], files: [null], favorite: false, id: '11111111-1111-4111-8111-111111111111', createdAt: '', updatedAt: '', revision: 1 })).toThrow(/Invalid input|expected object/i);
});

it('analyze: Python の import os, sys は os を依存として数える', () => {
  const r = analyzeFiles([{ name: 'a.py', language: 'python', code: 'import os, sys\n', role: 'implementation' }]);
  expect(r.imports).toContain('os');
});

it('analyze: Go・Java・Kotlin・Swift の import を言語ごとに読む（Python の規則で "fmt" や ( を依存にしない）', () => {
  const imports = (name: string, code: string) => analyzeFiles([{ name, language: 'x', code, role: 'implementation' }]).imports;
  expect(imports('a.go', 'package x\nimport "fmt"\nimport (\n  "net/http"\n  str "strings"\n  _ "embed"\n)\nfunc A() {}')).toEqual(['fmt', 'net/http', 'strings', 'embed']);
  expect(imports('A.java', 'import java.util.List;\nimport static org.junit.Assert.assertEquals;\nimport java.io.*;')).toEqual(['java.util.List', 'org.junit.Assert.assertEquals', 'java.io']);
  expect(imports('a.kt', 'import kotlinx.coroutines.flow.Flow\nimport a.B as C')).toEqual(['kotlinx.coroutines.flow.Flow', 'a.B']);
  expect(imports('a.swift', 'import Foundation')).toEqual(['Foundation']);
  expect(imports('run.sh', 'import foo')).toEqual([]);
});
