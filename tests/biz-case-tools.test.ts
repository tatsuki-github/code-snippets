import { describe, expect, it } from 'vitest';
import { auditBarcodeScans } from '../scripts/catalog/biz-library/scanAudit';
import { auditLocale } from '../scripts/catalog/biz-library/localeAudit';
import { buildRedactionFilter } from '../scripts/catalog/biz-library/redactionFilter';
import { collectRssArticles } from '../scripts/catalog/biz-library/rssArticles';
import { computeFocalCrop } from '../scripts/catalog/biz-library/focalCrop';
import { planScimGroupPatch } from '../scripts/catalog/biz-library/scimGroupPatch';
import { rankChessGames } from '../scripts/catalog/biz-library/chessStandings';
import { summarizeDmarcAggregate } from '../scripts/catalog/biz-library/dmarcAggregate';
import { verifyRestoredFiles } from '../scripts/catalog/biz-library/restoreDigest';
import { writeSitemapXml } from '../scripts/catalog/biz-library/sitemapXml';

describe('新規案件のスニペット', () => {
  const origin = 'https://example.com';

  it('サイトマップで日本語 URL をエンコードし、同じ正規 URL の重複を拒否する', () => {
    expect(writeSitemapXml(origin, [{ url: `${origin}/案内` }])).toContain('<loc>https://example.com/%E6%A1%88%E5%86%85</loc>');
    expect(() => writeSitemapXml(origin, [{ url: origin }, { url: 'https://EXAMPLE.com/' }])).toThrow(/重複/);
    expect(() => writeSitemapXml(origin, [{ url: 'https://other.example/' }])).toThrow(/別オリジン/);
    expect(() => writeSitemapXml(origin, [{ url: `${origin}/\0` }])).toThrow(/HTTP/);
    expect(() => writeSitemapXml(origin, [{ url: origin, lastModified: '2026-02-29' }])).toThrow(/実在/);
    expect(() => writeSitemapXml(origin, new Array(50_001))).toThrow(/50,000/);
  });

  it('バーコード照合は再送だけでは未完了にならず、内容が異なる再送を拒否する', () => {
    const scan = { eventId: 'e1', barcode: '0001' };
    expect(auditBarcodeScans(['0001'], [scan, scan])).toMatchObject({ complete: true, accepted: ['0001'], replayed: 1 });
    expect(() => auditBarcodeScans(['0001'], [scan, { ...scan, barcode: '1' }])).toThrow(/一致しません/);
    expect(() => auditBarcodeScans(['0001', '0001'], [])).toThrow(/重複/);
  });

  it('マスクの範囲と開始・終了の境界を検査する', () => {
    const frame = { width: 100, height: 80 };
    const mask = { x: 80, y: 70, width: 20, height: 10, startMs: 0, endMs: 1250 };
    expect(buildRedactionFilter(frame, [mask])).toContain("enable='gte(t,0.000)*lt(t,1.250)'");
    expect(() => buildRedactionFilter(frame, [{ ...mask, x: 81 }])).toThrow(/フレーム外/);
    expect(() => buildRedactionFilter(frame, [{ ...mask, startMs: 1250 }])).toThrow(/時刻/);
  });

  it('旧来の DMARC XML でもアラインメントと適用処置を別に集計する', () => {
    const xml = '<feedback><report_metadata><report_id>id</report_id><date_range><begin>1</begin><end>2</end></date_range></report_metadata>'
      + '<policy_published><domain>example.com</domain></policy_published><record><row><count>12</count>'
      + '<policy_evaluated><disposition>none</disposition><dkim>fail</dkim><spf>fail</spf></policy_evaluated></row></record></feedback>';
    expect(summarizeDmarcAggregate(xml)).toMatchObject({ total: 12, aligned: 0, unaligned: 12, disposition: { none: 12 } });
    expect(() => summarizeDmarcAggregate(xml.replace('>12<', '>9007199254740992<'))).toThrow(/count/);
    expect(() => summarizeDmarcAggregate(xml.replace('<spf>fail', '<spf>unknown'))).toThrow(/アラインメント/);
  });

  it('RSS の GUID はフィードをまたぐときは別物として扱い、リンクに任意のスキームを許さない', () => {
    const xml = '<rss version="2.0"><channel><item><title>記事</title><link>javascript:alert(1)</link>'
      + '<guid isPermaLink="false">x</guid><pubDate>Wed, 10 Jun 2026 12:00:00</pubDate></item></channel></rss>';
    const result = collectRssArticles([{ id: 'a', xml }, { id: 'b', xml }]);
    expect(result.articles.map(({ sourceId, url, publishedAt }) => ({ sourceId, url, publishedAt }))).toEqual([
      { sourceId: 'a', url: null, publishedAt: null },
      { sourceId: 'b', url: null, publishedAt: null },
    ]);
    expect(() => collectRssArticles([{ id: 'a', xml }, { id: 'a', xml }])).toThrow(/一意/);
  });

  it('チェスの勝点が同じ場合は対戦相手の最終成績を使い、同ラウンドの重複を拒否する', () => {
    const first = { round: 1, white: 'A', black: 'B', result: '1-0' } as const;
    const players = ['A', 'B', 'C', 'D'];
    const result = rankChessGames(players, [
      first, { round: 1, white: 'C', black: 'D', result: '0-1' },
      { round: 2, white: 'A', black: 'D', result: '0-1' }, { round: 2, white: 'B', black: 'C', result: '1-0' },
    ]);
    expect(result.map(({ player, points, sonnebornBerger }) => [player, points, sonnebornBerger])).toEqual([
      ['D', 2, 1], ['A', 1, 1], ['B', 1, 0], ['C', 0, 0],
    ]);
    expect(() => rankChessGames(players, [first, first])).toThrow(/重複/);
  });

  it('縦長の画像から横長に切り抜いても境界を越えない', () => {
    expect(computeFocalCrop({ width: 100, height: 200 }, { width: 4, height: 3 }, { x: 0, y: 1 }))
      .toEqual({ x: 0, y: 125, width: 100, height: 75 });
    expect(() => computeFocalCrop({ width: 100, height: 200 }, { width: 4, height: 3 }, { x: 1.01, y: 0 }))
      .toThrow(/焦点/);
  });

  it('復元検証はバイナリのハッシュを照合し、重複パスと上位ディレクトリを拒否する', () => {
    const digest = { path: 'data/bin', sha256: '6e340b9cffb37a989ca544e6bb780a2c78901d3fb33738768511a30617afa01d'.toUpperCase() };
    const file = { path: 'data/bin', bytes: Uint8Array.of(0) };
    expect(verifyRestoredFiles([digest], [file])).toMatchObject({ ok: true, matched: 1 });
    expect(() => verifyRestoredFiles([digest, digest], [])).toThrow(/重複/);
    expect(() => verifyRestoredFiles([digest], [{ ...file, path: '../outside' }])).toThrow(/相対パス/);
  });

  it('SCIM は差分なしを検知し、ID 内の引用符とバックスラッシュを文字列として扱う', () => {
    expect(planScimGroupPatch(['one', 'two'], ['two', 'one', 'one'])).toBeNull();
    const id = 'id"\\suffix';
    expect(planScimGroupPatch([id], [])?.Operations).toEqual([{ op: 'remove', path: `members[value eq ${JSON.stringify(id)}]` }]);
    expect(() => planScimGroupPatch([''], [])).toThrow(/空の/);
  });

  it('翻訳辞書では補間の順序変更を許し、差異は JSON Pointer で返す', () => {
    const source = { 'a/b': { '~title': '{{ a }} {{b, number}} {{a}}' } };
    expect(auditLocale(source, { 'a/b': { '~title': '{{b,number}} {{a}} {{a}}' } })).toEqual([]);
    expect(auditLocale(source, { 'a/b': { '~title': '{{b, number}} {{- a}}' } })).toEqual([
      { path: '/a~1b/~0title', code: 'interpolation', missing: ['a', 'a'], extra: ['-a'] },
    ]);
    expect(() => auditLocale({ key: '{{value}}' }, { key: '{{value' })).toThrow(/閉じていない/);
  });
});
