export type TabularGranularity = 'row' | 'column' | 'sheet' | 'file' | 'legacy';
export type HeaderMode = 'auto' | 'true' | 'false';

export const TABULAR_GRANULARITIES: readonly TabularGranularity[] = [
  'row',
  'column',
  'sheet',
  'file',
  'legacy',
];

export const HEADER_MODES: readonly HeaderMode[] = ['auto', 'true', 'false'];

export function parseTabularGranularity(value: unknown): TabularGranularity | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const s = String(value).trim() as TabularGranularity;
  return TABULAR_GRANULARITIES.includes(s) ? s : undefined;
}

export function parseHeaderMode(value: unknown): HeaderMode | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const s = String(value).trim() as HeaderMode;
  return HEADER_MODES.includes(s) ? s : undefined;
}
