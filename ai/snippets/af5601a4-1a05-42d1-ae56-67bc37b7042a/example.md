# databricks-migration-plan-template.md の使い方

1. 2 章の棚卸しを、移行元のカタログと利用ログから機械的に作る（人に聞いた一覧だけに頼らない）。
2. 6 章の合格の基準を、利用部門と先に合意する。突き合わせは table_reconcile（行ごとの比較・集計の比較・報告書）で自動化する。
3. 5 章の過去分は job_control（区間ごとの台帳つきのバックフィル）で流し、途中から再開できるようにする。
4. 4 章の波ごとに、6 章の表を埋めた結果を残してから切り替える。
5. 移行先の構成は data-platform-design-template.md、切り替え前の確認は databricks-production-readiness-checklist.md に書く。
