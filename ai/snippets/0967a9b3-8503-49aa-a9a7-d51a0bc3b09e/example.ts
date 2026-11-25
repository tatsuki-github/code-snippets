// GitHub Actions の matrix（shard: [1, 2, 3, 4]）の各台で:
//   npx tsx scripts/shard.ts ${{ matrix.shard }} 4 | xargs npx vitest run
// 実行時間の記録（test-durations.json）は main の CI で JUnit XML から作り、actions/cache などで次回へ渡す
import { existsSync, globSync, readFileSync } from 'node:fs'; // globSync は Node.js 22 以上
import { filesForShard, planShards, type Durations } from './testShard';

const [index, total] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? 1)];
const history: Durations = existsSync('test-durations.json') ? JSON.parse(readFileSync('test-durations.json', 'utf8')) : {};
const files = globSync('tests/**/*.test.ts');

console.error(
  planShards(files, total, history)
    .shards.map((s, i) => `#${i + 1}: ${s.files.length} 件 ${s.seconds} 秒`)
    .join('\n'),
);
console.log(filesForShard(files, index, total, history).join('\n'));

// 記録の更新（main の CI の最後で）:
//   const latest = durationsFromJUnit(readFileSync('junit.xml', 'utf8'));
//   writeFileSync('test-durations.json', JSON.stringify(mergeDurations(history, latest), null, 2));
