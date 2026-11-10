type Field = { id: string; required: boolean; options?: string[]; maxChars?: number };
type Form = { id: string; revision: number; fields: Field[] };
type Submission = { id: string; revision: number; values: Record<string, unknown> };

export function admitWorkflowApprovalForm(form: Form, response: Submission) {
  if (!form.id || !Number.isSafeInteger(form.revision) || form.revision < 1 ||
      response.id !== form.id || response.revision !== form.revision) throw new TypeError('Stale workflow form');
  const ids = new Set(form.fields.map(({ id }) => id));
  if (ids.size !== form.fields.length || Object.keys(response.values).some((id) => !ids.has(id))) throw new TypeError('Unknown workflow form field');
  const accepted: [string, string][] = [];
  for (const field of form.fields) {
    const max = field.maxChars ?? 500;
    if (!/^[a-z][a-z0-9_-]{0,63}$/.test(field.id) || !Number.isSafeInteger(max) || max < 1 || max > 2000) {
      throw new TypeError('Invalid workflow form field');
    }
    const value = Object.hasOwn(response.values, field.id) ? response.values[field.id] : undefined;
    if ((value === undefined || value === '') && !field.required) continue;
    if (typeof value !== 'string' || !value.trim() || value.length > max ||
        (field.options !== undefined && !field.options.includes(value))) throw new TypeError('Invalid workflow form answer');
    accepted.push([field.id, value]);
  }
  return Object.fromEntries(accepted);
}
