import { hashPassword, needsRehash, verifyPassword } from './passwordHash';

const stored = await hashPassword('correct horse battery staple'); // DB の password_hash 列へ保存
if (await verifyPassword('correct horse battery staple', stored)) {
  if (needsRehash(stored)) {
    // const upgraded = await hashPassword(inputPassword); await db.update(...)
  }
  console.log('login ok');
}
console.log(await verifyPassword('wrong', stored)); // false
