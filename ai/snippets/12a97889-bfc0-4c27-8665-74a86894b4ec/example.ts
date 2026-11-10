import { pseudonymizeChatExport } from './chatExportPseudonyms';

export async function run(s: { rows: Parameters<typeof pseudonymizeChatExport>[0] }) {
  const rows = await pseudonymizeChatExport(s.rows, 'a', 'fixture-export-key');
  return { sameParticipant: rows.length === 2 && rows[0].participant === rows[1].participant, text: rows.map((row) => row.text) };
}
