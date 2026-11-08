/** 日本の住所・位置情報の基本部品: 都道府県コード（JIS X 0401）と住所の先頭分割、全国地方公共団体コード（検査数字）、住所の表記ゆれ正規化、2 点間距離・半径内判定・近傍検索。 */
export const PREFECTURES = [
  '北海道', '青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県', '茨城県', '栃木県', '群馬県', '埼玉県', '千葉県', '東京都', '神奈川県', '新潟県', '富山県', '石川県', '福井県', '山梨県', '長野県', '岐阜県', '静岡県', '愛知県', '三重県',
  '滋賀県', '京都府', '大阪府', '兵庫県', '奈良県', '和歌山県', '鳥取県', '島根県', '岡山県', '広島県', '山口県', '徳島県', '香川県', '愛媛県', '高知県', '福岡県', '佐賀県', '長崎県', '熊本県', '大分県', '宮崎県', '鹿児島県', '沖縄県',
] as const;

/** 都道府県コード 1〜47 → 名称。範囲外は null。 */
export const prefectureName = (code: number): string | null => (Number.isInteger(code) && code >= 1 && code <= 47 ? PREFECTURES[code - 1]! : null);
/** 名称（「東京」「東京都」どちらも可）→ コード。曖昧（京都/東京の部分一致など）は完全一致を優先。無ければ null。 */
export function prefectureCode(name: string): number | null {
  const s = name.normalize('NFKC').trim();
  const i = PREFECTURES.findIndex((p) => p === s || (s.length >= 2 && p.slice(0, -1) === s)); // 「東京」→東京都、「京都」→京都府
  return i >= 0 ? i + 1 : null;
}

/** 住所の先頭の都道府県を分ける。先頭が都道府県でなければ prefecture は null で address をそのまま返す。 */
export function splitPrefecture(address: string): { prefecture: (typeof PREFECTURES)[number] | null; rest: string } {
  const s = address.normalize('NFKC').trim();
  const p = PREFECTURES.find((x) => s.startsWith(x));
  return p ? { prefecture: p, rest: s.slice(p.length).trim() } : { prefecture: null, rest: s };
}

/** 住所の表記ゆれ（全角英数・各種ハイフン・空白・「丁目/番/号」）を揃える。例: "東京都千代田区１－２－３" → "東京都千代田区1-2-3"。 */
export function normalizeAddress(address: string): string {
  return address
    .normalize('NFKC')
    .replace(/[‐‑–—−─━]/g, '-') // 各種ダッシュをハイフンへ
    .replace(/(?<=\d)[ーｰ](?=\d)/g, '-') // 数字に挟まれた長音はハイフン扱い（カタカナ語の「ー」は触らない）
    .replace(/(\d+)丁目(\d+)番(?:地)?(\d+)号/g, '$1-$2-$3')
    .replace(/(\d+)丁目(\d+)番(?:地)?/g, '$1-$2')
    .replace(/(\d+)番地?(\d+)号/g, '$1-$2')
    .replace(/[\s　]+/g, ' ')
    .trim();
}

/** 全国地方公共団体コード 5 桁に検査数字を付けた 6 桁が正しいか。例: 131016（千代田区）。 */
export function isValidLocalGovCode(code: string): boolean {
  if (!/^\d{6}$/.test(code)) return false;
  const w = [6, 5, 4, 3, 2];
  const sum = w.reduce((a, x, i) => a + x * Number(code[i]), 0);
  return Number(code[5]) === (11 - (sum % 11)) % 10;
}
/** 5 桁のコードへ検査数字を付けて 6 桁にする。 */
export function withLocalGovCheckDigit(code5: string): string {
  if (!/^\d{5}$/.test(code5)) throw new RangeError('code must be 5 digits');
  const w = [6, 5, 4, 3, 2];
  const sum = w.reduce((a, x, i) => a + x * Number(code5[i]), 0);
  return code5 + String((11 - (sum % 11)) % 10);
}

export type LatLng = { lat: number; lng: number };
export const isValidLatLng = (p: LatLng) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;

/** 2 点間の大円距離（メートル、ハーサイン公式）。誤差は最大 0.5% 程度で、店舗検索・配送エリア判定には十分。経路距離ではない。 */
export function distanceMeters(a: LatLng, b: LatLng): number {
  if (!isValidLatLng(a) || !isValidLatLng(b)) throw new RangeError('invalid coordinates');
  const R = 6_371_008.8;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
export const withinRadius = (center: LatLng, p: LatLng, meters: number) => distanceMeters(center, p) <= meters;

/** 近い順に limit 件（maxMeters 以内）。距離を付けて返す。数千件までの全件走査向け。 */
export function nearest<T extends LatLng>(origin: LatLng, items: readonly T[], o: { limit?: number; maxMeters?: number } = {}): (T & { distance: number })[] {
  return items
    .map((it) => ({ ...it, distance: distanceMeters(origin, it) }))
    .filter((x) => x.distance <= (o.maxMeters ?? Infinity))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, o.limit ?? 10);
}
