import { describe, expect, it } from 'vitest';
import { AddresseeError, composeAddressee, stripHonorific } from './addressee';

describe('addressee', () => {
  it('担当者がいれば、会社・部署・役職＋氏名＋様の順に行を並べる（会社名に御中は付けない）', () => {
    expect(composeAddressee({ organization: '株式会社サンプル', department: '営業部', title: '部長', person: '山田太郎' }).lines).toEqual(['株式会社サンプル', '営業部', '部長 山田太郎 様']);
    expect(composeAddressee({ organization: '株式会社サンプル', person: '山田太郎' }).lines).toEqual(['株式会社サンプル', '山田太郎 様']);
  });
  it('担当者がいなければ、最後の行に御中', () => {
    expect(composeAddressee({ organization: '株式会社サンプル', department: '経理部' }).oneLine).toBe('株式会社サンプル 経理部 御中');
    expect(composeAddressee({ organization: '株式会社サンプル' }).lines).toEqual(['株式会社サンプル 御中']);
    expect(composeAddressee({ department: '総務課' }).lines).toEqual(['総務課 御中']);
  });
  it('個人宛て（会社なし）は氏名 + 様。敬称は指定できる（殿・先生）', () => {
    expect(composeAddressee({ person: '佐藤花子' }).oneLine).toBe('佐藤花子 様');
    expect(composeAddressee({ person: '田中一郎', honorific: '先生' }).oneLine).toBe('田中一郎 先生');
    expect(composeAddressee({ person: '田中一郎', honorific: '殿' }).oneLine).toBe('田中一郎 殿');
  });
  it('すでに敬称が付いている名前には重ねない。御中が付いた会社名に担当者がいれば外す', () => {
    expect(composeAddressee({ organization: '株式会社サンプル御中', person: '山田太郎様' }).lines).toEqual(['株式会社サンプル', '山田太郎 様']);
    expect(composeAddressee({ organization: '株式会社サンプル 御中' }).lines).toEqual(['株式会社サンプル 御中']);
    expect(composeAddressee({ person: '山田太郎様様' }).oneLine).toBe('山田太郎 様');
  });
  it('役職には敬称を付けない（役職の後ろの敬称は外す）', () => {
    expect(composeAddressee({ organization: 'A社', title: '部長様', person: '山田' }).lines.at(-1)).toBe('部長 山田 様');
  });
  it('敬称を外す: 付いていた敬称を返す。重なっていても全部外す。名前そのものが敬称なら外さない', () => {
    expect(stripHonorific('山田太郎様')).toEqual({ name: '山田太郎', honorific: '様' });
    expect(stripHonorific('株式会社サンプル 御中')).toEqual({ name: '株式会社サンプル', honorific: '御中' });
    expect(stripHonorific('山田御中様')).toEqual({ name: '山田', honorific: '様' });
    expect(stripHonorific('山田太郎')).toEqual({ name: '山田太郎', honorific: null });
    expect(stripHonorific('様')).toEqual({ name: '様', honorific: null });
  });
  it('宛先が空・役職だけ・氏名が敬称だけの場合は拒否する', () => {
    expect(() => composeAddressee({})).toThrow(AddresseeError);
    expect(() => composeAddressee({ organization: 'A社', title: '部長' })).toThrow('氏名が必要');
    expect(() => composeAddressee({ person: '   ' })).toThrow(AddresseeError);
  });
});
