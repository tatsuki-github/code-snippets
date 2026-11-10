type Field = { id: string; question: string; options: string[] };

export function clarifyAssistantTask(fields: Field[], candidates: Record<string, string[]>) {
  const seen = new Set<string>();
  const values: Record<string, string> = Object.create(null);
  const questions: { id: string; question: string }[] = [];
  for (const { id, question, options } of fields) {
    if (!id || !question || !options.length || seen.has(id)) throw new Error('Invalid clarification schema');
    seen.add(id);
    const choices = Object.hasOwn(candidates, id) ? candidates[id] : [];
    if (!Array.isArray(choices) || choices.some((choice) => typeof choice !== 'string')) throw new TypeError('Invalid candidates');
    const distinct = [...new Set(choices)];
    if (distinct.length === 1 && options.includes(distinct[0])) values[id] = distinct[0];
    else questions.push({ id, question });
  }
  return questions.length ? { state: 'clarify', questions } : { state: 'ready', values };
}
