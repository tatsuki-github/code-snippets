export function inspectEdifactDesadv(input: string) {
  const hasAdvice = input.startsWith('UNA');
  const [component, field, , release, , end] = hasAdvice ? input.slice(3, 9) : ":+.? '";
  if (!end || new Set([component, field, release, end]).size !== 4 ||
      [component, field, release, end].some((char) => /\s/.test(char))) throw new SyntaxError('Invalid EDIFACT UNA');
  const segments: string[][][] = [];
  let segment: string[][] = [];
  let element: string[] = [];
  let value = '';
  let escaped = false;
  const finish = () => { element.push(value); segment.push(element); element = []; value = ''; };
  for (const char of input.slice(hasAdvice ? 9 : 0)) {
    if (escaped) { value += char; escaped = false; continue; }
    if (char === release) escaped = true;
    else if (char === component) { element.push(value); value = ''; }
    else if (char === field) finish();
    else if (char === end) { finish(); segments.push(segment); segment = []; }
    else if ((char !== '\r' && char !== '\n') || segment.length || element.length || value) value += char;
  }
  if (escaped || segment.length || element.length || value) throw new SyntaxError('Unterminated EDIFACT segment');
  const first = segments[0], last = segments.at(-1);
  const ref = first?.[1]?.[0];
  if (first?.[0]?.[0] !== 'UNH' || !ref || first[2]?.[0] !== 'DESADV' ||
      last?.[0]?.[0] !== 'UNT' || last[2]?.[0] !== ref || !/^\d+$/.test(last[1]?.[0] ?? '') ||
      Number(last[1][0]) !== segments.length) throw new SyntaxError('Invalid EDIFACT UNH or UNT');
  const body = segments.slice(1, -1);
  if (body.some((row) => row[0]?.[0] === 'UNH' || row[0]?.[0] === 'UNT')) throw new SyntaxError('Nested EDIFACT message');
  const documents = body.filter((row) => row[0]?.[0] === 'BGM');
  const document = documents[0]?.[2]?.[0];
  if (documents.length !== 1 || !document) throw new SyntaxError('Missing or duplicate EDIFACT BGM');
  return { reference: ref, document, segments: segments.length };
}
