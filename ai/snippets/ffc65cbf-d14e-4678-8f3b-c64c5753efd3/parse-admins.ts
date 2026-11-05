/** ADMINS を小文字化した集合として返す（比較用） */
export function getAdminEmailSet(): Set<string> {
  const raw = process.env.ADMINS ?? "";
  const parts = raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return new Set(parts);
}

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return getAdminEmailSet().has(email.trim().toLowerCase());
}
