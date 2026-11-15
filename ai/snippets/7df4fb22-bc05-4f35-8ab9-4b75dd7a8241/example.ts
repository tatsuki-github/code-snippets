import { applyUnifiedDiff, diffLines, diffWords, renderInlineHtml, unifiedDiff } from './textDiff';

const before = 'apple\nbanana\ncherry\n';
const after = 'apple\nblueberry\ncherry\ndate\n';

console.log(unifiedDiff(before, after, { oldName: 'a/fruit.txt', newName: 'b/fruit.txt' })); // git diff / patch と同じ形式
console.log(applyUnifiedDiff(before, unifiedDiff(before, after)) === after); // true（文脈が合わなければ PatchApplyError）
console.log(diffLines(before, after)); // [{type:'equal',...},{type:'delete',...},{type:'insert',...}]
console.log(renderInlineHtml(diffWords('今日は晴れです', '今日は雨です'))); // 今日は<del>晴れ</del><ins>雨</ins>です（エスケープ済み）
