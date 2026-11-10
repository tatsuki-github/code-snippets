import semver from "semver";

/** A common version must satisfy each original range, including its prerelease rules. */
export function rangesHaveCommonVersion(ranges: string[]): boolean {
  const parsed = ranges.map((range) => new semver.Range(range));
  const candidates = new Set(["0.0.0"]);
  const boundaries = parsed.flatMap((range) => range.set.flat());
  for (const comparator of boundaries) {
    if (!comparator.value) continue;
    const version = comparator.semver;
    if (version.prerelease.length) {
      const release = `${version.major}.${version.minor}.${version.patch}`;
      // A prerelease comparator opts into prereleases of this specific release.
      candidates.add(`${release}-0`);
      candidates.add(release);
      candidates.add(
        comparator.operator === ">" ? `${version.version}.0` : version.version,
      );
    } else if (comparator.operator === ">") {
      const max = Number.MAX_SAFE_INTEGER;
      const next =
        version.patch < max
          ? `${version.major}.${version.minor}.${version.patch + 1}`
          : version.minor < max
            ? `${version.major}.${version.minor + 1}.0`
            : `${version.major + 1}.0.0`;
      candidates.add(next);
    } else {
      candidates.add(version.version);
    }
  }
  // For each possible intersection, its first stable or prerelease version is
  // either the domain minimum or comes from one of its comparator boundaries.
  return [...candidates].some((version) =>
    parsed.every((range) => range.test(version)),
  );
}
