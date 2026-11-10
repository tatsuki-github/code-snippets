import { parseCsvObjects } from './csv';

export function verifyPortRoute(csv: string, codes: readonly string[], acceptedStatuses: ReadonlySet<string>) {
  const rows = parseCsvObjects(csv, { quotes: 'strict', maxRows: 250_000 });
  const locations = new Map<string, { name: string; port: boolean; status: string; deleted: boolean }>();
  for (const row of rows) {
    const code = row.Country + row.Location;
    if (!/^[A-Z]{2}[A-Z0-9]{3}$/.test(code) || !row.Name ||
        !/^[01-7B-]{8}$/.test(row.Function) || !/^[A-Z]{2}$/.test(row.Status) ||
        locations.has(code)) throw new SyntaxError('Invalid or duplicate UN/LOCODE');
    locations.set(code, { name: row.Name, port: row.Function[0] === '1', status: row.Status, deleted: row.Change === 'X' });
  }
  return codes.map((value) => {
    const code = value.replace(/ /g, '').toUpperCase();
    const row = locations.get(code);
    if (!row) return { code, decision: 'unknown' };
    const decision = row.deleted ? 'deleted' : !row.port ? 'not-port' : acceptedStatuses.has(row.status) ? 'ok' : 'review';
    return { code, name: row.name, decision };
  });
}
