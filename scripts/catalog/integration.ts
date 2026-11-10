/** Fresh Vite/Next/Node consumers, populated through the public stdio MCP tools. */
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { CatalogStore, projectRoot } from "../../backend/src/catalog/store";
import { fingerprint } from "../../backend/src/catalog/analyze";
import { build } from "esbuild";
import assert from "node:assert/strict";
const dir = await mkdtemp(join(tmpdir(), "snippet-consumer-"));
console.log("Fresh consumer:", dir);
const packageVersion = async (name: string) =>
  JSON.parse(
    await readFile(
      join(projectRoot, "node_modules", name, "package.json"),
      "utf8",
    ),
  ).version as string;
const dependencies = Object.fromEntries(
  await Promise.all(
    [
      "react",
      "react-dom",
      "vite",
      "tailwindcss",
      "postcss",
      "typescript",
      "@types/react",
      "@types/react-dom",
      "@types/node",
    ].map(async (name) => [name, await packageVersion(name)]),
  ),
);
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [
    join(projectRoot, "node_modules/tsx/dist/cli.mjs"),
    join(projectRoot, "mcp/index.ts"),
  ],
  cwd: tmpdir(),
  stderr: "pipe",
});
const client = new Client({ name: "fresh-consumer", version: "1" });
async function tool(name: string, args: Record<string, unknown>) {
  const r = await client.callTool({ name, arguments: args });
  if (r.isError) throw Error(JSON.stringify(r));
  const c = r.content as { type: string; text: string }[];
  return JSON.parse(c.find((x) => x.type === "text")!.text);
}
const all = await new CatalogStore().list();
const selected = all.filter((s) =>
  [
    "バリアント付きボタン",
    "ラベル・エラー付き入力",
    "型付きデータテーブル",
    "useOutsideClick",
    "useNeedsVerticalScroll",
    "同時実行数を制限したmap",
  ].includes(s.title),
);
assert.equal(
  selected.length,
  6,
  "All six representative snippets must be present",
);
const run = (command: string, args: string[]) =>
  execFileSync(command, args, {
    cwd: dir,
    stdio: "inherit",
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    timeout: 180000,
  });
// npm の場所: npm 経由で実行していればその実体、なければ Node と同じ場所（Windows）・../lib（macOS/Linux・nvm）の順に探す
const npmCli = [
  process.env.npm_execpath,
  join(dirname(process.execPath), "node_modules/npm/bin/npm-cli.js"),
  join(dirname(process.execPath), "../lib/node_modules/npm/bin/npm-cli.js"),
].find((p) => p && /npm-cli\.js$/.test(p) && existsSync(p));
if (!npmCli)
  throw new Error(
    "npm-cli.js が見つかりません（npm 経由で実行するか、Node と同じ場所に npm を入れてください）",
  );
try {
  await client.connect(transport);
  await tool("search_snippets", { query: "フォーム" });
  const bundle = await tool("get_integration_bundle", {
    ids: selected.map((s) => s.id),
    target: { framework: "vite", runtime: "browser" },
  });
  for (const s of selected) {
    const content = await tool("get_snippet_files", {
      id: s.id,
      fingerprint: fingerprint(s),
    });
    const target = join(dir, "src/library", s.id);
    await mkdir(target, { recursive: true });
    for (const f of content.files)
      await writeFile(join(target, f.name), f.code);
  }
  await writeFile(
    join(dir, "package.json"),
    JSON.stringify({
      name: "snippet-consumer",
      private: true,
      type: "module",
      dependencies: { ...dependencies, next: "16.3.8" },
    }),
  );
  run(process.execPath, [
    npmCli,
    "install",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
  ]);
  await writeFile(
    join(dir, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        target: "ES2022",
        lib: ["DOM", "ES2022"],
        module: "ESNext",
        moduleResolution: "bundler",
        jsx: "react-jsx",
        esModuleInterop: true,
        strict: true,
        skipLibCheck: true,
        noEmit: true,
      },
      include: ["src"],
    }),
  );
  const ui = selected.filter(
    (s) => s.category === "Components" || s.category === "Hooks",
  );
  const demo = `import React from 'react';${ui.map((s, i) => `import Example${i} from './library/${s.id}/Example';`).join("\n")}export default function Demo(){return <main className="space-y-6 p-8">${ui.map((s, i) => `<section><h2>${s.title}</h2><Example${i}/></section>`).join("")}</main>}`;
  await writeFile(join(dir, "src/Demo.tsx"), demo);
  await writeFile(
    join(dir, "src/main.tsx"),
    `import React from 'react';import {createRoot} from 'react-dom/client';import Demo from './Demo';import './style.css';createRoot(document.getElementById('root')!).render(<Demo/>);`,
  );
  await writeFile(
    join(dir, "src/style.css"),
    "@tailwind base;@tailwind components;@tailwind utilities;",
  );
  await writeFile(
    join(dir, "tailwind.config.cjs"),
    `module.exports={content:['./src/**/*.{ts,tsx}'],theme:{extend:{}},plugins:[]}`,
  );
  await writeFile(
    join(dir, "postcss.config.cjs"),
    `module.exports={plugins:{tailwindcss:{}}}`,
  );
  await writeFile(
    join(dir, "index.html"),
    '<div id="root"></div><script type="module" src="/src/main.tsx"></script>',
  );
  run(process.execPath, ["node_modules/typescript/bin/tsc", "--noEmit"]);
  run(process.execPath, ["node_modules/vite/bin/vite.js", "build"]);
  console.log("Vite + Tailwind consumer built");
  const concurrency = selected.find((s) =>
    s.files.some((f) => f.name === "concurrency.ts"),
  )!;
  await writeFile(
    join(dir, "node-check.ts"),
    `import {mapWithConcurrency} from './src/library/${concurrency.id}/concurrency';import assert from 'node:assert/strict';let active=0,peak=0;const values=await mapWithConcurrency([3,2,1],2,async n=>{peak=Math.max(peak,++active);await new Promise(r=>setTimeout(r,n));active--;return n*2});assert.deepEqual(values,[6,4,2]);assert.equal(peak,2);console.log('Node consumer behavior passed');`,
  );
  await build({
    entryPoints: [join(dir, "node-check.ts")],
    bundle: true,
    platform: "node",
    format: "esm",
    outfile: join(dir, "node-check.mjs"),
  });
  run(process.execPath, ["node-check.mjs"]);
  await mkdir(join(dir, "app"));
  await writeFile(
    join(dir, "app/layout.tsx"),
    `import type {ReactNode} from 'react';export default function Layout({children}:{children:ReactNode}){return <html><body>{children}</body></html>}`,
  );
  await writeFile(
    join(dir, "app/page.tsx"),
    `import ClientDemo from './ClientDemo';export default function Page(){return <ClientDemo/>}`,
  );
  await writeFile(
    join(dir, "app/ClientDemo.tsx"),
    `'use client';\n${demo.replaceAll("'./library/", "'../src/library/")}`,
  );
  await writeFile(
    join(dir, "next.config.mjs"),
    'export default {distDir:".next",experimental:{cpus:1}};',
  );
  run(process.execPath, [
    "node_modules/next/dist/bin/next",
    "build",
    "--webpack",
  ]);
  console.log("Next.js client boundary consumer built");
  const checkedAt = new Date().toISOString();
  if (!process.argv.includes("--no-record"))
    for (const s of selected) {
      const environment =
        s === concurrency
          ? `Node ${process.version}; copied through MCP; concurrency/order assertions`
          : `React ${dependencies.react}, Vite ${dependencies.vite}, Tailwind ${dependencies.tailwindcss}, Next.js 16.3.8; fresh consumer build (not a browser interaction test)`;
      await new CatalogStore().recordVerification(
        s.id,
        fingerprint(s),
        {
          kind: "integration",
          environment,
          command: "npm run check:integration",
        },
        checkedAt,
      );
    }
  await writeFile(
    join(dir, ".snippet-usage.json"),
    JSON.stringify(
      {
        ...bundle.usageTemplate,
        snippets: bundle.usageTemplate.snippets.map((s: { id: string }) => ({
          ...s,
          placements: [`src/library/${s.id}`],
          adaptations: ["Next.js: client boundary added in app/ClientDemo.tsx"],
          verification: [
            "TypeScript check",
            "Vite/Tailwind production build",
            "Next.js production build",
            "Node concurrency assertions (concurrency only)",
          ],
        })),
      },
      null,
      2,
    ),
  );
  console.log(
    "Fresh integration successful for",
    selected.length,
    "snippets; usage record generated and checked",
  );
} finally {
  await client.close();
  await transport.close();
  if (!process.env.KEEP_INTEGRATION_DIR)
    await rm(dir, { recursive: true, force: true });
}
