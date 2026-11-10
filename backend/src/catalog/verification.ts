import type { Snippet } from "../../../shared/snippet";
import { fingerprint } from "./analyze";

type Check = NonNullable<Snippet["verification"]>["checks"][number];
/** Keep current evidence together; archive evidence when its inputs have changed. */
export function recordVerification(
  snippet: Snippet,
  check: Check,
  checkedAt: string,
) {
  const currentFingerprint = fingerprint(snippet);
  const previous = snippet.verification;
  const sameVersion = previous?.fingerprint === currentFingerprint;
  const history = [...(snippet.verificationHistory ?? [])];
  if (previous && !sameVersion) history.push(previous);
  const checks = sameVersion
    ? previous.checks
        .filter((item) => item.kind !== check.kind)
        .map((item) => ({
          ...item,
          checkedAt: item.checkedAt ?? previous.checkedAt,
        }))
    : [];
  return {
    verification: {
      fingerprint: currentFingerprint,
      checkedAt,
      checks: [...checks, { ...check, checkedAt }],
    },
    ...(history.length ? { verificationHistory: history } : {}),
  };
}
