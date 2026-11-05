/** Literal tags, and the same tags after Markdown percent-encodes the braces. `{userId}` is the logged-in email. */
export const NOTIFICATION_LINK_TOKEN_PATTERN =
  /\{(workspaceID|workspaceId|groupId|userId)\}|%7[Bb](workspaceID|workspaceId|groupId|userId)%7[Dd]/g;

export type NotificationLinkValues = {
  workspaceID?: string | null;
  groupId?: string | null;
  /** Logged-in email. Fills `{userId}`. */
  userEmail?: string | null;
};

function tokenValue(name: string, values: NotificationLinkValues): string {
  const raw =
    name === 'workspaceID' || name === 'workspaceId'
      ? values.workspaceID
      : name === 'groupId'
        ? values.groupId
        : values.userEmail;
  return typeof raw === 'string' ? raw.trim() : '';
}

/**
 * Replace `{workspaceId}`, `{groupId}`, and `{userId}` in a link. `{workspaceID}` is the same workspace tag.
 * Returns null when a used tag has no value, so the click does not navigate.
 * Other text, including unknown `{tags}`, is left unchanged.
 */
export function resolveNotificationLink(
  template: string,
  values: NotificationLinkValues,
): string | null {
  const source = typeof template === 'string' ? template.trim() : '';
  if (!source) return null;

  let missing = false;
  const resolved = source.replace(
    NOTIFICATION_LINK_TOKEN_PATTERN,
    (_match, braceName: string | undefined, encodedName: string | undefined) => {
    const name = braceName || encodedName || '';
    const value = tokenValue(name, values);
    if (!value) {
      missing = true;
      return '';
    }
    return encodeURIComponent(value);
  },
  );

  if (missing) return null;
  return resolved;
}
