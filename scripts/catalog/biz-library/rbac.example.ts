import { createAuthorizer, ForbiddenError } from './rbac';

const auth = createAuthorizer({
  viewer: { permissions: ['post:read'] },
  editor: { permissions: ['post:create', 'post:update'], inherits: ['viewer'] },
  admin: { permissions: ['*'] },
});

console.log(auth.can(['editor'], 'post:read')); // true（viewer を継承）
console.log(auth.can(['editor'], 'post:delete')); // false（未許可は拒否）
console.log(auth.canOnResource(['editor'], 'post', 'update', 'u1', 'u2')); // false: 他人の投稿は post:update-any が必要
try {
  auth.assert(['viewer'], 'post:create');
} catch (e) {
  if (e instanceof ForbiddenError) console.log(e.status); // 403
}
