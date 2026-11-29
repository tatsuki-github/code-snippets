import { describe, expect, it } from 'vitest';
import { matchesMqttFilter } from './mqttTopicFilter';

describe('mqttTopicFilter', () => {
  it('完全一致と + （1 階層）', () => {
    expect(matchesMqttFilter('a/b', 'a/b')).toBe(true);
    expect(matchesMqttFilter('sensors/+/temp', 'sensors/room1/temp')).toBe(true);
    expect(matchesMqttFilter('sensors/+/temp', 'sensors/room1/hum')).toBe(false);
    expect(matchesMqttFilter('a/+', 'a/b/c')).toBe(false);
    expect(matchesMqttFilter('a/+', 'a')).toBe(false);
  });
  it('# は末尾で 0 階層以上に一致する（親の階層にも一致）', () => {
    expect(matchesMqttFilter('a/#', 'a/b/c')).toBe(true);
    expect(matchesMqttFilter('a/#', 'a')).toBe(true);
    expect(matchesMqttFilter('#', 'x/y')).toBe(true);
    expect(matchesMqttFilter('a/#', 'b/c')).toBe(false);
  });
  it('$ で始まるトピックは、先頭が # や + のフィルターには一致しない', () => {
    expect(matchesMqttFilter('#', '$SYS/broker')).toBe(false);
    expect(matchesMqttFilter('+/broker', '$SYS/broker')).toBe(false);
    expect(matchesMqttFilter('$SYS/#', '$SYS/broker')).toBe(true);
  });
  it('空の階層も 1 階層として扱う', () => {
    expect(matchesMqttFilter('a//b', 'a//b')).toBe(true);
    expect(matchesMqttFilter('a/+/b', 'a//b')).toBe(true);
  });
  it('不正なワイルドカード・ワイルドカード入りのトピック名・空文字は拒否する', () => {
    expect(() => matchesMqttFilter('a/b+', 'a/bc')).toThrow(SyntaxError);
    expect(() => matchesMqttFilter('a/#/b', 'a/x/b')).toThrow(SyntaxError);
    expect(() => matchesMqttFilter('a/b#', 'a/b')).toThrow(SyntaxError);
    expect(() => matchesMqttFilter('a/b', 'a/+')).toThrow(SyntaxError);
    expect(() => matchesMqttFilter('', 'a')).toThrow(SyntaxError);
    expect(() => matchesMqttFilter('a\u0000', 'a')).toThrow(SyntaxError);
  });
});
