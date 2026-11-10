import { timingSafeEqual } from 'node:crypto';

export type TelegramUpdate = { update_id: number; message?: { chat?: { id: number }; text?: string } };

export function readTelegramText(update: TelegramUpdate, header: string | null, secret: string) {
  if (!/^[A-Za-z0-9_-]{1,256}$/.test(secret)) throw new TypeError('Invalid Telegram secret_token');
  const actual = Buffer.from(header ?? '');
  const expected = Buffer.from(secret);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
    return { kind: 'unauthorized' } as const;
  }
  if (!Number.isSafeInteger(update.update_id) || update.update_id < 0) throw new TypeError('Invalid Telegram update_id');
  const text = update.message?.text;
  const chatId = update.message?.chat?.id;
  if (typeof text !== 'string' || !text || typeof chatId !== 'number' || !Number.isSafeInteger(chatId) || chatId === 0) {
    return { kind: 'ignored' } as const;
  }
  return { kind: 'text', updateId: update.update_id, chatId, text } as const;
}
