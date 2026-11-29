/**
 * 宛名の敬称（様・御中・殿 など）の付け方。外部ライブラリ不要。請求書・送付状・封筒・メールの宛名に使う。
 * - 個人宛て（担当者名がある）は「様」。会社・部署宛て（担当者名がない）は「御中」。担当者がいるときに会社名へ「御中」は付けない
 * - 役職は氏名の前に置き、敬称は氏名の後ろにだけ付ける（役職に「様」は付けない）
 * - すでに敬称が付いている名前には重ねない（様様・御中様を防ぐ）。「御中」と「様」が両方付いたものは、人宛てなら「様」に直す
 */
export class AddresseeError extends Error {}
const fail = (m: string): never => { throw new AddresseeError(m); };

const HONORIFICS = ['御中', '様', '殿', '先生', '各位'] as const;
export type Honorific = (typeof HONORIFICS)[number];

/** 末尾の敬称を外した名前と、付いていた敬称（なければ null）。 */
export function stripHonorific(text: string): { name: string; honorific: Honorific | null } {
  let name = text.trim();
  let found: Honorific | null = null;
  for (let again = true; again; ) {
    again = false;
    for (const h of HONORIFICS) {
      if (name.endsWith(h) && name.length > h.length) { name = name.slice(0, -h.length).trimEnd(); found ??= h; again = true; }
    }
  }
  return { name, honorific: found };
}

export type AddresseeInput = { organization?: string; department?: string; title?: string; person?: string; /** 個人宛ての敬称（既定 様）。 */ honorific?: Exclude<Honorific, '御中' | '各位'> };

/** 宛名の行（会社 → 部署 → 役職+氏名+敬称）を返す。担当者がなければ最後の行に御中。 */
export function composeAddressee(a: AddresseeInput): { lines: string[]; oneLine: string } {
  const org = a.organization?.trim() ?? '', dept = a.department?.trim() ?? '', title = a.title?.trim() ?? '', person = a.person?.trim() ?? '';
  if (!org && !dept && !person) fail('会社名・部署名・氏名のいずれかが必要です');
  if (title && !person) fail('役職だけの宛名には、氏名が必要です');
  const lines: string[] = [];
  if (person) {
    const { name } = stripHonorific(person);
    if (!name) fail('氏名が空です');
    if (org) lines.push(stripHonorific(org).name);
    if (dept) lines.push(stripHonorific(dept).name);
    lines.push(`${title ? stripHonorific(title).name + ' ' : ''}${name} ${a.honorific ?? '様'}`);
  } else {
    const parts = [org && stripHonorific(org).name, dept && stripHonorific(dept).name].filter(Boolean) as string[];
    parts[parts.length - 1] += ' 御中';
    lines.push(...parts);
  }
  return { lines, oneLine: lines.join(' ') };
}
