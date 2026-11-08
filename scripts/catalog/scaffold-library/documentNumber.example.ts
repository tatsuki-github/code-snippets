import { DatabaseSync } from 'node:sqlite';
import { issueNumber, parseNumber, SEQUENCES_SQL } from './documentNumber';
import { transaction } from './sqliteDb';

const db = new DatabaseSync(':memory:');
db.exec(SEQUENCES_SQL);
db.exec('CREATE TABLE invoices (id INTEGER PRIMARY KEY, number TEXT NOT NULL UNIQUE, total INTEGER NOT NULL)');

// 書類の登録と採番を同じトランザクションにする(登録に失敗したら番号も戻り、欠番が出ない)
const issue = (total: number, at: Date) =>
  transaction(db, () => {
    const { number } = issueNumber(db, { prefix: 'INV', period: 'month' }, at);
    db.prepare('INSERT INTO invoices (number, total) VALUES (?, ?)').run(number, total);
    return number;
  });

console.log(issue(11000, new Date('2026-10-31T14:59:00Z'))); // INV-202610-0001(JST では 10/31 23:59)
console.log(issue(22000, new Date('2026-10-31T15:01:00Z'))); // INV-202611-0001(JST では 11/1 0:01 → 月が変わり 0001 に戻る)
console.log(parseNumber('INV-202611-0001')); // { prefix: 'INV', period: '202611', seq: 1 }
