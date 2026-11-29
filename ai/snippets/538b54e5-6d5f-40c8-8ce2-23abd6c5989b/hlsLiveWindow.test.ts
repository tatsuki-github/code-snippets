import { describe, expect, it } from 'vitest';
import { planHlsLiveResume, readHlsLiveSegments } from './hlsLiveWindow';

const BASE = 'https://cdn.example/live/list.m3u8';
const pl = (...lines: string[]) => ['#EXTM3U', ...lines].join('\n') + '\n';
const seg = (name: string, d = 6) => [`#EXTINF:${d},`, name];

describe('readHlsLiveSegments（ライブ配信のプレイリスト）', () => {
  it('メディア連番から数えて、各セグメントの連番・長さ・絶対 URL を返す', () => {
    const r = readHlsLiveSegments(pl('#EXT-X-VERSION:3', '#EXT-X-MEDIA-SEQUENCE:100', ...seg('s100.ts'), ...seg('s101.ts', 5.5)), BASE);
    expect(r).toEqual([
      { sequence: 100, discontinuity: 0, url: 'https://cdn.example/live/s100.ts', duration: 6 },
      { sequence: 101, discontinuity: 0, url: 'https://cdn.example/live/s101.ts', duration: 5.5 },
    ]);
  });
  it('連番の指定がなければ 0 から。不連続（DISCONTINUITY）は以降のセグメントの番号を増やす。DISCONTINUITY-SEQUENCE の初期値も使う', () => {
    const r = readHlsLiveSegments(pl('#EXT-X-DISCONTINUITY-SEQUENCE:5', ...seg('a.ts'), '#EXT-X-DISCONTINUITY', ...seg('b.ts')), BASE);
    expect(r.map((x) => [x.sequence, x.discontinuity])).toEqual([[0, 5], [1, 6]]);
  });
  it('同じ生成元（https・同じオリジン）の相対・絶対 URL を許す。他のオリジン・http・認証情報つきは TypeError', () => {
    expect(readHlsLiveSegments(pl(...seg('/abs/a.ts')), BASE)[0]!.url).toBe('https://cdn.example/abs/a.ts');
    expect(readHlsLiveSegments(pl(...seg('https://cdn.example/x/a.ts')), BASE)[0]!.url).toBe('https://cdn.example/x/a.ts');
    for (const u of ['https://evil.example/a.ts', 'http://cdn.example/a.ts', 'https://u:p@cdn.example/a.ts', '//evil.example/a.ts']) expect(() => readHlsLiveSegments(pl(...seg(u)), BASE), u).toThrow(TypeError);
  });
  it('再生元の URL が https でない・認証情報つきなら TypeError', () => {
    expect(() => readHlsLiveSegments(pl(...seg('a.ts')), 'http://cdn.example/l.m3u8')).toThrow(TypeError);
    expect(() => readHlsLiveSegments(pl(...seg('a.ts')), 'https://u:p@cdn.example/l.m3u8')).toThrow(TypeError);
  });
  it('対応しないタグ（BYTERANGE・PART・SKIP・STREAM-INF）・ヘッダーなし・途中のタグ・不完全なセグメントは SyntaxError', () => {
    for (const tag of ['#EXT-X-BYTERANGE:100@0', '#EXT-X-PART:DURATION=1,URI="p.ts"', '#EXT-X-SKIP:SKIPPED-SEGMENTS=3', '#EXT-X-STREAM-INF:BANDWIDTH=1'])
      expect(() => readHlsLiveSegments(pl(tag, ...seg('a.ts')), BASE), tag).toThrow(SyntaxError);
    expect(() => readHlsLiveSegments('#EXTINF:6,\na.ts\n', BASE)).toThrow(SyntaxError);
    expect(() => readHlsLiveSegments(pl(...seg('a.ts'), '#EXT-X-MEDIA-SEQUENCE:10'), BASE)).toThrow(SyntaxError); // セグメントの後ろに連番の指定
    expect(() => readHlsLiveSegments(pl('#EXTINF:6,'), BASE)).toThrow(SyntaxError); // URL が無い
    expect(() => readHlsLiveSegments(pl('a.ts'), BASE)).toThrow(SyntaxError); // EXTINF が無い
    expect(() => readHlsLiveSegments(pl('#EXT-X-VERSION:3'), BASE)).toThrow(SyntaxError); // セグメントが 1 つも無い
    expect(() => readHlsLiveSegments(pl('#EXT-X-MEDIA-SEQUENCE:1', '#EXT-X-MEDIA-SEQUENCE:2', ...seg('a.ts')), BASE)).toThrow(SyntaxError); // 重複
    expect(() => readHlsLiveSegments(pl('#EXTINF:abc,', 'a.ts'), BASE)).toThrow(SyntaxError);
  });
});

describe('planHlsLiveResume（途切れた所から再開する）', () => {
  const list = pl('#EXT-X-MEDIA-SEQUENCE:100', ...seg('s100.ts'), ...seg('s101.ts'), ...seg('s102.ts'));
  it('最後に取れた連番より後ろだけを返す。取りこぼしはない', () => {
    const r = planHlsLiveResume(list, BASE, 100);
    expect(r.missed).toBe(0);
    expect(r.next.map((x) => x.sequence)).toEqual([101, 102]);
  });
  it('窓から外れて取れなかったセグメントの数（missed）を返す', () => {
    expect(planHlsLiveResume(list, BASE, 95).missed).toBe(4); // 96〜99 が取れなかった
    expect(planHlsLiveResume(list, BASE, 99).missed).toBe(0); // 100 から続く
  });
  it('最初の取得（-1）は missed 0 で全部が対象。最新まで取れているなら next は空', () => {
    expect(planHlsLiveResume(list, BASE, -1)).toMatchObject({ missed: 0 });
    expect(planHlsLiveResume(list, BASE, -1).next).toHaveLength(3);
    expect(planHlsLiveResume(list, BASE, 102).next).toEqual([]);
  });
  it('連番が巻き戻った（配信元の再起動など）なら RangeError。不正なチェックポイントも RangeError', () => {
    expect(() => planHlsLiveResume(list, BASE, 150)).toThrow(RangeError);
    expect(() => planHlsLiveResume(list, BASE, -2)).toThrow(RangeError);
    expect(() => planHlsLiveResume(list, BASE, 1.5)).toThrow(RangeError);
  });
});
