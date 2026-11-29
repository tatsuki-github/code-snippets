import {
  buildSuppressions,
  filterRecipients,
  type MailEvent,
} from "./emailSuppression";

const DAY = 24 * 3600 * 1000;
const events: MailEvent[] = [
  { email: "a@example.com", type: "hard_bounce", at: 1 * DAY },
  { email: "b@example.com", type: "soft_bounce", at: 1 * DAY },
  { email: "b@example.com", type: "soft_bounce", at: 2 * DAY },
  { email: "b@example.com", type: "soft_bounce", at: 3 * DAY },
  { email: "c@example.com", type: "unsubscribe", at: 4 * DAY },
];
const list = buildSuppressions(events);
console.log(list.map((s) => `${s.email}:${s.reason}`)); // a:hard_bounce, b:soft_bounce_limit, c:unsubscribe
console.log(
  filterRecipients(
    ["A@example.com", "d@example.com", "d@example.com", "bad"],
    list,
  ),
);
