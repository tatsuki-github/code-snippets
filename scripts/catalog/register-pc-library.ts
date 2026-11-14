/**
 * Register the authored PC automation snippets (files, commands, archives, jobs) (scripts/catalog/pc-library/*).
 * Zero-dependency TypeScript (Web standard APIs; node: only where noted). Idempotent by source.path.
 * Usage: tsx scripts/catalog/register-pc-library.ts
 */
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CatalogStore, projectRoot } from '../../backend/src/catalog/store';
import { analyzeFiles } from '../../backend/src/catalog/analyze';
import { normalizeSnippet } from '../../shared/snippet';

type Spec = {
  name: string; title: string; purpose: string; group: 'pc';
  tags: string[]; aliases: string[]; /** 検索では二次扱いにする用途の語（別名が多すぎて、一般語で上位に出るのを防ぐ）。 */ moreUses?: string[]; extra?: string[]; runtime?: 'node' | 'universal'; ext?: 'ts' | 'js'; tech?: string[]; env?: string; caution: string; verification?: string;
};
const SPECS: Spec[] = [
  { name: 'fsScan', runtime: 'node', title: 'ファイル走査（フォルダを再帰的に調べて一覧・集計・絞り込み。glob・深さ・大きさ・更新日時・シンボリックリンクは追わない）', group: 'pc', purpose: 'フォルダを走査して、ファイルの一覧（相対パス・サイズ・更新日時・inode）を作る。glob（* ** ? [] {}）の include / exclude、深さ、種類、大きさ、更新日時で絞り込み、拡張子別・大きい順・古い順に集計できる。読み取りだけで何も変更しない。', tags: ['filesystem', 'scan', 'glob', 'directory', 'file-list'], aliases: ['ファイル一覧', 'フォルダ走査', 'ディレクトリを再帰的に走査', 'ファイルを探す', '大きなファイルを探したい', '古いファイルを探したい', 'glob', 'ファイルの集計', '拡張子別の集計', 'フォルダの容量調査'], caution: 'シンボリックリンクはたどらず、読めないフォルダは onError に渡して続ける。glob は正規表現を使わない照合器（* が続いても暴走しない）。Node.js 20 以上。ファイルを変更する処理は必ず fsPlan の applyPlan（dry-run → 実行 → undo）を通す。', verification: '同梱テスト（fsScan.test.ts）で glob の意味・正規表現の暴走（ReDoS）への耐性・深さ・種類・サイズ・更新日時・シンボリックリンク・権限・中断を実ファイルで検証済み。' },
  { name: 'fsPlan', runtime: 'node', title: 'ファイル操作の計画・検査・dry-run・実行・取り消し（移動・コピー・削除はごみ箱へ・上書きしない・日記つき）', group: 'pc', purpose: 'ファイルの移動・コピー・削除・フォルダ作成を「計画」として扱う。実行前に計画全体を検査し（範囲外・上書き・衝突・存在しない元・シンボリックリンク経由の脱出）、既定は dry-run。実行は 1 件ごとに日記へ残し、undo で逆順に元へ戻せる。削除は既定でごみ箱への移動で、完全な削除は明示したときだけ。', tags: ['filesystem', 'dry-run', 'undo', 'journal', 'safe-delete', 'file-operations'], aliases: ['ファイル操作', 'ファイルを安全に移動', 'ファイルを安全に削除', 'dry-run', '取り消し', 'undo', 'ごみ箱', 'ファイルの一括操作', 'ファイル整理の実行', '上書きしない'], caution: '起点（root）の外・.. ・絶対パス・シンボリックリンク経由で外へ出る指定は拒否する（コピー元だけ sourceRoots の絶対パスを許す）。検査のあとで状態が変わったら、その場で止まり、ここまでの日記で取り消せる。別のドライブ間の移動はコピーしてから消す。ごみ箱（.fsplan-trash）は走査から除くこと。Node.js 20 以上。ファイルを変更する処理は必ず fsPlan の applyPlan（dry-run → 実行 → undo）を通す。', verification: '同梱テスト（fsPlan.test.ts・25 件）で、各種の問題の検出・順序（玉突きと入れ替え）・dry-run・all-or-nothing の検査・取り消し・日記・競合（実行中の変化）・シンボリックリンクの脱出・改ざんされた日記・中断を実ファイルで検証済み。' },
  { name: 'fsRename', extra: ['fsPlan', 'fsScan'], runtime: 'node', title: 'ファイルの一括リネームと仕分けの計画（置換・連番・日付・全角半角・Windows 禁止文字・種類別や日付別のフォルダへ）', group: 'pc', purpose: 'ファイル名の一括変更（置換・正規表現・大文字小文字・拡張子・連番・日付・空白の整理・Windows で使えない文字の置換・全角英数の半角化・NFD の正規化・テンプレート）と、拡張子の種類・更新日・サイズ・パターンでのフォルダへの仕分けの計画を作る。衝突はエラー・番号付け・飛ばすから選べ、玉突きと入れ替えは実行できる順序に直す。実行は fsPlan。', tags: ['filesystem', 'rename', 'organize', 'batch-rename', 'sort-files'], aliases: ['一括リネーム', 'ファイル名を一括変更', '拡張子ごとにファイルを仕分け', 'ファイルを整理', 'ファイルの仕分け', '連番を付けたい', 'ファイル名の正規化', '日付をファイル名に', '写真の整理', 'フォルダ分け'], caution: '名前の入れ替え（a↔b）は一時的な名前を挟んで解決する。計画を作るだけで実行しない（fsPlan の applyPlan で dry-run → 実行）。大文字小文字を区別しないファイルシステムを既定で想定する。Node.js 20 以上。ファイルを変更する処理は必ず fsPlan の applyPlan（dry-run → 実行 → undo）を通す。', verification: '同梱テスト（fsRename.test.ts・26 件）で各ルール・衝突の 3 方式・動かないファイルの保護・玉突き・入れ替え・仕分けの各ルールを検証し、実ファイルで dry-run → 実行 → 取り消しまで確認済み。' },
  { name: 'fsDuplicates', extra: ['fsScan', 'fsPlan'], runtime: 'node', title: '重複ファイルの検出と整理の計画（サイズ → 部分ハッシュ → SHA-256。ハードリンクは除外・必ず 1 つ残す）', group: 'pc', purpose: '中身が同じファイルを見つける。サイズ → 先頭と末尾の部分ハッシュ → 全体の SHA-256 の順に絞り、ハードリンクと空のファイルは対象外、走査後に変わったものは外し、verify で 1 バイトずつの照合もできる。整理の計画は各グループで必ず 1 つ残し（古い・新しい・パスの短い・優先フォルダ）、残りをごみ箱へ移す／別のフォルダへ移す。', tags: ['filesystem', 'duplicates', 'dedupe', 'hash', 'sha256'], aliases: ['重複ファイル', '重複ファイルを探して整理', '重複を削除', '同じファイルを探す', 'ファイルのハッシュ', '容量を減らしたい', '重複写真'], caution: '全体のハッシュの計算は大きなファイルでは時間がかかる（候補にしぼってから読む）。ごみ箱（.fsplan-trash）は走査から除くこと。計画の実行は fsPlan（取り消せる）。Node.js 20 以上。ファイルを変更する処理は必ず fsPlan の applyPlan（dry-run → 実行 → undo）を通す。', verification: '同梱テスト（fsDuplicates.test.ts・14 件）で、先頭末尾が同じで途中だけ違う大きなファイル・ハードリンク・走査後の変更・グループの順序・残す基準・実行と取り消しを実ファイルで検証済み。' },
  { name: 'fsRetention', extra: ['fsPlan', 'fsScan'], runtime: 'node', title: 'バックアップの世代管理と古いファイルの整理の計画（直近N個・日・週・月・年ごとの最新・保持期間）', group: 'pc', purpose: 'バックアップの世代管理（どれを残しどれを消すか）の計画を作る。restic / Borg と同じ考え方で、直近 N 個・過去の期間・日ごと / 週ごと（ISO 週）/ 月ごと / 年ごとの最新を N 期間分残す。時差（日本は 540 分）、最低限残す個数、未来の時刻（時計のずれ）の保護、古いファイルの削除計画も備える。', tags: ['backup', 'retention', 'rotation', 'gfs', 'cleanup'], aliases: ['バックアップの世代管理', '世代管理', '古いファイルを自動で削除', '古いバックアップの削除', 'ログのローテーション', '保持期間', '日次週次月次', 'GFS', 'バックアップの保持ポリシー'], caution: '何も指定しない方針は例外（全部消す事故を防ぐ）。時刻は UTC 基準で tzOffsetMinutes で日の区切りを動かす。計画は fsPlan の delete（ごみ箱へ）。Node.js 20 以上。ファイルを変更する処理は必ず fsPlan の applyPlan（dry-run → 実行 → undo）を通す。', verification: '同梱テスト（fsRetention.test.ts・14 件）で、ISO 週（年またぎ・53 週）・時差・各方針・minKeep・未来の時刻・入力順への非依存・不正な方針を検証済み。' },
  { name: 'fsSync', extra: ['fsScan', 'fsPlan', 'fsDuplicates'], runtime: 'node', title: 'フォルダの差分と同期の計画（追加・変更・削除・更新日時の誤差・ミラーリング・取り消せる）', group: 'pc', purpose: '2 つのフォルダの差分（追加・変更・先にだけあるもの）を調べ、片方向の同期の計画を作る。更新日時の誤差（FAT の 2 秒）・大文字小文字・NFD を考慮し、更新日時だけ違うものはハッシュで見直せる。update は追加と更新だけ、mirror は先にだけあるものも消す（ごみ箱へ）。コピーは更新日時を引き継ぎ、置き換わる先のファイルは退避されて undo で戻せる。', tags: ['filesystem', 'sync', 'mirror', 'backup', 'diff'], aliases: ['フォルダの同期', 'フォルダを比較して同期', 'フォルダの差分', 'ミラーリング', 'バックアップの同期', 'rsync のような同期', 'ディレクトリの差分'], caution: '片方向の同期（双方向のマージ・衝突解決は対象外）。コピー先を起点にして applyPlan(dstRoot, ops, { sourceRoots: [srcRoot] }) で実行する。ごみ箱（.fsplan-trash）は走査から除くこと。Node.js 20 以上。ファイルを変更する処理は必ず fsPlan の applyPlan（dry-run → 実行 → undo）を通す。', verification: '同梱テスト（fsSync.test.ts・14 件）で差分の分類・誤差・大文字小文字・計画・実ファイルでの update / mirror・冪等性・取り消し・ハッシュでの見直しを検証済み。' },
  { name: 'runCommand', runtime: 'node', title: '外部コマンドの安全な実行（シェルを使わない・環境変数の許可リスト・タイムアウトで木ごと終了）と ffmpeg・ImageMagick・pdftoppm・tesseract・ssh・rsync・デスクトップ通知の引数ビルダー', group: 'pc', purpose: '外部コマンドを、実行ファイルと引数の配列で、シェルを使わずに実行する（; | $() ` を含む値もそのまま 1 つの引数）。環境変数は許可したものだけ渡し、タイムアウトで孫プロセスまで終了し、出力は上限まで、AbortSignal で中断できる。ffmpeg（変換・サムネイル・音声）・ImageMagick・pdftoppm・tesseract・ssh・rsync・OS の通知の引数を、危険な形式（URL・@ファイル・ハイフン始まり）を拒否して作る。', tags: ['command', 'spawn', 'subprocess', 'ffmpeg', 'imagemagick', 'ssh', 'rsync', 'notification', 'shell-injection'], aliases: ['外部コマンドを安全に実行', 'コマンド実行', 'プロセスの起動', 'ffmpeg で動画変換', '動画を変換したい', '画像をリサイズ', 'サムネイルを作りたい', 'PDF を画像に', 'OCR', 'SSH でコマンド実行', 'rsync', 'デスクトップ通知', 'スクリーンショット'], caution: 'ffmpeg は -n（上書きしない）で既存の出力があっても終了コード 0 を返すことがあるので、出力の有無を事前に確認する。macOS / Windows の通知は引数の組み立てだけを検証しており、実機の表示は未確認。.bat / .cmd は実行できない。ImageMagick は 6 系（convert）と 7 系（magick）を binary で選ぶ。Node.js 20 以上。ファイルを変更する処理は必ず fsPlan の applyPlan（dry-run → 実行 → undo）を通す。', verification: '同梱テスト（runCommand.test.ts・22 件）で、注入文字列の無害性・環境変数の遮断・タイムアウトでの孫プロセスの終了・SIGKILL・出力上限・文字の切れ目・中断・並列を実プロセスで検証し、ffmpeg・ImageMagick・pdftoppm は実際に実行して出力（PNG の幅など）を確認済み。' },
  { name: 'zipArchive', runtime: 'node', title: 'ZIP の作成・読み取り・安全な展開（日本語名・Shift_JIS の古い ZIP・Zip Slip と圧縮爆弾とシンボリックリンクの防止）', group: 'pc', purpose: '外部ライブラリなしで ZIP を作成（deflate / 無圧縮・UTF-8 名・UTC の更新日時・権限・フォルダ）、読み取り（CRC とサイズを確認・UTF-8 フラグのない古い ZIP は Shift_JIS）、安全に展開する。展開は外へ出るパス（../ ・絶対・ドライブ文字）・展開先のシンボリックリンク経由の書き込み・ZIP 内のシンボリックリンク・圧縮爆弾（合計・1 ファイル・倍率の上限）・上書き・特殊な権限ビットを防ぐ。', tags: ['zip', 'archive', 'compression', 'extract', 'zip-slip'], aliases: ['ZIP', 'ZIPで圧縮・展開', 'ZIP を作りたい', 'ZIP を解凍', '圧縮ファイル', 'アーカイブ', 'zip bomb', 'Zip Slip', 'アップロードされた ZIP の展開'], caution: 'ZIP64（4GB 以上・65535 件以上）・暗号化（検出して拒否）・分割 ZIP・deflate 以外の圧縮方式は非対応。メモリ上で処理するので数百 MB までの用途向け。ユーザーから受け取った ZIP は必ず extractZip で展開する。Node.js 20 以上。ファイルを変更する処理は必ず fsPlan の applyPlan（dry-run → 実行 → undo）を通す。', verification: '同梱テスト（zipArchive.test.ts・25 件）で、作成した ZIP を Python の zipfile と unzip で検査・展開して一致を確認し、Python・Info-ZIP が作った ZIP（日本語名・Shift_JIS・シンボリックリンク・暗号化）を読み、Zip Slip・圧縮爆弾・サイズの偽装・壊れた入力 3000 件のランダムな破損を検証済み。cp437 の変換表は Python のコーデックと全 128 文字で一致を確認済み。' },
  { name: 'jobScheduler', extra: ['cron'], runtime: 'node', title: '定期実行ジョブのスケジューラ（cron・一定間隔・重複実行の防止・複数プロセスのロック・再試行・タイムアウト・取りこぼしの実行・履歴）', group: 'pc', purpose: '常駐プロセスで定期実行するジョブを管理する。cron 式（時差つき）と一定間隔、重複実行の防止（飛ばす / 順番待ち / ロックファイルで複数プロセス間も）、再試行（回数と待ち時間）、タイムアウト（AbortSignal）、履歴（JSON Lines）、止まっていた間の取りこぼしを起動時に 1 回だけ実行、猶予つきの停止を備える。時計は差し替えられる。', tags: ['scheduler', 'cron', 'job', 'batch', 'retry', 'lock'], aliases: ['定期実行', 'ジョブスケジューラ', 'cron でジョブを実行', '定期的に処理を実行', 'バッチ処理', 'スケジュール実行', '二重実行を防ぎたい', 'タイマー', '夜間バッチ', '定期バックアップ'], caution: '1 台・1 プロセスで動く前提で、分散ジョブキューではない。ジョブは同じ入力で 2 回動いても壊れないように作る（再試行・取りこぼしの再実行・ロックの引き継ぎで、まれに重複して動きうる）。cron は tzOffsetMinutes の時刻で解釈する。タイムアウト後も、ジョブが実際に終わるまでは実行中として扱う。Node.js 20 以上。ファイルを変更する処理は必ず fsPlan の applyPlan（dry-run → 実行 → undo）を通す。', verification: '同梱テスト（jobScheduler.test.ts・16 件）で、時差つきの cron・間隔・長い待ち・重複実行の防止・再試行の待ち時間・タイムアウト・停止の猶予・履歴・取りこぼし・ロックの排他と引き継ぎ（落ちたプロセス・壊れたロック・別の台）を、差し替えた時計と実ファイルで検証済み。' },
  { name: 'csvStream', runtime: 'node', title: '巨大 CSV のストリーム処理（数 GB でもメモリ一定・引用符と改行・文字コード・集計・書き出し・数式注入の防止）と JSON ↔ CSV 変換', group: 'pc', purpose: 'CSV をチャンクごとに読み、1 行ずつ（ヘッダーつきならオブジェクトで）処理する。RFC 4180 の引用符・フィールド内の改行・\"\" ・CRLF・BOM・チャンクの切れ目をまたぐ構造に対応し、区切り文字・文字コード（Shift_JIS など）・列数の不一致（エラー / 補う / そのまま）・フィールド長と列数の上限を指定できる。グループ別の件数・合計・平均・最小・最大の集計、CSV の書き出し（BOM・改行・列の順序・Excel の数式注入の防止）、ネストした JSON との相互変換も備える。', tags: ['csv', 'stream', 'large-file', 'aggregate', 'etl', 'json'], aliases: ['巨大な CSV を処理', '大きな CSV', 'CSV を読み込む', 'CSV のストリーム処理', 'CSV を集計', 'CSV を JSON に変換', 'JSON を CSV に変換', 'CSV の文字コード変換', 'Excel で開ける CSV を出力', 'CSV の数式注入'], caution: '先頭から 1 回だけ読む逐次処理で、並べ替え・結合のように全体が必要な処理は別途（集計は groups の上限 maxGroups まで）。文字コードは TextDecoder が扱えるもの。数式注入の防止は書き出し側（formulaGuard）で、読み込み側は値をそのまま返す。Node.js 20 以上。ファイルを変更する処理は必ず fsPlan の applyPlan（dry-run → 実行 → undo）を通す。', verification: '同梱テスト（csvStream.test.ts・25 件）で、Python の csv モジュールとの出力の一致・1 バイトずつ分割した入力・引用符の切れ目・BOM・CRLF・Shift_JIS・ランダムな入力（ファズ）・上限・集計・書き出しの往復・数式注入の防止を検証済み。' },
  { name: 'logAnalyzer', runtime: 'node', title: 'ログ解析（Apache/nginx combined・JSON Lines・syslog・正規表現・件数の上位・パーセンタイル・時間帯別の推移・急増の検出・個人情報のマスク）', group: 'pc', purpose: 'アクセスログ・アプリケーションログ・syslog を 1 行ずつ読み（.gz も可）、期間・レベル・ステータス別の件数、リクエストの上位（件数が多いパス・IP・UA）、応答時間のパーセンタイル（nearest-rank）、転送量、時間帯別の推移（タイムゾーンつき）、急増の検出（MAD）、解析できなかった行の見本を、メモリを一定に保って集計する。IP のマスク・巨大な行の切り詰め・正規表現の暴走対策も備える。', tags: ['log', 'analysis', 'nginx', 'apache', 'syslog', 'access-log', 'percentile'], aliases: ['ログ解析', 'アクセスログを集計', 'nginx のログ', 'Apache のログ', 'エラーログの集計', 'ログから急増を検出', 'syslog を解析', 'JSON ログ', 'レスポンスタイムのパーセンタイル', 'ログを読む'], caution: '上位の集計は種類の数に上限（超えた分は otherKeys に数える）。パーセンタイルは標本（リザーバサンプリング）に基づく近似。syslog は年とタイムゾーンを呼び出し側で指定する。独自形式は parseWithRegex に正規表現を渡す（信頼できない正規表現は渡さない）。Node.js 20 以上。ファイルを変更する処理は必ず fsPlan の applyPlan（dry-run → 実行 → undo）を通す。', verification: '同梱テスト（logAnalyzer.test.ts・23 件）で、combined・JSON・syslog の解析・時刻とタイムゾーン・上位の集計と上限・パーセンタイル・時間帯別の推移・急増の検出・.gz・巨大な行・解析不能な行・正規表現の暴走（ReDoS）を検証済み。' },
  { name: 'fsWatch', extra: ['fsScan'], runtime: 'node', title: 'フォルダの監視（書き込みが終わるまで待つ・一時ファイルの無視・まとめて通知・順番に処理・サブフォルダ・起動前のファイル）', group: 'pc', purpose: 'フォルダに置かれた・更新されたファイルを、コピーやダウンロードが終わってから（サイズと更新日時が一定時間変わらなくなってから）通知する。fs.watch のイベントと定期的な確認の両方を使うので取りこぼしにくい。一時ファイル（.tmp・.part・.crdownload・~$・.DS_Store）は無視し、同時にできたファイルは 1 回のまとめで渡し、処理は 1 つずつ順番に呼ぶ。サブフォルダ（あとから作られたもの）・起動前からあるファイル（initialScan）・include / ignore・停止時に実行中の処理を待つ close を備える。', tags: ['watch', 'filesystem', 'inotify', 'file-watcher', 'automation'], aliases: ['フォルダを監視', 'ファイル監視', 'ファイルが置かれたら処理', 'ダウンロードフォルダの監視', 'フォルダに入ったファイルを自動処理', 'ファイルの変更を検知', 'ホットフォルダ', 'ファイルの書き込み完了を待つ'], caution: 'ネットワークドライブ・一部のコンテナの共有フォルダはイベントが届かないことがあるので、定期的な確認（pollMs）が補う。「書き込み完了」は一定時間の変化なしによる判定で、stableMs より長く止まる書き込みは途中で通知されうる（ファイルの内容の検証は処理側で）。追跡できる数に上限（maxPending）があり、超えた分は onError で知らせる。常駐プロセスで使う前提。Node.js 20 以上。ファイルを変更する処理は必ず fsPlan の applyPlan（dry-run → 実行 → undo）を通す。', verification: '同梱テスト（fsWatch.test.ts・16 件）で、状態機械を差し替えた時計で、実際のフォルダで、書き込み中は通知されず終わってから 1 回だけ通知・一時ファイルの無視と .part からの改名・サブフォルダ・消されたファイル・まとめの順序・処理の直列化・例外後の継続・更新の再通知・initialScan・close を検証済み。' },
];

const GROUP_LABEL: Record<Spec['group'], string> = { pc: 'PC操作・自動化' };
const dir = join(projectRoot, 'scripts/catalog/pc-library');
const store = new CatalogStore();
const existing = await store.list();
const bySource = new Map(existing.map((s) => [String(s.source?.path ?? ''), s]));
const importDeps = (imports: string[]) =>
  [...new Set(imports.filter((x) => !x.startsWith('.')).map((x) => (x.startsWith('node:') ? x.slice(5).split('/')[0]! : x.startsWith('@') ? x.split('/').slice(0, 2).join('/') : x.split('/')[0]!)))].map((name) => ({ name, range: null as string | null, kind: 'builtin' as const, notes: '標準ライブラリ。' }));

const now = new Date().toISOString();
let added = 0, updated = 0;
for (const s of SPECS) {
  const ext = s.ext ?? 'ts';
  const lang = ext === 'js' ? 'javascript' : 'typescript';
  const rel = `scripts/catalog/pc-library/${s.name}.${ext}`;
  const prev = bySource.get(rel);
  const read = async (f: string) => (await readFile(join(dir, f), 'utf8')).replace(/\r\n/g, '\n');
  const impl = { name: `${s.name}.${ext}`, language: lang, code: await read(`${s.name}.${ext}`), role: 'implementation' as const };
  const extras = await Promise.all((s.extra ?? []).map(async (n) => ({ name: `${n}.ts`, language: lang, code: await read(`${n}.ts`), role: 'implementation' as const })));
  const exampleName = `example.${ext}`;
  const example = { name: exampleName, language: lang, code: await read(`${s.name}.example.${ext}`), role: 'example' as const };
  // 同梱テスト: <name>.snippet-test.ts があれば <name>.test.ts として登録する（実装と同じ階層で vitest が実行できる）
  const testSource = await read(`${s.name}.snippet-test.ts`).catch(() => null);
  const testFiles = testSource ? [{ name: `${s.name}.test.ts`, language: lang, code: testSource, role: 'test' as const }] : [];
  const analyzed = analyzeFiles([impl, ...extras]);
  const usesSqlite = analyzed.imports.includes('node:sqlite');
  const sqliteRequirement = 'Node.js 22.13 以上（node:sqlite を使用）。@types/node も node:sqlite の型を含む版を使う。';
  const node = s.runtime === 'node';
  const isGas = s.tech?.[0] === 'Google Apps Script';
  const snippet = normalizeSnippet({
    schemaVersion: 2, id: prev?.id ?? randomUUID(), title: s.title,
    description: [
      s.purpose,
      `前提・注意: ${s.caution}`,
      usesSqlite ? `動作環境: ${sqliteRequirement}` : s.env ? s.env : isGas ? '動作環境: Google Apps Script（V8）。外部ライブラリ不要。' : node ? '動作環境: Node.js 20 以上（node:crypto を使用）。外部ライブラリ不要。' : '動作環境: Node.js 20 以上 / Cloudflare Workers / Deno / ブラウザ（Web 標準 API のみ使用）。外部ライブラリ不要。',
      `検証: ${s.verification ?? '単体テスト（tests/biz-*.test.ts）で境界値・異常系・攻撃的入力を検証済み。外部サービスへの実接続は未検証。'}`,
      '出典: 本リポジトリで作成（scripts/catalog/pc-library）。',
    ].join('\n'),
    technologies: s.tech ?? ['TypeScript'], category: 'Utilities', tags: [...(isGas ? ['javascript', 'gas'] : ['typescript']), GROUP_LABEL[s.group], ...s.tags, 'authored'],
    files: [impl, ...extras, example, ...testFiles], favorite: prev?.favorite ?? false, createdAt: prev?.createdAt ?? now, updatedAt: now, revision: prev ? prev.revision + 1 : 1,
    reuse: {
      status: 'ready', purpose: s.purpose, useCases: [`${s.title}が必要な案件の実装で。`, s.purpose, ...(s.moreUses ?? [])],
      notFor: ['実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え', '法令・税務・セキュリティの最終判断（利用先で確認する）'],
      aliases: [s.name, GROUP_LABEL[s.group], ...s.aliases, ...s.tags], runtime: s.runtime ?? 'universal', ssr: 'compatible', dependencies: importDeps(analyzed.imports),
      requirements: [usesSqlite ? sqliteRequirement : isGas ? 'Google Apps Script プロジェクトへ貼り付ける。' : node ? 'Node.js 20 以上。' : 'Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。'],
      exports: analyzed.exports, exampleFiles: [exampleName],
      steps: ['対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。', `実装ファイル ${[impl, ...extras].map((f) => f.name).join('、')} を同じフォルダへ配置し、import パスを調整する。`, `${exampleName} を参考に呼び出しを組み込む。`, '前提・注意に書かれた制約（保存先・上限・外部サービス設定）を満たす。'],
      adaptations: ['配置先・import パス・エラー型を対象プロジェクトの規約に合わせる。', 'ログ出力・環境変数の取得方法を対象環境に合わせる。'],
      invariants: ['セキュリティ上の検証（署名・有効期限・許可リスト・エスケープ）を弱めない。', '入力が不正な場合は黙って成功させず、例外または明示的な失敗を返す。'],
      limitations: [s.caution, '外部サービスとの実接続・負荷条件は利用先で確認する。'],
      checks: ['対象プロジェクトの型チェック・ビルドを実行する。', ...(testFiles.length ? [`同梱のテスト（${testFiles[0]!.name}）を利用先のvitestで実行する。`] : []), '使用例（' + exampleName + '）の入出力を確認する。', '本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。'],
    },
    source: { path: rel, commit: null, sha256: createHash('sha256').update([impl, ...extras].map((f) => f.code).join('\n')).digest('hex'), modified: false },
    provenance: [impl, ...extras].map((f) => ({ file: f.name, path: `scripts/catalog/pc-library/${f.name}`, commit: null, note: '本リポジトリで作成。' })),
  });
  if (prev && JSON.stringify(prev.files) === JSON.stringify(snippet.files) && prev.description === snippet.description && JSON.stringify(prev.reuse.exports) === JSON.stringify(snippet.reuse.exports) && JSON.stringify(prev.reuse.dependencies) === JSON.stringify(snippet.reuse.dependencies) && JSON.stringify(prev.reuse.limitations) === JSON.stringify(snippet.reuse.limitations) && JSON.stringify(prev.reuse.requirements) === JSON.stringify(snippet.reuse.requirements) && prev.title === snippet.title && JSON.stringify(prev.tags) === JSON.stringify(snippet.tags) && JSON.stringify(prev.reuse.aliases) === JSON.stringify(snippet.reuse.aliases) && JSON.stringify(prev.reuse.useCases) === JSON.stringify(snippet.reuse.useCases)) continue;
  await store.write(snippet);
  if (prev) updated++;
  else added++;
}
console.log(`updated ${updated}, registered ${added} business/AI snippets`);
