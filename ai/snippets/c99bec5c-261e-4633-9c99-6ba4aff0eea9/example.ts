import { classifySesFeedback } from './sesEmailFeedback';

console.log(classifySesFeedback({
  notificationType: 'Bounce',
  mail: { sendingAccountId: '123456789012', messageId: 'msg', destination: ['demo@example.com'] },
  bounce: { bounceType: 'Permanent', feedbackId: 'feedback', bouncedRecipients: [{ emailAddress: 'demo@example.com' }] },
}, '123456789012'));
