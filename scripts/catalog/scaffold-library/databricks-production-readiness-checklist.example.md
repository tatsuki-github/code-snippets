# databricks-production-readiness-checklist.md の使い方

1. ジョブ・パイプラインごとに複写し、公開の 1 週間前から確認を始める。
2. 「1. 再実行と整合性」は、開発環境で実際に 2 回実行し、件数を比べて確かめる（読んで判断しない）。
3. 当てはまる部品: 再実行と排他は job_control、復元は delta_recovery、品質は dq_checks、性能は perf_diagnose、費用の確認は system_tables_monitoring.sql、削除の依頼は pii_erasure。
4. 未対応の項目は、対応する日と担当を書いて依頼主に共有する。delivery-checklist.md の「品質確認」に結果を添える。
