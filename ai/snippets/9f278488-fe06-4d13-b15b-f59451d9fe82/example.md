# data-platform-design-template.md の使い方

1. requirements-hearing-sheet.md で「誰が・どの判断に・どのデータを使うか」を聞き、1 章と 3 章を埋める。
2. 4 章の層と名前の付け方を先に決める（後から変えると、権限とジョブの定義をすべて直すことになる）。
3. 6 章の権限は uc_grants（宣言から GRANT を作る）、7 章のジョブは databricks.yml（Asset Bundles）と対応させて書く。
4. 8 章の費用は、開発環境で 1 日分を実行した実績から見積もり直す。
5. 一般的な構成・画面・API は basic-design-template.md、運用の手順は operations-runbook-template.md に分けて書く。
