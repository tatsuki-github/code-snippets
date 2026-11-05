/** App session lifetime: sid_* cookies and Redis `session:*` keys (keep in sync). */
export const SESSION_TTL_HOURS = 24;

export const SESSION_TTL_SEC = SESSION_TTL_HOURS * 60 * 60;

export const SESSION_TTL_MS = SESSION_TTL_SEC * 1000;
