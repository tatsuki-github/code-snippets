import { readFile } from 'node:fs/promises';
import { buildTeamsRequestCard, postTeamsWorkflowCard, type TeamsRequest } from './lib/teamsWorkflowCard';

async function run(path = process.argv[2] ?? 'samples/scenario.json') {
  const input = JSON.parse(await readFile(path, 'utf8')) as { request: TeamsRequest; allowedDetailOrigin: string };
  const card = buildTeamsRequestCard(input.request, input.allowedDetailOrigin);
  const attempts: { method?: string; redirect?: RequestRedirect; payload: unknown }[] = [];
  await postTeamsWorkflowCard('https://workflow.example.com/trigger', card, {
    fetchImpl: async (_url, init) => {
      attempts.push({
        method: init?.method,
        redirect: init?.redirect,
        payload: JSON.parse(String(init?.body)),
      });
      return new Response(null, { status: 202 });
    },
  });
  return { accepted: true, attempts };
}

run().then((result) => {
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
