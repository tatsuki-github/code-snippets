import { buildTeamsRequestCard, postTeamsWorkflowCard } from './teamsWorkflowCard';

export async function notify(webhookUrl: string) {
  const card = buildTeamsRequestCard({
    reference: 'REQ-1042',
    summary: '備品の購入申請',
    detailUrl: 'https://requests.example.com/requests/REQ-1042',
  }, 'https://requests.example.com');
  await postTeamsWorkflowCard(webhookUrl, card);
}
