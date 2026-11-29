import { describe, expect, it } from 'vitest';
import { inspectEdifactDesadv } from './edifactDesadv';

const msg = "UNH+REF1+DESADV:D:96A:UN'BGM+351+DESADV0001+9'DTM+137:20260101:102'UNT+4+REF1'";

describe('edifactDesadv', () => {
  it('UNH/UNT で囲まれた出荷案内（DESADV）の参照・文書番号・セグメント数を読む', () => {
    expect(inspectEdifactDesadv(msg)).toEqual({ reference: 'REF1', document: 'DESADV0001', segments: 4 });
  });
  it('UNA の区切り指定がある入力と、セグメント間の改行を許す', () => {
    expect(inspectEdifactDesadv("UNA:+.? '" + msg.replaceAll("'", "'\n")).document).toBe('DESADV0001');
  });
  it('UNA で区切り文字を変えられる（| を要素区切りにした例）', () => {
    const custom = "UNA:|.? '" + msg.replaceAll('+', '|');
    expect(inspectEdifactDesadv(custom)).toMatchObject({ reference: 'REF1', document: 'DESADV0001' });
  });
  it('リリース文字（?）でエスケープされた区切り文字は値の一部', () => {
    expect(inspectEdifactDesadv(msg.replace('DESADV0001', 'DOC?+1?\'x')).document).toBe("DOC+1'x");
  });
  it('UNT のセグメント数・参照番号の不一致は拒否する', () => {
    expect(() => inspectEdifactDesadv(msg.replace('UNT+4', 'UNT+5'))).toThrow('Invalid EDIFACT UNH or UNT');
    expect(() => inspectEdifactDesadv(msg.replace('+REF1\'', '+OTHER\''))).toThrow('Invalid EDIFACT UNH or UNT');
  });
  it('DESADV 以外のメッセージ・UNH で始まらない入力は拒否する', () => {
    expect(() => inspectEdifactDesadv(msg.replace('DESADV:D', 'ORDERS:D'))).toThrow(SyntaxError);
    expect(() => inspectEdifactDesadv("BGM+351+X+9'")).toThrow(SyntaxError);
  });
  it('BGM が無い・複数ある・メッセージの入れ子・終端の欠落は拒否する', () => {
    expect(() => inspectEdifactDesadv("UNH+REF1+DESADV:D:96A:UN'UNT+2+REF1'")).toThrow('BGM');
    expect(() => inspectEdifactDesadv("UNH+REF1+DESADV:D:96A:UN'BGM+351+A+9'BGM+351+B+9'UNT+4+REF1'")).toThrow('BGM');
    expect(() => inspectEdifactDesadv("UNH+REF1+DESADV:D:96A:UN'UNH+X'BGM+351+A+9'UNT+4+REF1'")).toThrow('Nested');
    expect(() => inspectEdifactDesadv(msg.slice(0, -1))).toThrow('Unterminated');
  });
});
