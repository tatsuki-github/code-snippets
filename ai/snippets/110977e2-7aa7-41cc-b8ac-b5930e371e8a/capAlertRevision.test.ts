import { describe, expect, it } from 'vitest';
import { readCapAlertRevision } from './capAlertRevision';

const NS = 'urn:oasis:names:tc:emergency:cap:1.2';
function alert(over: Record<string, string | null> = {}, ns = NS) {
  const f: Record<string, string | null> = { identifier: 'ID-1', sender: 'alerts@example.org', sent: '2026-01-01T09:00:00+09:00', status: 'Actual', msgType: 'Alert', scope: 'Public', references: null, ...over };
  const body = Object.entries(f).filter(([, v]) => v !== null).map(([k, v]) => `<${k}>${v}</${k}>`).join('');
  return `<alert xmlns="${ns}">${body}</alert>`;
}

describe('capAlertRevision', () => {
  it('新規の警報（Alert）の、送信者・識別子・発表時刻・種別・範囲を読む', () => {
    expect(readCapAlertRevision(alert(), 'Actual')).toEqual({
      alert: { sender: 'alerts@example.org', identifier: 'ID-1', sent: '2026-01-01T09:00:00+09:00' }, type: 'Alert', scope: 'Public', status: 'Actual', references: [],
    });
  });
  it('更新（Update）・取り消し（Cancel）は、元の警報への参照（送信者,識別子,発表時刻）を持つ。複数も可', () => {
    const refs = 'alerts@example.org,ID-0,2026-01-01T08:00:00+09:00 alerts@example.org,ID-00,2025-12-31T08:00:00+09:00';
    const r = readCapAlertRevision(alert({ msgType: 'Update', references: refs }), 'Actual');
    expect(r.references).toEqual([
      { sender: 'alerts@example.org', identifier: 'ID-0', sent: '2026-01-01T08:00:00+09:00' }, { sender: 'alerts@example.org', identifier: 'ID-00', sent: '2025-12-31T08:00:00+09:00' },
    ]);
    expect(() => readCapAlertRevision(alert({ msgType: 'Cancel' }), 'Actual')).toThrow('Invalid CAP references');
  });
  it('期待する運用区分（Actual・Exercise・Test など）と違えば拒否する（訓練を本番として扱わない）', () => {
    expect(() => readCapAlertRevision(alert({ status: 'Exercise' }), 'Actual')).toThrow('CAP status mismatch');
    expect(readCapAlertRevision(alert({ status: 'Test' }), 'Test').status).toBe('Test');
  });
  it('名前空間が CAP 1.2 でない・ルートが alert でない・必須の項目が無い、重複するものは拒否する', () => {
    expect(() => readCapAlertRevision(alert({}, 'urn:other'), 'Actual')).toThrow('Invalid CAP alert');
    expect(() => readCapAlertRevision(`<other xmlns="${NS}"/>`, 'Actual')).toThrow('Invalid CAP alert');
    expect(() => readCapAlertRevision(alert({ identifier: null }), 'Actual')).toThrow('Invalid CAP identifier');
    expect(() => readCapAlertRevision(alert().replace('</alert>', '<scope>Private</scope></alert>'), 'Actual')).toThrow('Invalid CAP scope');
  });
  it('未知のメッセージ種別・範囲、形式違いの発表時刻（UTC は +00:00 でなく Z 形式の規則外）・不正な参照は拒否する', () => {
    expect(() => readCapAlertRevision(alert({ msgType: 'Ack' }), 'Actual')).toThrow('Unsupported CAP');
    expect(() => readCapAlertRevision(alert({ scope: 'Secret' }), 'Actual')).toThrow('Unsupported CAP');
    expect(() => readCapAlertRevision(alert({ sent: '2026-01-01T09:00:00Z' }), 'Actual')).toThrow('Invalid CAP reference identity');
    expect(() => readCapAlertRevision(alert({ sent: '2026-01-01T00:00:00+00:00' }), 'Actual')).toThrow('Invalid CAP reference identity');
    expect(() => readCapAlertRevision(alert({ msgType: 'Update', references: 'only,two' }), 'Actual')).toThrow('Invalid CAP reference');
  });
});
