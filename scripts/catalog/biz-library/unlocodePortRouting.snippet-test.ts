import { describe, expect, it } from 'vitest';
import { verifyPortRoute } from './unlocodePortRouting';

const csv = ['Change,Country,Location,Name,Function,Status', ',JP,TYO,Tokyo,1-3-----,AI', ',JP,FUJ,Fuji,--3-----,AI', 'X,JP,OLD,Old Port,1-------,AI', ',JP,YOK,Yokohama,1-------,RL'].join('\n');
const ok = new Set(['AI']);

describe('unlocodePortRouting', () => {
  it('港（機能の先頭が 1）で、受け入れる状態コードなら ok。名前も返す', () => {
    expect(verifyPortRoute(csv, ['JPTYO'], ok)).toEqual([{ code: 'JPTYO', name: 'Tokyo', decision: 'ok' }]);
  });
  it('港でない場所・削除済み・受け入れない状態コード・存在しないコードを区別する', () => {
    expect(verifyPortRoute(csv, ['JPFUJ', 'JPOLD', 'JPYOK', 'ZZZZZ'], ok).map((r) => r.decision)).toEqual(['not-port', 'deleted', 'review', 'unknown']);
  });
  it('入力のコードは、空白を除き大文字にそろえてから照合する', () => {
    expect(verifyPortRoute(csv, ['jp tyo'], ok)[0]).toMatchObject({ code: 'JPTYO', decision: 'ok' });
  });
  it('経路の順に結果を返す。コードが 0 件なら空', () => {
    expect(verifyPortRoute(csv, ['JPYOK', 'JPTYO'], ok).map((r) => r.code)).toEqual(['JPYOK', 'JPTYO']);
    expect(verifyPortRoute(csv, [], ok)).toEqual([]);
  });
  it('コードの重複・形式違い・機能欄の形式違いのあるデータは拒否する', () => {
    const header = 'Change,Country,Location,Name,Function,Status\n';
    expect(() => verifyPortRoute(header + ',JP,TYO,A,1-------,AI\n,JP,TYO,B,1-------,AI', [], ok)).toThrow('Invalid or duplicate UN/LOCODE');
    expect(() => verifyPortRoute(header + ',jp,tyo,A,1-------,AI', [], ok)).toThrow(SyntaxError);
    expect(() => verifyPortRoute(header + ',JP,TYO,A,1---,AI', [], ok)).toThrow(SyntaxError);
    expect(() => verifyPortRoute(header + ',JP,TYO,,1-------,AI', [], ok)).toThrow(SyntaxError);
  });
});
