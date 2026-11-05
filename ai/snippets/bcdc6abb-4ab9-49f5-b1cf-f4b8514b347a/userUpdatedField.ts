const USER_UPDATABLE_FIELDS = ['invitedDate', 'lastLoginDate', 'withdrawnDate'] as const;

export type UserUpdatedField = (typeof USER_UPDATABLE_FIELDS)[number];

export function parseUserUpdatedField(value: string | undefined): UserUpdatedField | null {
  if (!value) return null;
  return (USER_UPDATABLE_FIELDS as readonly string[]).includes(value) ? (value as UserUpdatedField) : null;
}
