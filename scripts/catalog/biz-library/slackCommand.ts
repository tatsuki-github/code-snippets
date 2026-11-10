import { verifySlackSignature } from './webhookSignature';

export type SlackCommand = { teamId: string; userId: string; channelId: string; command: string; text: string };

/** 署名・時刻・インストール先・アプリを検証してから、Slash Command のフォームを取り出す。 */
export async function readSlackCommand(rawBody: Uint8Array, headers: Headers, o: {
  signingSecret: string; teamId: string; appId: string; command: string; now?: number;
}): Promise<SlackCommand> {
  const signature = headers.get('x-slack-signature');
  const timestamp = headers.get('x-slack-request-timestamp');
  if (!await verifySlackSignature(rawBody, { signature, timestamp }, o.signingSecret, 300, o.now)) {
    throw new Error('invalid Slack signature or timestamp');
  }
  if (headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/x-www-form-urlencoded') {
    throw new TypeError('invalid Slack content type');
  }
  const form = new URLSearchParams(new TextDecoder('utf-8', { fatal: true }).decode(rawBody));
  const single = (key: string, allowEmpty = false): string => {
    const values = form.getAll(key);
    if (values.length !== 1 || (!allowEmpty && !values[0])) throw new TypeError(`invalid Slack field: ${key}`);
    return values[0];
  };
  const teamId = single('team_id');
  const command = single('command');
  if (teamId !== o.teamId || command !== o.command || single('api_app_id') !== o.appId) {
    throw new Error('unexpected Slack team, command or app');
  }
  return { teamId, command, userId: single('user_id'), channelId: single('channel_id'), text: single('text', true) };
}
