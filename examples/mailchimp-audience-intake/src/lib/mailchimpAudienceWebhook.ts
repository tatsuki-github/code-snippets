/** 呼び出し元で認証済みの application/x-www-form-urlencoded 通知を扱う。 */
export function parseMailchimpAudienceChange(form: string, expectedListId: string) {
  const params = new URLSearchParams(form);
  const read = (key: string) => {
    const values = params.getAll(key);
    if (values.length > 1) throw new TypeError('Duplicate Mailchimp parameter: ' + key);
    return values[0];
  };
  const listId = read('data[list_id]');
  const type = read('type');
  if (!expectedListId || listId !== expectedListId ||
      (type !== 'subscribe' && type !== 'unsubscribe' && type !== 'cleaned')) return null;
  const email = read('data[email]');
  const firedAt = read('fired_at');
  if (!email || !/^[^\s@]+@[^\s@]+$/.test(email) || !firedAt) throw new TypeError('Invalid Mailchimp contact event');
  return { listId, type, email, firedAt };
}
