type SheetValue = string | number | boolean;

export function buildSheetsRawAppend(spreadsheetId: string, sheetName: string, rows: readonly (readonly SheetValue[])[]) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(spreadsheetId) ||
      typeof sheetName !== 'string' || !sheetName.trim() || /[\u0000-\u001f\u007f]/.test(sheetName)) {
    throw new TypeError('Invalid Google Sheets destination');
  }
  const width = rows[0]?.length ?? 0;
  if (!width || !rows.every((row) => row.length === width && row.every((value) =>
    typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value)))) {
    throw new TypeError('Invalid Google Sheets rows');
  }
  const range = "'" + sheetName.replace(/'/g, "''") + "'!A1";
  const path = '/v4/spreadsheets/' + spreadsheetId + '/values/' + encodeURIComponent(range) + ':append';
  return {
    method: 'POST',
    url: 'https://sheets.googleapis.com' + path + '?valueInputOption=RAW&insertDataOption=INSERT_ROWS',
    body: { majorDimension: 'ROWS', values: rows.map((row) => [...row]) },
  };
}
