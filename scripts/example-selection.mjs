import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

export const representatives = [
  "invoice-admin",
  "salon-booking",
  "knowledge-chat",
  "docker-isolated-job-argv",
];
export function exampleInventory(root = ".") {
  return readdirSync(join(root, "examples"), { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        existsSync(join(root, "examples", entry.name, "package-lock.json")),
    )
    .map((entry) => entry.name)
    .sort();
}
export function selectExamples(paths, root = ".") {
  const available = exampleInventory(root);
  const selected = new Set();
  const changedIds = new Set(
    paths.flatMap(
      (path) => path.match(/^data\/snippets\/([^/]+)\.json$/)?.slice(1) ?? [],
    ),
  );
  const sharedChange = paths.some(
    (path) =>
      /^(backend|shared|mcp|frontend|scripts|tests|e2e|\.github)\//.test(
        path,
      ) ||
      /^(package(-lock)?\.json|tsconfig\.json|vitest\.config\.ts)$/.test(path),
  );
  if (sharedChange || changedIds.size)
    for (const name of representatives)
      if (available.includes(name)) selected.add(name);
  for (const name of available) {
    if (paths.some((path) => path.startsWith(`examples/${name}/`)))
      selected.add(name);
    const usage = join(root, "examples", name, "snippet-usage.json");
    if (changedIds.size && existsSync(usage)) {
      const records = JSON.parse(readFileSync(usage, "utf8")).snippets;
      if (records.some((record) => changedIds.has(record.id)))
        selected.add(name);
    }
  }
  return [...selected].sort();
}
export function exampleMatrix(names, shards = 8) {
  const groups = Array.from(
    { length: Math.min(shards, names.length) },
    () => [],
  );
  names.forEach((name, index) => groups[index % groups.length].push(name));
  return {
    include: groups.map((projects, index) => ({ shard: index + 1, projects })),
  };
}
