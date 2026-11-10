import { verifyTwilioSignature } from './twilioSms';

const PHASE = { scheduled: 0, accepted: 0, queued: 1, sending: 2, sent: 3, canceled: 4, failed: 4, undelivered: 4, delivered: 4 };
export type SmsStatus = keyof typeof PHASE;
export type SmsStatusUpdate = { messageSid: string; status: SmsStatus; errorCode?: string };

/** 署名対象は設定済みの完全 URL と全フォーム項目。重複する項目名は拒否する。 */
export async function readTwilioSmsStatus(formBody: string, signature: string | null, o: {
  publicUrl: string; authToken: string; accountSid: string;
}): Promise<SmsStatusUpdate> {
  const form = new URLSearchParams(formBody);
  const params = Object.fromEntries(form);
  if ([...form].length !== Object.keys(params).length) throw new TypeError('duplicate Twilio form field');
  if (!await verifyTwilioSignature(o.publicUrl, params, signature, o.authToken)) throw new Error('invalid Twilio signature');
  const { AccountSid, MessageSid, MessageStatus, ErrorCode } = params;
  if (!/^AC[\da-f]{32}$/i.test(AccountSid) || AccountSid !== o.accountSid || !/^SM[\da-f]{32}$/i.test(MessageSid)
    || !Object.hasOwn(PHASE, MessageStatus) || (ErrorCode && !/^\d+$/.test(ErrorCode))) {
    throw new TypeError('unexpected Twilio account, message or status');
  }
  return { messageSid: MessageSid, status: MessageStatus as SmsStatus, errorCode: ErrorCode || undefined };
}

/** 同じ SID の状態を比較する。遅れて届く途中状態は無視し、異なる終端状態は競合として扱う。 */
export function decideTwilioSmsStatus(previous: SmsStatus | undefined, received: SmsStatus): 'apply' | 'ignore' | 'conflict' {
  if (!Object.hasOwn(PHASE, received) || (previous !== undefined && !Object.hasOwn(PHASE, previous))) {
    throw new TypeError('invalid Twilio status');
  }
  if (previous === undefined || PHASE[received] > PHASE[previous]) return 'apply';
  return previous !== received && PHASE[previous] === 4 && PHASE[received] === 4 ? 'conflict' : 'ignore';
}
