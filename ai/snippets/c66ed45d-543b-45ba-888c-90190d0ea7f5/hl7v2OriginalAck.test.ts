import { describe, expect, it } from 'vitest';
import { buildHl7OriginalAck } from './hl7v2OriginalAck';

const ENC = '^~\\&';
const msg = (over: Record<string, string> = {}, eol = '\r') => {
  const f = { type: 'ADT^A01', id: 'MSG001', proc: 'P', ver: '2.5.1', ...over };
  return ['MSH', ENC, 'SENDER', 'SFAC', 'RECV', 'RFAC', '20260101000000', '', f.type, f.id, f.proc, f.ver].join('|') + eol + 'PID|1' + eol;
};
const ack = (over = {}) => ({ id: 'ACK001', timestamp: '20260101120000', code: 'AA' as const, ...over });

describe('hl7v2OriginalAck', () => {
  it('受信メッセージの送信元・宛先を入れ替え、元のメッセージ ID を MSA で返す ACK を作る（セグメント区切りは CR）', () => {
    expect(buildHl7OriginalAck(msg(), ack())).toBe('MSH|^~\\&|RECV|RFAC|SENDER|SFAC|20260101120000||ACK^A01^ACK|ACK001|P|2.5.1\rMSA|AA|MSG001\r');
  });
  it('応答コード（AA・AE・AR）を入れられ、改行が LF・CRLF の入力も読める', () => {
    expect(buildHl7OriginalAck(msg({}, '\n'), ack({ code: 'AE' }))).toContain('MSA|AE|MSG001');
    expect(buildHl7OriginalAck(msg({}, '\r\n'), ack({ code: 'AR' }))).toContain('MSA|AR|MSG001');
  });
  it('タイムゾーンつきの時刻も受け付ける', () => {
    expect(buildHl7OriginalAck(msg(), ack({ timestamp: '20260101120000+0900' }))).toContain('|20260101120000+0900|');
  });
  it('MSH でない・バージョンが 2.5.1 でない・メッセージ ID なし・メッセージ種別の形式違いは拒否する', () => {
    expect(() => buildHl7OriginalAck('PID|1\r', ack())).toThrow(SyntaxError);
    expect(() => buildHl7OriginalAck(msg({ ver: '2.3' }), ack())).toThrow('unsupported');
    expect(() => buildHl7OriginalAck(msg({ id: '' }), ack())).toThrow(SyntaxError);
    expect(() => buildHl7OriginalAck(msg({ type: 'ADT' }), ack())).toThrow('Invalid HL7 ACK metadata');
    expect(() => buildHl7OriginalAck(msg({ type: 'adt^a01' }), ack())).toThrow(SyntaxError);
  });
  it('ACK 側の ID・時刻・コードに区切り文字や不正な形式があれば拒否する（メッセージの注入を防ぐ）', () => {
    for (const bad of [{ id: 'A|B' }, { id: 'A^B' }, { id: 'A\rMSA' }, { id: '' }, { timestamp: '2026' }, { timestamp: '20260101120000|x' }, { code: 'XX' }])
      expect(() => buildHl7OriginalAck(msg(), ack(bad as never)), JSON.stringify(bad)).toThrow(SyntaxError);
  });
});
