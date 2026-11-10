import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
const directory = await mkdtemp(join(tmpdir(), "snippet-browser-"));
const env = {
  ...process.env,
  SNIPPETS_DIR: directory,
  PORT: "20180",
  WEB_PORT: "10083",
};
const backend = spawn(
  process.execPath,
  ["--import", "tsx", "backend/src/index.ts"],
  { env, stdio: ["ignore", "pipe", "inherit"] },
);
backend.stdout.pipe(process.stdout);
const children = [backend];
let stopping = false;
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  await Promise.all(
    children.map(
      (child) =>
        new Promise((resolve) => {
          if (child.exitCode !== null || child.signalCode !== null)
            return resolve();
          child.once("exit", resolve);
          child.kill("SIGTERM");
        }),
    ),
  );
  await rm(directory, { recursive: true, force: true });
  process.exit(code);
}
for (const child of children)
  child.on("exit", (code) => {
    if (!stopping) void stop(code || 1);
  });
process.on("SIGTERM", () => void stop());
process.on("SIGINT", () => void stop());

await new Promise((resolve, reject) => {
  const timer = setTimeout(
    () => reject(new Error("API startup timed out")),
    15000,
  );
  backend.stdout.once("data", () => {
    clearTimeout(timer);
    resolve();
  });
  backend.once("exit", () => {
    clearTimeout(timer);
    reject(new Error("API exited before startup"));
  });
});
const frontend = spawn(
  process.execPath,
  ["node_modules/vite/bin/vite.js", "--config", "frontend/vite.config.ts"],
  { env, stdio: "inherit" },
);
children.push(frontend);
frontend.on("exit", (code) => {
  if (!stopping) void stop(code || 1);
});
