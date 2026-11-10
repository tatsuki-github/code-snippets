import { buildSheetsRawAppend } from './sheetsRawAppend';

export function run(s: { sheet: string; rows: (string | number | boolean)[][] }) {
  return buildSheetsRawAppend('fixture-sheet', s.sheet, s.rows);
}
