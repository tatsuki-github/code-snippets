import { readTelegramText, type TelegramUpdate } from './telegramTextWebhook';

export function run(s: { update: TelegramUpdate; token: string }) {
  return {
    accepted: readTelegramText(s.update, s.token, 'fixture-token'),
    badToken: readTelegramText(s.update, 'another-token', 'fixture-token'),
    media: readTelegramText({ update_id: 99 }, s.token, 'fixture-token'),
  };
}
