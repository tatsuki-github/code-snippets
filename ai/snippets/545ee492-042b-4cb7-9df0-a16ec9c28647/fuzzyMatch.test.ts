import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { bestMatches, damerauLevenshtein, groupSimilar, jaro, jaroWinkler, levenshtein, normalizeForMatch, similarity } from './fuzzyMatch';

const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const rstr = (r: () => number, alphabet: string[], max: number) => Array.from({ length: Math.floor(r() * max) }, () => alphabet[Math.floor(r() * alphabet.length)]!).join('');
const python = (script: string, input: unknown): any => {
  const r = spawnSync('python3', ['-I', '-c', `import json,sys\nd=json.load(sys.stdin)\n${script}`], { input: JSON.stringify(input), encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
  return JSON.parse(r.stdout);
};

describe('編集距離（別実装の Python と照合）', () => {
  it('既知の値', () => {
    expect([levenshtein('kitten', 'sitting'), levenshtein('', 'abc'), levenshtein('abc', ''), levenshtein('', ''), levenshtein('flaw', 'lawn'), levenshtein('abc', 'abc')]).toEqual([3, 3, 3, 0, 2, 0]);
    expect(levenshtein('𠮷野家', '吉野家')).toBe(1); // サロゲートペアを 1 文字として数える
    expect(levenshtein('😀😀', '😀')).toBe(1);
    expect([damerauLevenshtein('ca', 'ac'), levenshtein('ca', 'ac'), damerauLevenshtein('abcd', 'acbd'), damerauLevenshtein('kitten', 'sitting')]).toEqual([1, 2, 1, 3]);
  });
  it('ランダムな文字列 500 組で、レーベンシュタインと OSA が一致。maxDistance の打ち切りも正しい', () => {
    const r = rng(1);
    const alpha = ['a', 'b', 'c', 'あ', 'い', '𠮷', '😀'];
    const pairs = Array.from({ length: 500 }, () => [rstr(r, alpha, 12), rstr(r, alpha, 12)]);
    const exp = python(`
def lev(a,b):
    p=list(range(len(b)+1))
    for i,x in enumerate(a,1):
        c=[i]
        for j,y in enumerate(b,1): c.append(min(p[j]+1,c[j-1]+1,p[j-1]+(x!=y)))
        p=c
    return p[-1]
def osa(a,b):
    d=[[0]*(len(b)+1) for _ in range(len(a)+1)]
    for i in range(len(a)+1): d[i][0]=i
    for j in range(len(b)+1): d[0][j]=j
    for i in range(1,len(a)+1):
        for j in range(1,len(b)+1):
            d[i][j]=min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]!=b[j-1]))
            if i>1 and j>1 and a[i-1]==b[j-2] and a[i-2]==b[j-1]: d[i][j]=min(d[i][j],d[i-2][j-2]+1)
    return d[-1][-1]
print(json.dumps([[lev(a,b),osa(a,b)] for a,b in d]))`, pairs);
    pairs.forEach(([a, b], i) => {
      expect(levenshtein(a!, b!), `${a}|${b}`).toBe(exp[i][0]);
      expect(damerauLevenshtein(a!, b!), `${a}|${b}`).toBe(exp[i][1]);
      expect(levenshtein(b!, a!)).toBe(exp[i][0]); // 対称
      for (const m of [0, 1, 2, 3]) {
        const got = levenshtein(a!, b!, { maxDistance: m });
        expect(got, `max${m} ${a}|${b}`).toBe(exp[i][0] <= m ? exp[i][0] : m + 1);
      }
    });
  });
});

describe('Jaro / Jaro-Winkler', () => {
  it('文献の既知の値', () => {
    expect(jaro('MARTHA', 'MARHTA')).toBeCloseTo(0.9444, 4);
    expect(jaroWinkler('MARTHA', 'MARHTA')).toBeCloseTo(0.9611, 4);
    expect(jaro('DIXON', 'DICKSONX')).toBeCloseTo(0.7667, 4);
    expect(jaroWinkler('DIXON', 'DICKSONX')).toBeCloseTo(0.8133, 4);
    expect(jaro('DWAYNE', 'DUANE')).toBeCloseTo(0.8222, 4);
    expect(jaroWinkler('DWAYNE', 'DUANE')).toBeCloseTo(0.84, 2);
    expect(jaro('JELLYFISH', 'SMELLYFISH')).toBeCloseTo(0.8963, 4);
    expect([jaro('', ''), jaro('a', ''), jaro('abc', 'xyz'), jaro('abc', 'abc'), jaroWinkler('abc', 'abc')]).toEqual([1, 0, 0, 1, 1]);
  });
  it('ランダムな 500 組で Python の独立実装と一致', () => {
    const r = rng(2);
    const alpha = ['a', 'b', 'c', 'd', 'あ', 'い'];
    const pairs = Array.from({ length: 500 }, () => [rstr(r, alpha, 10), rstr(r, alpha, 10)]);
    const exp = python(`
def jaro(s,t):
    if s==t: return 1.0
    if not s or not t: return 0.0
    w=max(len(s),len(t))//2-1
    w=max(w,0)
    sm=[False]*len(s); tm=[False]*len(t); m=0
    for i,c in enumerate(s):
        for j in range(max(0,i-w),min(len(t),i+w+1)):
            if not tm[j] and t[j]==c:
                sm[i]=tm[j]=True; m+=1; break
    if m==0: return 0.0
    a=[c for c,f in zip(s,sm) if f]; b=[c for c,f in zip(t,tm) if f]
    tr=sum(x!=y for x,y in zip(a,b))/2
    return (m/len(s)+m/len(t)+(m-tr)/m)/3
def jw(s,t):
    j=jaro(s,t)
    if j<0.7: return j
    l=0
    for x,y in zip(s[:4],t[:4]):
        if x==y: l+=1
        else: break
    return j+l*0.1*(1-j)
print(json.dumps([[jaro(a,b),jw(a,b)] for a,b in d]))`, pairs);
    pairs.forEach(([a, b], i) => {
      expect(jaro(a!, b!), `${a}|${b}`).toBeCloseTo(exp[i][0], 12);
      expect(jaroWinkler(a!, b!), `${a}|${b}`).toBeCloseTo(exp[i][1], 12);
      expect(jaro(a!, b!)).toBeCloseTo(jaro(b!, a!), 12);
    });
  });
});

describe('日本語の名寄せ', () => {
  it('正規化: 全角半角・カタカナ/ひらがな・記号と空白・長音・法人格・大文字小文字', () => {
    expect(normalizeForMatch('ＡＢＣ　Ｔｅｓｔ')).toBe('abctest');
    expect(normalizeForMatch('ｶﾀｶﾅ')).toBe('かたかな'); // 半角カナ
    expect(normalizeForMatch('ヤマダ')).toBe(normalizeForMatch('やまだ'));
    expect(normalizeForMatch('サーバー')).toBe(normalizeForMatch('さば')); // 長音を除く
    expect(normalizeForMatch('(株) 山田-商事！')).toBe('株山田商事'); // 記号は消えるが「株」は残る → 法人格は stripWords で除く
    expect(normalizeForMatch('(株) 山田-商事！', { stripWords: ['(株)'] })).toBe('山田商事');
    expect(normalizeForMatch('㈱山田', { stripWords: ['㈱'] })).toBe('山田'); // ㈱ は NFKC で (株) になるので、同じ形で除ける
    expect(normalizeForMatch('㈱山田', { stripPunctuation: false })).toBe('(株)山田');
    expect(normalizeForMatch('株式会社山田商事', { stripWords: ['株式会社'] })).toBe('山田商事');
    expect(normalizeForMatch('山田商事（株）', { stripWords: ['（株）'] })).toBe('山田商事');
    expect(normalizeForMatch('ヤマダ', { kana: false })).toBe('ヤマダ');
    expect(normalizeForMatch('')).toBe('');
    expect(normalizeForMatch('é')).toBe(normalizeForMatch('é')); // 結合文字と合成済みの文字
  });
  it('similarity・bestMatches: 近い順・同点は元の順・しきい値・件数・key・jaroWinkler', () => {
    expect(similarity('サーバー', 'サーバ')).toBe(1); // 長音の除去で同じになる
    expect(similarity('', '')).toBe(1);
    expect(similarity('abc', 'xyz')).toBe(0);
    expect(similarity('abcd', 'abcx')).toBe(0.75);
    const names = ['山田太郎', '山田花子', '山口太郎', '鈴木一郎', '山田 太郎'];
    expect(bestMatches('やまだたろう', names, { threshold: 0.5 })).toEqual([]); // 漢字と読み仮名の対応は扱わない
    const r = bestMatches('山田太郎', names, { threshold: 0.7 });
    expect(r.map((m) => [m.item, m.index])).toEqual([['山田太郎', 0], ['山田 太郎', 4], ['山口太郎', 2]]); // 山口太郎は 1 文字違い（0.75）
    expect(bestMatches('山田太郎', names, { threshold: 0.4, limit: 2 })).toHaveLength(2);
    expect(bestMatches('山田太郎', names, { threshold: 0 })).toHaveLength(5);
    expect(bestMatches('zzz', names)).toEqual([]);
    const objs = [{ id: 1, n: 'Tokyo Station' }, { id: 2, n: 'Tokio Station' }, { id: 3, n: 'Osaka' }];
    expect(bestMatches('tokyo station', objs, { key: (o) => o.n, threshold: 0.8 }).map((m) => m.item.id)).toEqual([1, 2]);
    expect(bestMatches('martha', ['marhta', 'zzzz'], { method: 'jaroWinkler', threshold: 0.9 }).map((m) => m.item)).toEqual(['marhta']);
    expect(bestMatches('x', [])).toEqual([]);
  });
  it('groupSimilar: 推移的にまとまる・法人格を除いて比べる・離れた長さは比べない・件数の上限', () => {
    const opts = { stripWords: ['株式会社', '有限会社', '（株）'] };
    const g = groupSimilar(['株式会社 山田商事', '山田商事（株）', 'ヤマダ商事', '鈴木工業', '鈴木工業 有限会社', '田中製作所'], { ...opts, threshold: 0.8 });
    expect(g).toEqual([['株式会社 山田商事', '山田商事（株）'], ['ヤマダ商事'], ['鈴木工業', '鈴木工業 有限会社'], ['田中製作所']]); // 「ヤマダ」と「山田」は別（読みの変換はしない）
    // A≈B, B≈C, A≉C でも 1 つのグループ
    expect(groupSimilar(['aaaa', 'aaab', 'aabb'], { threshold: 0.7 })).toEqual([['aaaa', 'aaab', 'aabb']]);
    expect(groupSimilar(['a', 'abcdefghij'], { threshold: 0.5 })).toEqual([['a'], ['abcdefghij']]);
    expect(groupSimilar([])).toEqual([]);
    expect(() => groupSimilar(Array.from({ length: 11 }, (_, i) => String(i)), { maxItems: 10 })).toThrow(RangeError);
    // 完全一致の線引き: しきい値 1 は完全に同じ（正規化後）ものだけ
    expect(groupSimilar(['abc', 'ABC', 'abd'], { threshold: 1 })).toEqual([['abc', 'ABC'], ['abd']]);
  });
  it('グループ化は、総当たりの結果（ナイーブな実装）と一致する', () => {
    const r = rng(7);
    const alpha = ['a', 'b', 'c'];
    for (let n = 0; n < 60; n++) {
      const items = Array.from({ length: 2 + Math.floor(r() * 12) }, () => rstr(r, alpha, 8));
      const th = [0.5, 0.7, 0.85][Math.floor(r() * 3)]!;
      // ナイーブ: 全組を similarity で比べ、連結成分を作る
      const parent = items.map((_, i) => i);
      const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
      for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) if (similarity(items[i]!, items[j]!) >= th - 1e-9) parent[find(j)] = find(i);
      const naive = new Map<number, string[]>();
      items.forEach((it, i) => (naive.get(find(i)) ?? naive.set(find(i), []).get(find(i))!).push(it));
      const norm = (gs: string[][]) => gs.map((g) => [...g].sort().join('|')).sort();
      expect(norm(groupSimilar(items, { threshold: th })), JSON.stringify({ items, th })).toEqual(norm([...naive.values()]));
    }
  });
});
