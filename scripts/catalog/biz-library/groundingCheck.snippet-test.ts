import { describe, expect, it } from 'vitest';
import { checkGrounding, extractDates, extractNames, extractNumbers } from './groundingCheck';

describe('値の取り出し', () => {
  it('数値は表記ゆれをそろえ、日付の一部は数値にしない', () => {
    expect(extractNumbers('1,200円と１２００円と1.2千円、3万件、5%、2026年4月1日').map((n) => n.value)).toEqual([1200, 1200, 1200, 30000, 5]);
    expect(extractNumbers('4/1 と 12月 は日付').map((n) => n.value)).toEqual([]);
  });
  it('日付は和暦・区切り・年なしを年月日にする', () => {
    expect(extractDates('令和8年4月1日、2026/4/1、2026-04-01、4月1日').map((d) => d.value)).toEqual(['2026-04-01', '2026-04-01', '2026-04-01', '--04-01']);
  });
  it('固有名詞らしい語（カタカナ・英大文字・型番・かぎかっこ）', () => {
    expect(extractNames('「経費精算規程」をクラウドサービスのSalesforce Sales CloudとXR-200で使う。APIも').map((n) => n.value)).toEqual(['経費精算規程', 'クラウドサービス', 'Salesforce Sales Cloud', 'XR-200']);
  });
});

describe('checkGrounding', () => {
  const sources = ['申請は毎月25日までに行う。1回あたり50,000円を超える支出は部長の承認を要する。2026年4月1日施行。対象システムはFreeeとMoneyForward。'];
  it('資料にある値は根拠あり、無い値・名前を見つける', () => {
    const r = checkGrounding('締め切りは毎月25日です。5万円を超えると部長承認。10万円を超えると役員承認。2026年4月1日施行。Freeeで申請します。', sources);
    expect(r.unsupported.map((f) => [f.kind, f.value])).toEqual([['number', '10万']]);
    expect(r.supportRate).toBeGreaterThan(0.7);
    const r2 = checkGrounding('2026年5月1日から有効です。SAPで申請します。「旅費規程」も参照。', sources);
    expect(r2.unsupported.map((f) => [f.kind, f.value])).toEqual([['date', '2026年5月1日'], ['name', 'SAP'], ['name', '旅費規程']]);
    expect(r2.unsupported[1]!.sentence).toBe('SAPで申請します。');
  });
  it('資料と語がほとんど重ならない文を弱い根拠として挙げ、値が無ければ supportRate は 1', () => {
    const r = checkGrounding('申請は毎月の締め日までに行います。なお、海外出張の場合は為替の換算方法が別途定められています。', sources);
    expect(r.weakSentences.map((w) => w.sentence)).toEqual(['なお、海外出張の場合は為替の換算方法が別途定められています。']);
    expect(checkGrounding('承認が必要です。', sources).supportRate).toBe(1);
  });
  it('数値の許容誤差（四捨五入した回答を許す）', () => {
    expect(checkGrounding('約 50,100 円です。', sources).unsupported).toHaveLength(1);
    expect(checkGrounding('約 50,100 円です。', sources, { numberTolerance: 0.01 }).unsupported).toHaveLength(0);
  });
});
