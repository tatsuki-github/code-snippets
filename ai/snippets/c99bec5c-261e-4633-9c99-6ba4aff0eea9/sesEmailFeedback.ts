export type SesFeedbackDecision =
  | { kind: 'suppress'; reason: 'permanent-bounce' | 'complaint'; messageId: string; feedbackId: string; recipients: string[] }
  | { kind: 'review'; reason: 'ambiguous-recipients' | 'complaint-feedback-type'; messageId: string; feedbackId: string }
  | { kind: 'ignore'; messageId: string };

function object(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new TypeError(`invalid SES ${label}`);
  return value as Record<string, unknown>;
}
function address(value: unknown): string {
  if (typeof value !== 'string' || !/^[^@\s]+@[^@\s]+$/.test(value)) throw new TypeError('invalid SES email address');
  const separator = value.lastIndexOf('@');
  return value.slice(0, separator + 1) + value.slice(separator + 1).toLowerCase();
}

/** 認証済み配送経路から取り出した SES 通知の内側を、配信抑止・保留・無視に分類する。 */
export function classifySesFeedback(input: unknown, sendingAccountId: string): SesFeedbackDecision {
  const notification = object(input, 'notification');
  const { notificationType, eventType } = notification;
  const type = notificationType ?? eventType;
  if (typeof type !== 'string' || !type || (notificationType !== undefined && eventType !== undefined && notificationType !== eventType)) {
    throw new TypeError('invalid SES notification type');
  }
  const mail = object(notification.mail, 'mail');
  const { messageId, destination } = mail;
  if (typeof sendingAccountId !== 'string' || !/^\d{12}$/.test(sendingAccountId)
    || mail.sendingAccountId !== sendingAccountId || typeof messageId !== 'string' || !messageId) {
    throw new TypeError('unexpected SES account or message');
  }
  if (type !== 'Bounce' && type !== 'Complaint') return { kind: 'ignore', messageId };

  const feedback = object(type === 'Bounce' ? notification.bounce : notification.complaint, 'feedback');
  if (type === 'Bounce') {
    if (feedback.bounceType === 'Transient' || feedback.bounceType === 'Undetermined') return { kind: 'ignore', messageId };
    if (feedback.bounceType !== 'Permanent') throw new TypeError('invalid SES bounce type');
  }
  const { feedbackId } = feedback;
  if (typeof feedbackId !== 'string' || !feedbackId || !Array.isArray(destination) || destination.length === 0) {
    throw new TypeError('missing SES feedback ID or destinations');
  }
  const original = new Set(destination.map(address));
  const candidates = type === 'Bounce' ? feedback.bouncedRecipients : feedback.complainedRecipients;
  if (!Array.isArray(candidates)) throw new TypeError('missing SES feedback recipients');
  const recipients = [...new Set(candidates.map((recipient) => address(object(recipient, 'recipient').emailAddress)))];
  if (recipients.length === 0 || recipients.some((recipient) => !original.has(recipient))
    || (type === 'Complaint' && (original.size !== 1 || recipients.length !== 1))) {
    return { kind: 'review', reason: 'ambiguous-recipients', messageId, feedbackId };
  }
  const feedbackType = feedback.complaintFeedbackType;
  if (type === 'Complaint' && feedbackType !== undefined && !['abuse', 'fraud', 'virus'].some((value) => value === feedbackType)) {
    return { kind: 'review', reason: 'complaint-feedback-type', messageId, feedbackId };
  }
  return { kind: 'suppress', reason: type === 'Bounce' ? 'permanent-bounce' : 'complaint', messageId, feedbackId, recipients };
}
