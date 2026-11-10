import { readFile } from 'node:fs/promises';
import { selectGitLabDeploy, type GitLabPush } from './lib/gitlabPushHook';

export function run({ payload, token }: { payload: GitLabPush; token: string }) {
  const config = { token: 'fixture-token', projectId: 7, branch: 'main' };
  const headers = { token, event: 'Push Hook' };
  return {
    current: selectGitLabDeploy(payload, headers, config),
    deleted: selectGitLabDeploy({ ...payload, after: '0'.repeat(40) }, headers, config),
    denied: selectGitLabDeploy(payload, { ...headers, token: 'wrong' }, config),
  };
}

async function main() {
  const path = process.argv[2] ?? 'samples/scenario.json';
  const result = await run(JSON.parse(await readFile(path, 'utf8')));
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
