/**
 * NG ワードの判定（投稿・コメント・ニックネームの自動チェック）。日本語の表記ゆれ（全角半角・ひらがなカタカナ・大文字小文字）と、
 * 記号・空白・ゼロ幅文字を挟んだ回避（「ば.か」「ば　か」）を吸収する。英単語は単語境界で判定し、無害な語の一部に反応しない
 * （いわゆる Scunthorpe 問題）。判定位置を元の文字列へ戻してマスクもできる。外部ライブラリ不要。
 */
const SEPARATORS = /[\s​-‍⁠﻿._\-*+~・･、。,/\\|'"`´^!?！？ー　]/;
const isSep = (ch: string) => SEPARATORS.test(ch);

/** 照合用の文字列と、s の各 UTF-16 単位が元の文字列のどこから来たかの対応を作る */
function fold(text: string): { s: string; map: number[]; ends: number[] } {
  let s = '';
  const map: number[] = [];
  const ends: number[] = []; // 各単位が属するまとまりの終わり（元の文字列の位置）
  // 1 文字 + 直後の濁点・半濁点（半角の ﾞ ﾟ や結合文字）を 1 まとまりにして正規化する（ﾊﾞ → ば を壊さない）
  const clusters = text.match(/[\s\S][\uFF9E\uFF9F\u3099\u309A\u0300-\u036F]*/gu) ?? [];
  let i = 0;
  for (const cl of clusters) {
    const n = cl.normalize('NFKC').toLowerCase().replace(/[\u30A1-\u30F6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
    for (const c of n) {
      if (isSep(c)) continue;
      s += c;
      for (let k = 0; k < c.length; k++) { map.push(i); ends.push(i + cl.length); } // 絵文字など 2 単位の文字は単位ごとに同じ元位置
    }
    i += cl.length;
  }
  return { s, map, ends };
}
export type Match = { word: string; start: number; end: number }; // 元の文字列での範囲 [start, end)

export class NgWordFilter {
  private readonly words: { raw: string; key: string; latin: boolean }[];
  constructor(words: string[]) {
    this.words = words.filter(Boolean).map((raw) => {
      const key = fold(raw).s;
      return { raw, key, latin: /^[a-z0-9]+$/.test(key) };
    });
    if (this.words.some((w) => !w.key)) throw new Error('記号だけの NG ワードは登録できません');
  }
  find(text: string): Match[] {
    const { s, map, ends } = fold(text);
    const out: Match[] = [];
    for (const w of this.words) {
      let from = 0;
      for (;;) {
        const i = s.indexOf(w.key, from);
        if (i < 0) break;
        from = i + 1;
        const start = map[i]!;
        const end = ends[i + w.key.length - 1]!;
        if (w.latin) {
          const before = text.slice(0, start).normalize('NFKC').slice(-1);
          const after = text.slice(end).normalize('NFKC').slice(0, 1);
          if (/[a-z0-9]/i.test(before) || /[a-z0-9]/i.test(after)) continue;
          // 区切りを挟んだ回避（b.a.d）の途中に英数字が混ざっている場合は、そのまま一致として扱う
        }
        out.push({ word: w.raw, start, end });
      }
    }
    return out.sort((a, b) => a.start - b.start || b.end - a.end);
  }
  has(text: string): boolean {
    return this.find(text).length > 0;
  }
  /** 一致した範囲を fill で置き換える（重なる範囲はまとめる） */
  mask(text: string, fill = '＊'): string {
    const spans = this.find(text).sort((a, b) => a.start - b.start);
    const merged: [number, number][] = [];
    for (const m of spans) {
      const last = merged.at(-1);
      if (last && m.start <= last[1]) last[1] = Math.max(last[1], m.end);
      else merged.push([m.start, m.end]);
    }
    let out = '', pos = 0;
    for (const [a, b] of merged) { out += text.slice(pos, a) + fill.repeat([...text.slice(a, b)].length); pos = b; }
    return out + text.slice(pos);
  }
}

/** 連投の制限: 同じ利用者の投稿間隔の下限と、同じ内容の連続投稿の検出 */
export function postingRate(history: { at: number; text: string }[], now: number, o: { minIntervalMs: number; maxSame?: number }): { ok: boolean; reason?: 'too_fast' | 'duplicate'; retryAfterMs?: number } {
  const last = history.at(-1);
  if (last && now - last.at < o.minIntervalMs) return { ok: false, reason: 'too_fast', retryAfterMs: o.minIntervalMs - (now - last.at) };
  const next = history.at(-1)?.text;
  const key = (t: string) => fold(t).s;
  if (next !== undefined && o.maxSame !== undefined) {
    let run = 0;
    for (const h of [...history].reverse()) if (key(h.text) === key(next)) run++; else break;
    if (run >= o.maxSame) return { ok: false, reason: 'duplicate' };
  }
  return { ok: true };
}
