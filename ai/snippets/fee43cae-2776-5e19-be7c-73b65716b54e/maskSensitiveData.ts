/**
 * ログ・API 記録用にセンシティブ値をマスクする。
 * 巨大文字列（base64 添付など）に正規表現を掛けるとイベントループを長時間ブロックするため、
 * 一定長を超えた文字列は省略する（ReDoS / 同期ブロック対策）。
 */
export const MASK_STRING_MAX_CHARS = 8_192;

export function maskSensitiveData(data: unknown): unknown {
  if (typeof data === 'string') {
    return maskString(data);
  }

  if (typeof data === 'object' && data !== null) {
    if (Array.isArray(data)) {
      return data.map((item) => maskSensitiveData(item));
    }

    const masked: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(data)) {
      const lowerKey = key.toLowerCase();
      if (
        lowerKey.includes('token') ||
        lowerKey.includes('password') ||
        lowerKey.includes('secret') ||
        lowerKey.includes('key') ||
        lowerKey.includes('email') ||
        lowerKey.includes('phone') ||
        lowerKey.includes('address')
      ) {
        masked[key] = '[REDACTED]';
      } else {
        masked[key] = maskSensitiveData(value);
      }
    }
    return masked;
  }

  return data;
}

function maskString(str: string): string {
  if (str.length > MASK_STRING_MAX_CHARS) {
    return `[omitted long string: ${str.length} chars]`;
  }

  const patterns = [
    /(token|password|secret|key)["']?\s*[:=]\s*['"]?([^'",\s}]+)/gi,
    /(Bearer\s+)([A-Za-z0-9\-._~+/]+=*)/gi,
    /([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g,
    /(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/g,
  ];

  let masked = str;
  for (const pattern of patterns) {
    masked = masked.replace(pattern, (match, p1, p2) => {
      // replace コールバックの第3引数は offset(number) になり得るため、string のときだけ部分置換
      if (typeof p1 === 'string' && typeof p2 === 'string') {
        return `${p1}[REDACTED]`;
      }
      return '[REDACTED]';
    });
  }

  return masked;
}
