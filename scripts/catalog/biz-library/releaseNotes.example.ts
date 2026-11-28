import { nextVersion, parseCommit, renderChangelog } from './releaseNotes';

// git log --pretty='%s' v1.4.2..HEAD の出力を行ごとに渡す
const subjects = ['feat(api): 請求書の一括出力を追加', 'fix(auth): ログアウト後に古いトークンが使えた問題を修正', 'chore: 依存を更新', 'feat(ui)!: ボタンの色トークンを刷新'];
const commits = subjects.flatMap((s) => parseCommit(s) ?? []);
const version = nextVersion('1.4.2', commits); // 破壊的変更があるので 2.0.0
if (version) console.log(renderChangelog(version, '2026-04-01', commits));
