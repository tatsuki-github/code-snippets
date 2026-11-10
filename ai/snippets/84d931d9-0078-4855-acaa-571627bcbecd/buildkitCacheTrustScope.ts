type Build = { repository: string; commit: string; event: 'protected' | 'fork_pr' | 'branch'; branch?: string };

export function isolateBuildCache(build: Build) {
  if (!/^[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9][a-z0-9._-]{0,63}$/.test(build.repository) ||
      !/^[a-f0-9]{40}$/.test(build.commit) || !['protected', 'fork_pr', 'branch'].includes(build.event)) {
    throw new Error('Invalid build cache identity');
  }
  const trusted = build.repository + ':protected';
  if (build.event === 'protected') return { read: [trusted], write: trusted };
  if (build.event === 'fork_pr') return { read: [], write: null };
  const isolated = build.repository + ':branch-' + build.commit;
  return { read: [isolated], write: isolated };
}
