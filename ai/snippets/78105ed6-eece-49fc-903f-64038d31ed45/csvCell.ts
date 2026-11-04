export function wrapInvoiceCsvValue(value: string | number): string {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}
