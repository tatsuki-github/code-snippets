function looksLikeEmailOrUpn(value: string): boolean {
  if (value.includes('@')) return true;
  if (/^d-/.test(value) && !value.includes(' ')) return true;
  return false;
}

function capitalizeLocalPart(localPart: string): string {
  if (!localPart) return 'User';
  return localPart.charAt(0).toUpperCase() + localPart.slice(1);
}

export function getDisplayName(name: string | undefined, email: string): string {
  const trimmedName = name?.trim();
  if (trimmedName && !looksLikeEmailOrUpn(trimmedName)) {
    return trimmedName;
  }

  const localPart = email.split('@')[0]?.trim();
  return capitalizeLocalPart(localPart || '');
}

export function getUserInitials(name: string | undefined, email: string): string {
  const displayName = getDisplayName(name, email);
  const firstChar = displayName.charAt(0);
  if (firstChar) return firstChar.toUpperCase();

  const emailChar = email.charAt(0);
  return emailChar ? emailChar.toUpperCase() : '?';
}

export function getGreeting(name: string | undefined, email: string): string {
  const displayName = getDisplayName(name, email);
  return `こんにちは、${displayName} さん`;
}
