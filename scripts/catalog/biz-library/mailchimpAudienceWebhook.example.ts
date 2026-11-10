import { parseMailchimpAudienceChange } from './mailchimpAudienceWebhook';

export function run(s: { body: string; listId: string }) {
  let duplicateRejected = false;
  try {
    parseMailchimpAudienceChange(s.body + '&type=subscribe', s.listId);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    duplicateRejected = true;
  }
  return {
    event: parseMailchimpAudienceChange(s.body, s.listId),
    unknownList: parseMailchimpAudienceChange(s.body, 'other'),
    duplicateRejected,
  };
}
