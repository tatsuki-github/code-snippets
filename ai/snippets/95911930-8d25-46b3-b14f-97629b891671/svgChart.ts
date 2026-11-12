/**
 * 棒・折れ線・円グラフを SVG の文字列として作る。外部ライブラリなし・DOM 不要で、サーバーでもブラウザでも同じ結果になる。
 * レポートの HTML / メール / PDF への埋め込み、管理画面のグラフ表示に使う。ラベルはエスケープし、読み上げ用の title / desc を付ける。
 * 操作（ホバー・ズーム）やアニメーションは持たない。大量の点（数千以上）や複雑な軸（対数・2 軸・日時の自動目盛り）は専用ライブラリを使う。
 */
export type Series = { name: string; values: readonly (number | null)[] };
export type ChartOptions = {
  title?: string;
  /** 横軸の項目名。各系列の values と同じ長さにする。 */
  categories: readonly string[];
  series: readonly Series[];
  width?: number;
  height?: number;
  /** 縦軸の値の表示（既定は 3 桁区切り）。 */
  formatValue?: (value: number) => string;
  /** 縦軸の単位などの説明（例: '円'）。 */
  yLabel?: string;
  colors?: readonly string[];
};
export type BarOptions = ChartOptions & { stacked?: boolean };
export type PieOptions = { title?: string; slices: readonly { label: string; value: number }[]; width?: number; height?: number; donut?: boolean; formatValue?: (value: number) => string; colors?: readonly string[] };
export class ChartError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ChartError';
  }
}

/** 色覚の違いがあっても区別しやすい配色（Okabe-Ito）。 */
export const PALETTE = ['#0072B2', '#E69F00', '#009E73', '#D55E00', '#CC79A7', '#56B4E9', '#8C6D00', '#000000'] as const;
const FONT = "system-ui, -apple-system, 'Hiragino Sans', 'Yu Gothic', Meiryo, sans-serif";
const esc = (s: string) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const num = (n: number) => String(Math.round(n * 100) / 100);
const defaultFormat = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 2 });
const colorOf = (colors: readonly string[] | undefined, i: number) => {
  const list = colors?.length ? colors : PALETTE;
  const c = list[i % list.length]!;
  if (!/^#[0-9a-fA-F]{3,8}$|^[a-zA-Z]+$|^(rgb|hsl)a?\([\d\s.,%/-]+\)$/.test(c)) throw new ChartError(`色の指定が不正です: ${c}`);
  return c;
};

/** 範囲を覆う、切りのよい目盛り（1・2・5 × 10^n 刻み）を返す。 */
export function niceTicks(min: number, max: number, target = 5): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) throw new ChartError('目盛りの範囲が不正です');
  if (min === max) { if (min === 0) max = 1; else if (min > 0) min = 0; else max = 0; }
  const raw = (max - min) / Math.max(1, target);
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= raw)!;
  const start = Math.floor(min / step), end = Math.ceil(max / step);
  // 小数の誤差（0.1 * 3 = 0.30000000000000004）を刻みの桁で丸める
  const digits = Math.max(0, -Math.floor(Math.log10(step)) + 1);
  return Array.from({ length: end - start + 1 }, (_, i) => Number(((start + i) * step).toFixed(digits)));
}

function checkSeries(o: ChartOptions) {
  if (!o.categories.length) throw new ChartError('categories が空です');
  if (!o.series.length) throw new ChartError('series が空です');
  for (const s of o.series) {
    if (s.values.length !== o.categories.length) throw new ChartError(`系列「${s.name}」の値の数（${s.values.length}）が項目の数（${o.categories.length}）と一致しません`);
    for (const v of s.values) if (v !== null && !Number.isFinite(v)) throw new ChartError(`系列「${s.name}」に数値でない値があります`);
  }
}
function size(o: { width?: number; height?: number }, w: number, h: number) {
  const width = o.width ?? w, height = o.height ?? h;
  if (!(width >= 120 && width <= 4000 && height >= 120 && height <= 4000)) throw new ChartError('width / height は 120〜4000 で指定してください');
  return { width, height };
}

type Frame = { width: number; height: number; left: number; right: number; top: number; bottom: number; ticks: number[]; y: (v: number) => number; fmt: (v: number) => string };
function frame(o: ChartOptions, lo: number, hi: number): Frame {
  const { width, height } = size(o, 640, 360);
  const fmt = o.formatValue ?? defaultFormat;
  const ticks = niceTicks(Math.min(0, lo), Math.max(0, hi));
  const labelWidth = Math.max(...ticks.map((t) => fmt(t).length)) * 7 + 12;
  const left = Math.min(width / 3, labelWidth + (o.yLabel ? 18 : 0)), right = 16, top = o.title ? 40 : 16, bottom = 34 + (o.series.length > 1 ? 22 : 0);
  const [t0, t1] = [ticks[0]!, ticks[ticks.length - 1]!];
  return { width, height, left, right, top, bottom, ticks, fmt, y: (v) => top + (height - top - bottom) * (1 - (v - t0) / (t1 - t0)) };
}

function shell(f: { width: number; height: number }, title: string | undefined, desc: string, body: string[]) {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f.width} ${f.height}" width="${f.width}" height="${f.height}" role="img" font-family="${FONT}" font-size="12">`,
    `<title>${esc(title ?? 'グラフ')}</title>`,
    `<desc>${esc(desc)}</desc>`,
    `<rect width="${f.width}" height="${f.height}" fill="#ffffff"/>`,
    title ? `<text x="${f.width / 2}" y="24" text-anchor="middle" font-size="15" font-weight="bold" fill="#111111">${esc(title)}</text>` : '',
    ...body,
    '</svg>',
  ].filter(Boolean).join('\n');
}

function axes(o: ChartOptions, f: Frame, xOf: (i: number) => number): string[] {
  const out: string[] = [];
  for (const t of f.ticks) {
    out.push(`<line x1="${num(f.left)}" x2="${num(f.width - f.right)}" y1="${num(f.y(t))}" y2="${num(f.y(t))}" stroke="${t === 0 ? '#555555' : '#dddddd'}" stroke-width="1"/>`);
    out.push(`<text x="${num(f.left - 6)}" y="${num(f.y(t) + 4)}" text-anchor="end" fill="#444444">${esc(f.fmt(t))}</text>`);
  }
  // 項目名が重ならないよう、多いときは間引く（先頭と一定間隔）
  const every = Math.max(1, Math.ceil((o.categories.length * 56) / (f.width - f.left - f.right)));
  o.categories.forEach((c, i) => {
    if (i % every === 0) out.push(`<text x="${num(xOf(i))}" y="${num(f.height - f.bottom + 16)}" text-anchor="middle" fill="#444444">${esc(c)}</text>`);
  });
  if (o.yLabel) out.push(`<text x="12" y="${num((f.top + f.height - f.bottom) / 2)}" text-anchor="middle" fill="#444444" transform="rotate(-90 12 ${num((f.top + f.height - f.bottom) / 2)})">${esc(o.yLabel)}</text>`);
  if (o.series.length > 1) {
    let x = f.left;
    o.series.forEach((s, i) => {
      out.push(`<rect x="${num(x)}" y="${num(f.height - 16)}" width="10" height="10" fill="${colorOf(o.colors, i)}"/>`, `<text x="${num(x + 14)}" y="${num(f.height - 7)}" fill="#222222">${esc(s.name)}</text>`);
      x += 14 + [...s.name].reduce((a, ch) => a + (ch.charCodeAt(0) > 0xff ? 12 : 7), 0) + 16;
    });
  }
  return out;
}

const describe = (o: ChartOptions) => o.series.map((s) => `${s.name}: ${o.categories.map((c, i) => `${c} ${s.values[i] === null ? 'なし' : (o.formatValue ?? defaultFormat)(s.values[i]!)}`).join('、')}`).join('。');

/** 棒グラフ（複数系列は横並び、stacked で積み上げ）。負の値は 0 の線から下へ伸びる。 */
export function barChart(o: BarOptions): string {
  checkSeries(o);
  const n = o.categories.length;
  const values = o.series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  if (o.stacked && values.some((v) => v < 0)) throw new ChartError('積み上げ棒グラフに負の値は使えません');
  const totals = o.categories.map((_, i) => o.series.reduce((a, s) => a + (s.values[i] ?? 0), 0));
  const f = frame(o, Math.min(0, ...values), o.stacked ? Math.max(0, ...totals) : Math.max(0, ...values));
  const band = (f.width - f.left - f.right) / n;
  const groupWidth = band * 0.72, barWidth = o.stacked ? groupWidth : groupWidth / o.series.length;
  const bars: string[] = [];
  o.categories.forEach((_, i) => {
    let base = 0;
    o.series.forEach((s, k) => {
      const v = s.values[i];
      if (v === null || v === undefined || v === 0) return;
      const from = o.stacked ? base : 0, to = from + v;
      if (o.stacked) base = to;
      const x = f.left + band * i + (band - groupWidth) / 2 + (o.stacked ? 0 : barWidth * k);
      const [top, bottom] = [f.y(Math.max(from, to)), f.y(Math.min(from, to))];
      bars.push(`<rect x="${num(x)}" y="${num(top)}" width="${num(barWidth)}" height="${num(bottom - top)}" fill="${colorOf(o.colors, k)}"><title>${esc(`${s.name} ${o.categories[i]}: ${f.fmt(v)}`)}</title></rect>`);
    });
  });
  return shell(f, o.title, describe(o), [...axes(o, f, (i) => f.left + band * (i + 0.5)), ...bars]);
}

/** 折れ線グラフ。null は線を切る（欠損を 0 として結ばない）。 */
export function lineChart(o: ChartOptions): string {
  checkSeries(o);
  const n = o.categories.length;
  const values = o.series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  if (!values.length) throw new ChartError('表示できる値がありません');
  const f = frame(o, Math.min(...values), Math.max(...values));
  const band = (f.width - f.left - f.right) / n;
  const xOf = (i: number) => f.left + band * (i + 0.5);
  const lines: string[] = [];
  o.series.forEach((s, k) => {
    const color = colorOf(o.colors, k);
    let path = '', pen = false;
    s.values.forEach((v, i) => {
      if (v === null) { pen = false; return; }
      path += `${pen ? 'L' : 'M'}${num(xOf(i))} ${num(f.y(v))}`;
      pen = true;
    });
    if (path) lines.push(`<path d="${path}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`);
    s.values.forEach((v, i) => {
      if (v !== null) lines.push(`<circle cx="${num(xOf(i))}" cy="${num(f.y(v))}" r="3" fill="${color}"><title>${esc(`${s.name} ${o.categories[i]}: ${f.fmt(v)}`)}</title></circle>`);
    });
  });
  return shell(f, o.title, describe(o), [...axes(o, f, xOf), ...lines]);
}

/** 円グラフ（donut でドーナツ型）。割合は凡例に表示する。0 の項目は凡例だけに出す。 */
export function pieChart(o: PieOptions): string {
  const { width, height } = size(o, 480, 320);
  if (!o.slices.length) throw new ChartError('slices が空です');
  for (const s of o.slices) if (!Number.isFinite(s.value) || s.value < 0) throw new ChartError(`「${s.label}」の値は 0 以上の数値にしてください`);
  const total = o.slices.reduce((a, s) => a + s.value, 0);
  if (total <= 0) throw new ChartError('合計が 0 です');
  const fmt = o.formatValue ?? defaultFormat;
  const top = o.title ? 40 : 12;
  const r = Math.min((height - top - 12) / 2, width * 0.28), cx = 16 + r, cy = top + (height - top - 12) / 2;
  const percent = (v: number) => `${Math.round((v / total) * 1000) / 10}%`;
  const body: string[] = [];
  let angle = -Math.PI / 2;
  o.slices.forEach((s, i) => {
    const color = colorOf(o.colors, i);
    const label = `${s.label}: ${fmt(s.value)}（${percent(s.value)}）`;
    if (s.value > 0) {
      const sweep = (s.value / total) * Math.PI * 2;
      if (sweep >= Math.PI * 2 - 1e-9) body.push(`<circle cx="${num(cx)}" cy="${num(cy)}" r="${num(r)}" fill="${color}"><title>${esc(label)}</title></circle>`);
      else {
        const [x0, y0, x1, y1] = [cx + r * Math.cos(angle), cy + r * Math.sin(angle), cx + r * Math.cos(angle + sweep), cy + r * Math.sin(angle + sweep)];
        body.push(`<path d="M${num(cx)} ${num(cy)}L${num(x0)} ${num(y0)}A${num(r)} ${num(r)} 0 ${sweep > Math.PI ? 1 : 0} 1 ${num(x1)} ${num(y1)}Z" fill="${color}" stroke="#ffffff" stroke-width="1"><title>${esc(label)}</title></path>`);
      }
      angle += sweep;
    }
    const ly = top + 14 + i * 20;
    if (ly < height - 4) body.push(`<rect x="${num(cx + r + 24)}" y="${num(ly - 10)}" width="10" height="10" fill="${color}"/>`, `<text x="${num(cx + r + 40)}" y="${num(ly)}" fill="#222222">${esc(label)}</text>`);
  });
  if (o.donut) body.push(`<circle cx="${num(cx)}" cy="${num(cy)}" r="${num(r * 0.55)}" fill="#ffffff"/>`);
  return shell({ width, height }, o.title, o.slices.map((s) => `${s.label} ${fmt(s.value)}（${percent(s.value)}）`).join('、'), body);
}

/** SVG を img の src や CSS に埋め込める data URI にする。 */
export const svgDataUri = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
