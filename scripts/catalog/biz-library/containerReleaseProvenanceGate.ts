type Evidence = { digest: string; builder: string; scanDigest: string; scannedAt: number; critical: number };

export function checkContainerRelease(digest: string, evidence: Evidence, builders: string[], now: number, scanMaxAge: number) {
  if (!/^sha256:[a-f0-9]{64}$/.test(digest) || !Number.isSafeInteger(now) ||
      !Number.isSafeInteger(scanMaxAge) || scanMaxAge < 0 || !Number.isSafeInteger(evidence.scannedAt) ||
      !Number.isSafeInteger(evidence.critical) || evidence.critical < 0) throw new TypeError('Invalid release evidence');
  const reasons = [];
  if (evidence.digest !== digest || evidence.scanDigest !== digest) reasons.push('digest_mismatch');
  if (!builders.includes(evidence.builder)) reasons.push('builder_not_allowed');
  if (evidence.scannedAt > now || now - evidence.scannedAt > scanMaxAge) reasons.push('scan_outdated');
  if (evidence.critical > 0) reasons.push('critical_findings');
  return { allowed: reasons.length === 0, reasons };
}
