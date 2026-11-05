import { diffObjects } from './auditDiff';

const changes = diffObjects(
  { name: '山田', role: 'viewer', profile: { tel: '03-0000-0000' }, passwordHash: 'old', updatedAt: 1 },
  { name: '山田', role: 'admin', profile: { tel: '03-1111-1111' }, passwordHash: 'new', updatedAt: 2 },
);
console.log(changes);
// [{ path: 'role', before: 'viewer', after: 'admin' }, { path: 'profile.tel', ... }, { path: 'passwordHash', before: '[REDACTED]', after: '[REDACTED]' }]
