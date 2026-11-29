// アレルゲン表示: 料理・商品の原材料（副原料・加工品の中身を含む）から、含まれるアレルゲンを集計し、
// 「（一部に小麦・卵を含む）」の一括表示、利用者のアレルゲンとの突き合わせ、混入の可能性（コンタミ）の注意を作る。
// 表示義務の品目は法令・告示の改正があるため、品目の一覧は引数で差し替えられる。自己完結（外部依存なし）。

/** 既定の表示義務の品目（食品表示基準の特定原材料。改正の有無は最新の告示で確認し、必要なら差し替える） */
export const DEFAULT_MANDATORY: readonly string[] = [
  "えび",
  "かに",
  "くるみ",
  "小麦",
  "そば",
  "卵",
  "乳",
  "落花生",
];

export interface Ingredient {
  name: string;
  /** この原材料自体が含むアレルゲン */
  allergens?: readonly string[];
  /** 加工品などの中身（再帰的に集計する） */
  parts?: readonly Ingredient[];
}

export interface Dish {
  name: string;
  ingredients: readonly Ingredient[];
  /** 同じ設備・調理器具を使う他の品目のアレルゲン（混入の可能性） */
  sharedEquipmentAllergens?: readonly string[];
}

export interface AllergenReport {
  /** 含むアレルゲン（表示義務の品目を先に、50 音順） */
  contains: string[];
  /** 義務ではないが含むもの（推奨品目など） */
  otherContains: string[];
  /** 混入の可能性（「本製品は〜を使用した設備で製造」） */
  mayContain: string[];
  /** 一括表示の文 */
  label: string;
  /** 注意書きの文（混入の可能性があれば） */
  caution: string;
}

export class AllergenError extends Error {}

function collect(ing: Ingredient, out: Set<string>, depth: number): void {
  if (depth > 10)
    throw new AllergenError(`原材料の入れ子が深すぎます: ${ing.name}`);
  for (const a of ing.allergens ?? []) out.add(a.trim());
  for (const p of ing.parts ?? []) collect(p, out, depth + 1);
}

export function buildAllergenReport(
  dish: Dish,
  mandatory: readonly string[] = DEFAULT_MANDATORY,
): AllergenReport {
  const found = new Set<string>();
  for (const ing of dish.ingredients) collect(ing, found, 0);
  found.delete("");
  const mand = new Set(mandatory);
  const sort = (xs: Iterable<string>) =>
    [...xs].sort((a, b) => a.localeCompare(b, "ja"));
  const contains = sort([...found].filter((a) => mand.has(a)));
  const otherContains = sort([...found].filter((a) => !mand.has(a)));
  const mayContain = sort(
    (dish.sharedEquipmentAllergens ?? [])
      .map((a) => a.trim())
      .filter((a) => a !== "" && !found.has(a)),
  );
  const label =
    contains.length > 0 ? `（一部に${contains.join("・")}を含む）` : "";
  const caution =
    mayContain.length > 0
      ? `本品は${mayContain.join("・")}を使用した設備で調理しています。`
      : "";
  return { contains, otherContains, mayContain, label, caution };
}

export interface MenuCheck {
  dish: string;
  /** 利用者のアレルゲンを含む（食べられない） */
  unsafe: string[];
  /** 混入の可能性だけがある（要確認） */
  risky: string[];
}

/** 利用者のアレルゲンと、メニューの各料理を突き合わせる。含む・混入の可能性の両方を見る（表記ゆれは trim のみ）。 */
export function checkMenuForPerson(
  dishes: readonly Dish[],
  personAllergens: readonly string[],
  mandatory: readonly string[] = DEFAULT_MANDATORY,
): { safe: string[]; risky: MenuCheck[]; unsafe: MenuCheck[] } {
  const mine = new Set(personAllergens.map((a) => a.trim()).filter(Boolean));
  const safe: string[] = [];
  const risky: MenuCheck[] = [];
  const unsafe: MenuCheck[] = [];
  for (const d of dishes) {
    const r = buildAllergenReport(d, mandatory);
    const all = [...r.contains, ...r.otherContains];
    const hit = all.filter((a) => mine.has(a));
    const may = r.mayContain.filter((a) => mine.has(a));
    if (hit.length > 0) unsafe.push({ dish: d.name, unsafe: hit, risky: may });
    else if (may.length > 0)
      risky.push({ dish: d.name, unsafe: [], risky: may });
    else safe.push(d.name);
  }
  return { safe, risky, unsafe };
}
