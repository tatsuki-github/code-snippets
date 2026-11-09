import { accessibleNodes, can, effectiveLevel, wouldCreateCycle, type Entry, type Node } from './aclInherit';

const nodes: Node[] = [{ id: 'root', parentId: null }, { id: 'keiri', parentId: 'root', inherit: false }, { id: 'keiri2026', parentId: 'keiri' }, { id: 'eigyo', parentId: 'root' }];
const acl: Entry[] = [
  { nodeId: 'root', principal: 'group:all', allow: 'view' },    // 全社員が閲覧
  { nodeId: 'keiri', principal: 'group:finance', allow: 'edit' }, // 経理は継承を切り、経理部だけが編集
  { nodeId: 'eigyo', principal: 'user:u7', allow: 'manage' },
];
const taro = ['user:u1', 'group:all', 'group:finance'];
console.log(effectiveLevel(nodes, acl, taro, 'keiri2026').level); // edit(経理の設定を引き継ぐ)
console.log(effectiveLevel(nodes, acl, ['user:u2', 'group:all'], 'keiri2026').level); // none(経理は継承を切っているので、全社員の閲覧が届かない)
console.log(can(effectiveLevel(nodes, acl, ['user:u2', 'group:all'], 'eigyo'), 'view')); // true
console.log(accessibleNodes(nodes, acl, ['user:u2', 'group:all'], { includeTraverse: true }).map((n) => n.id)); // root, eigyo
console.log(wouldCreateCycle(nodes, 'keiri', 'keiri2026')); // true(自分の子孫には移動できない)
