/**
 * Register the authored business / integration / AI snippets (scripts/catalog/biz-library/*).
 * Zero-dependency TypeScript (Web standard APIs; node: only where noted). Idempotent by source.path.
 * Usage: tsx scripts/catalog/register-biz-library.ts
 */
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { CatalogStore, projectRoot } from "../../backend/src/catalog/store";
import { analyzeFiles } from "../../backend/src/catalog/analyze";
import { normalizeSnippet } from "../../shared/snippet";
import { keepVerification, sameAuthored } from "./authored";

type Spec = {
  name: string;
  title: string;
  purpose: string;
  group:
    | "auth"
    | "payment"
    | "japan"
    | "data"
    | "infra"
    | "integration"
    | "ai"
    | "output";
  tags: string[];
  aliases: string[];
  /** 検索では二次扱いにする用途の語（別名が多すぎて、一般語で上位に出るのを防ぐ）。 */ moreUses?: string[];
  extra?: string[];
  runtime?: "node" | "universal";
  ext?: "ts" | "js";
  tech?: string[];
  env?: string;
  caution: string;
  verification?: string;
};
const SPECS: Spec[] = [
  {
    name: "dockerIsolatedJobArgv",
    title: "Docker隔離ジョブの制約付き起動",
    group: "infra",
    purpose:
      "固定ダイジェストの許可済みイメージを、ネットワークなし・非root・読み取り専用・リソース上限付きで起動する引数を作ります。",
    tags: ["コンテナ実行"],
    aliases: ["docker-isolated-job-argv", "コンテナ実行"],
    caution:
      "Linuxコンテナ用です。ホストのDockerソケット、追加マウント、ポート公開は渡しません。信頼できないコードを実行する場合は専用VMや別の隔離ランタイムで動かします。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "dockerJobExitOutcome",
    title: "コンテナジョブの終了原因分類",
    group: "infra",
    purpose:
      "Dockerの状態を使って、ジョブ自身の終了コード、OOM、起動エラー、キャンセルを区別します。",
    tags: ["コンテナ実行"],
    aliases: ["docker-job-exit-outcome", "コンテナ実行"],
    caution:
      "終了コード137だけではOOMと判定しません。キャンセルは実行台帳から渡します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "dockerJobRuntimeInspection",
    title: "起動前コンテナのDocker設定照合",
    group: "infra",
    purpose:
      "Docker inspectの出力を読み、起動前にネットワーク、特権、マウント、制約の設定を照合します。",
    tags: ["コンテナ実行"],
    aliases: ["docker-job-runtime-inspection", "コンテナ実行"],
    caution:
      "隔離ジョブ用の限定した設定を検査します。検証後は対象のコンテナIDで開始し、ランタイム選定とホスト分離を別途行います。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "dockerJobDeadlineSignal",
    title: "コンテナジョブ停止の猶予と強制終了",
    group: "infra",
    purpose:
      "期限・キャンセルで停止要求を送り、同じ試行が停止猶予を超えた場合だけ強制終了を選びます。",
    tags: ["コンテナ実行"],
    aliases: ["docker-job-deadline-signal", "コンテナ実行"],
    caution:
      "停止時刻は要求が永続化された値を渡します。Docker操作は試行に対応する不変のコンテナIDで行います。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "dockerWorkspaceBindApproval",
    title: "コンテナ用入力ディレクトリの読み取り専用割り当て",
    group: "infra",
    purpose:
      "解決済みの入力パスがジョブ専用ディレクトリ配下にあるときだけ、読み取り専用マウントを計画します。",
    tags: ["コンテナ実行"],
    aliases: ["docker-workspace-bind-approval", "コンテナ実行"],
    caution:
      "候補とルートはホスト側でrealpath相当を実施し、同じ実行ホストの信頼できるディレクトリから渡します。サブマウントも読み取り専用にできるLinux環境を対象にします。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "ociPlatformManifestPinning",
    title: "OCIマルチアーキテクチャのマニフェスト固定",
    group: "infra",
    purpose:
      "OS・CPU・バリアントが一致する実行用マニフェストを1つ選び、子イメージのダイジェストを返します。",
    tags: ["OCIイメージ"],
    aliases: ["oci-platform-manifest-pinning", "OCIイメージ"],
    caution:
      "インデックスの署名と配布元は取得側で検証します。バリアントを含めて明示的に一致させます。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "ociBlobDescriptorVerify",
    title: "OCI取得データのサイズとダイジェスト検証",
    group: "infra",
    purpose: "展開前の実バイトをOCI descriptorのサイズとSHA-256に照合します。",
    tags: ["OCIイメージ"],
    aliases: ["oci-blob-descriptor-verify", "OCIイメージ"],
    caution:
      "取得時点でも上限を適用します。レイヤーの場合は配布された圧縮バイト列に対して検証します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "registryTagPaginationOrigin",
    title: "レジストリのタグ一覧ページ送り制限",
    group: "infra",
    purpose:
      "タグ一覧の次ページURLを同じHTTPSオリジンとリポジトリに制限し、カーソル循環を検知します。",
    tags: ["OCIイメージ"],
    aliases: ["registry-tag-pagination-origin", "OCIイメージ"],
    caution:
      "LinkヘッダーはHTTPクライアントで解析したrel=nextの参照を渡します。リダイレクトは自動追従しない設定にします。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "containerReleaseProvenanceGate",
    title: "コンテナリリースの由来・スキャン照合",
    group: "infra",
    purpose:
      "固定イメージのダイジェストと、CIの由来証跡、脆弱性スキャンの対象と有効期間を照合します。",
    tags: ["OCIイメージ"],
    aliases: ["container-release-provenance-gate", "OCIイメージ"],
    caution:
      "署名を検証済みの証跡だけを入力します。脆弱性の重要度や例外の承認は組織のルールを適用します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "registryImagePromotionCas",
    title: "環境間のコンテナイメージ昇格と競合検知",
    group: "infra",
    purpose:
      "検証済みのダイジェストを昇格し、現在のタグと期待値の違いや再試行を区別します。",
    tags: ["OCIイメージ"],
    aliases: ["registry-image-promotion-cas", "OCIイメージ"],
    caution:
      "CASの対象は配備台帳です。レジストリが条件付き更新を提供しない場合は、書き込みを単一のコントローラーに集約します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "kubernetesSandboxJobManifest",
    title: "Kubernetes隔離バッチJobのマニフェスト生成",
    group: "infra",
    purpose:
      "許可済みイメージとRuntimeClassを固定し、Podの特権、ホストとの共有、リソースを制限したJobを生成します。",
    tags: ["Kubernetes隔離"],
    aliases: ["kubernetes-sandbox-job-manifest", "Kubernetes隔離"],
    caution:
      "RuntimeClassの実体とnamespaceのegress制御はクラスタ管理側で設定します。Jobが起動できることはクラスタ内で確認します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "kubernetesJobNetworkPolicy",
    title: "隔離Jobから特定サービスへの通信許可",
    group: "infra",
    purpose:
      "ジョブPodの受信を遮断し、指定したnamespaceとPodラベルの組にだけTCP送信を許可します。",
    tags: ["Kubernetes隔離"],
    aliases: ["kubernetes-job-network-policy", "Kubernetes隔離"],
    caution:
      "NetworkPolicyは加算されるため、別ポリシーで追加の許可がない専用namespaceを使います。DNSが必要な場合は別ルールを追加します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "kubernetesJobTerminalConditions",
    title: "Kubernetes Jobの終了条件と成果物回収待ち",
    group: "infra",
    purpose:
      "Jobの早期判定と全Pod停止後の終了条件を分け、成果物回収に進める時点を判定します。",
    tags: ["Kubernetes隔離"],
    aliases: ["kubernetes-job-terminal-conditions", "Kubernetes隔離"],
    caution:
      "コントローラーの終端条件を監視します。watch切断時は再取得し、リソースバージョンをKubernetes APIの仕様に沿って扱います。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "kubernetesRuntimeOverheadBudget",
    title: "隔離ランタイムのPodオーバーヘッド込み容量計算",
    group: "infra",
    purpose:
      "コンテナ要求とRuntimeClassのPodオーバーヘッドを合算し、利用可能なCPU・メモリ・Pod枠で並列数を求めます。",
    tags: ["Kubernetes隔離"],
    aliases: ["kubernetes-runtime-overhead-budget", "Kubernetes隔離"],
    caution:
      "通常コンテナだけの同型Podを想定します。initコンテナや配置制約はスケジューラー側で扱います。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "kubernetesJobOutputBeforeTtl",
    title: "Jobの成果物回収とTTL削除の調整",
    group: "infra",
    purpose:
      "実行時のUIDと回収台帳を照合し、成果物の回収・確定済み・削除間際を区別します。",
    tags: ["Kubernetes隔離"],
    aliases: ["kubernetes-job-output-before-ttl", "Kubernetes隔離"],
    caution:
      "TTLに近い場合は成果物を別ストレージへ保存済みか確認し、Pod内ファイルだけに依存しない構成にします。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "microvmEphemeralJobLifecycle",
    title: "一時マイクロVMの実行と後片付け",
    group: "infra",
    purpose:
      "一時VMを閉域で作成し、コマンドが失敗した場合も停止して両方のエラーを区別します。",
    tags: ["Vercel Sandbox"],
    aliases: ["microvm-ephemeral-job-lifecycle", "Vercel Sandbox"],
    caution:
      "createとrunCommandの実装を実行環境から渡します。曖昧な作成失敗やホスト切断に備え、VM側にも短い有効期限を設定します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "microvmApprovedToolCommand",
    title: "エージェントのサンドボックス用コマンド選択",
    group: "infra",
    purpose:
      "登録済みのツールIDだけから実行ファイルと引数を作り、モデルが任意のコマンドやオプションを追加できないようにします。",
    tags: ["Vercel Sandbox"],
    aliases: ["microvm-approved-tool-command", "Vercel Sandbox"],
    caution:
      "登録するツールは固定の実行ファイルと引数からなるラッパーとします。ラッパーが外部入力をさらに解釈する場合は、その入口でも検証します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "microvmNetworkAllowlist",
    title: "一時VMの送信先を承認済みHTTPSホストに限定",
    group: "infra",
    purpose:
      "必要な送信先だけをVercel Sandboxの許可ホストに変換し、ワイルドカードや未承認ホストを拒否します。",
    tags: ["Vercel Sandbox"],
    aliases: ["microvm-network-allowlist", "Vercel Sandbox"],
    caution:
      "承認済みホストは管理側の設定から読み込みます。許可範囲はホスト単位なので、APIパス単位の制約はプロキシ側で行います。",
    extra: ["safeUrl"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "microvmSnapshotRestoreApproval",
    title: "一時VMスナップショットの再利用判定",
    group: "infra",
    purpose:
      "利用者、固定イメージ、ポリシー版、期限が一致する場合に限りスナップショットを再利用します。",
    tags: ["Vercel Sandbox"],
    aliases: ["microvm-snapshot-restore-approval", "Vercel Sandbox"],
    caution:
      "利用者の秘密や一時トークンを保存していないスナップショットを対象にします。判定に使うメタデータは保存側で管理します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "microvmPreviewReadinessSession",
    title: "VM再開後のプレビュー疎通判定",
    group: "infra",
    purpose:
      "現在のセッションだけの疎通を数え、連続成功を確認してからプレビューを公開します。",
    tags: ["Vercel Sandbox"],
    aliases: ["microvm-preview-readiness-session", "Vercel Sandbox"],
    caution:
      "疎通確認はVM内から対象プロセスに対して行い、URLの公開範囲はアクセス制御側で管理します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "sandboxArchiveExtractionManifest",
    title: "隔離ジョブのアーカイブ展開前検査",
    group: "infra",
    purpose:
      "アーカイブの相対パス、ファイル型、重複、展開サイズを検査し、展開可能な項目だけを計画します。",
    tags: ["隔離ジョブ成果物"],
    aliases: ["sandbox-archive-extraction-manifest", "隔離ジョブ成果物"],
    caution:
      "実行側でも展開バイト数を計測し、空の専用ディレクトリでパスを安全に開きます。PAXなどの拡張を解決した後のメタデータを使います。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "sandboxOutputContentVerification",
    title: "隔離ジョブ成果物の内容と提出先照合",
    group: "infra",
    purpose:
      "実行ID・成果物名・MIME・バイト列を許可された出力宣言と照合します。",
    tags: ["隔離ジョブ成果物"],
    aliases: ["sandbox-output-content-verification", "隔離ジョブ成果物"],
    caution:
      "宣言は実行台帳で管理します。MIMEはファイル型を判別した後に渡し、受け渡し先のストレージでも上限を適用します。",
    extra: ["ociBlobDescriptorVerify"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "sandboxJobLogByteBudget",
    title: "隔離ジョブログのUTF-8バイト制限",
    group: "infra",
    purpose:
      "標準出力・標準エラーを個別に制限し、分割されたUTF-8文字を途中で表示しません。",
    tags: ["隔離ジョブ成果物"],
    aliases: ["sandbox-job-log-byte-budget", "隔離ジョブ成果物"],
    caution:
      "実行層では出力をストリームで受け取り、制限後も適切に読み捨てるか停止します。表示時のエスケープや秘密情報の除去は別の処理です。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "sandboxArtifactRangeContinuity",
    title: "成果物ダウンロード再開の範囲・ETag照合",
    group: "infra",
    purpose:
      "部分取得の開始オフセットと強いETagを照合し、途中で置き換わったファイルへの追記を拒否します。",
    tags: ["隔離ジョブ成果物"],
    aliases: ["sandbox-artifact-range-continuity", "隔離ジョブ成果物"],
    caution:
      "リダイレクト先は取得側で検証し、取得完了後は全体のダイジェストも確認します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "sandboxScratchCleanupSelection",
    title: "隔離実行の作業領域を安全に回収",
    group: "infra",
    purpose:
      "実行基盤の管理ラベルとリース期限を照合し、活動中の領域を除いた削除候補を返します。",
    tags: ["隔離ジョブ成果物"],
    aliases: ["sandbox-scratch-cleanup-selection", "隔離ジョブ成果物"],
    caution:
      "一覧と削除の間に更新される可能性があるため、削除前にもIDと世代をCASで確認します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "buildkitSecretEnvPlan",
    title: "BuildKitの秘密を環境変数参照で渡す計画",
    group: "infra",
    purpose:
      "CIの資格情報をBuildKitのシークレット参照に変換し、秘密値を起動引数に含めません。",
    tags: ["コンテナCI"],
    aliases: ["buildkit-secret-env-plan", "コンテナCI"],
    caution:
      "Dockerfileとビルダーを信頼できる場合に限定します。シークレットのマウント先で実行される処理は値を読めます。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "buildkitCacheTrustScope",
    title: "外部PRと本番ビルドのキャッシュ分離",
    group: "infra",
    purpose:
      "CIで検証したリポジトリ・イベント・コミットから、読み書きできるキャッシュ名前空間を分けます。",
    tags: ["コンテナCI"],
    aliases: ["buildkit-cache-trust-scope", "コンテナCI"],
    caution:
      "入力はCIイベントを検証してから渡します。レジストリ側の書き込み権限も同じ範囲に限定します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "composeEphemeralTestStack",
    title: "CIのCompose統合テストを実行ごとに分離",
    group: "infra",
    purpose:
      "実行と試行からComposeのプロジェクト名を作り、同じ名前を使う起動と後片付けの引数を生成します。",
    tags: ["コンテナCI"],
    aliases: ["compose-ephemeral-test-stack", "コンテナCI"],
    caution:
      "信頼できるテスト用Composeファイルに限定します。固定のcontainer_name、外部ネットワーク・ボリューム、ホストポートを定義しない前提です。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "sandboxJobRetryBoundary",
    title: "隔離ジョブの再試行と副作用の境界",
    group: "infra",
    purpose:
      "コンテナの起動失敗と処理中断を区別し、書き込みの結果が不明な場合は照会に回します。",
    tags: ["コンテナCI"],
    aliases: ["sandbox-job-retry-boundary", "コンテナCI"],
    caution:
      "副作用の有無は実行台帳と外部サービスの確定情報から判定します。再試行する場合も同じ操作キーを使用します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "dockerVerifiedContainerRun",
    title: "Docker隔離コンテナの作成・検査・実行・削除",
    group: "infra",
    purpose:
      "作成した不変IDで設定を照合し、制約に合うコンテナだけを実行して、成功・失敗に関係なく削除します。",
    tags: ["コンテナCI"],
    aliases: ["docker-verified-container-run", "コンテナCI"],
    caution:
      "Docker操作はシェルを介さず、管理下の専用デーモンに接続します。作成応答を受け取れなかった場合の回収は実行基盤側で扱います。",
    extra: ["dockerIsolatedJobArgv", "dockerJobRuntimeInspection"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "workflowPortPlan",
    title: "AIワークフローのDAG・出力ポート・並列段階の事前検査",
    group: "ai",
    purpose:
      "AIや外部APIの出力を後続ステップへつなぐ定義を検査し、実行できる並列段階を求めます。",
    tags: ["ワークフロー定義"],
    aliases: ["workflow-compile-port-bindings", "ワークフロー定義"],
    caution:
      "バインド元は直接の依存に限定します。各ポートの実データと権限は実行側で検証します。",
    extra: ["workflowDag"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "workflowExclusiveSwitch",
    title: "AIワークフローの排他的分岐と曖昧な条件の拒否",
    group: "ai",
    purpose:
      "構造化したAI出力から実行する分岐を一つ選び、複数の条件に当てはまる定義を検出します。",
    tags: ["ワークフロー定義"],
    aliases: ["workflow-exclusive-switch", "ワークフロー定義"],
    caution:
      "JSON Pointerとプリミティブの厳密比較に限定します。モデルに条件式や処理先を生成させません。",
    extra: ["jsonPointer"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "workflowItemJoin",
    title: "AIバッチの項目単位再試行とfan-in確定",
    group: "ai",
    purpose:
      "並列処理の結果を項目ごとに照合し、未到着や再試行待ちと確定済みを区別します。",
    tags: ["ワークフロー定義"],
    aliases: ["workflow-fan-in-item-retries", "ワークフロー定義"],
    caution:
      "結果の入力は同じバッチの試行記録に限定します。確定結果を公開する処理は永続層で一度だけ実行します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "workflowRecordTrigger",
    title: "レコード変更トリガーの連続版・対象項目・重複受付",
    group: "ai",
    purpose:
      "CRMなどの更新で、指定項目が変わった場合だけワークフローを開始します。",
    tags: ["ワークフロー定義"],
    aliases: ["workflow-record-change-trigger", "ワークフロー定義"],
    caution:
      "認証済みの同一レコードの連続版を渡します。欠落版を飛ばして処理せず、受付キーは永続層で一意にします。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "workflowCronCatchup",
    title: "常時動作ワークフローのcron取り逃し回収と実行キー",
    group: "ai",
    purpose:
      "停止中に予定されていた実行を、チェックポイントから上限つきで回収します。",
    tags: ["ワークフロー定義"],
    aliases: ["workflow-cron-catchup", "ワークフロー定義"],
    caution:
      "UTC基準です。実行予定時刻から作るキーを永続層で一意にし、投入とチェックポイント更新を一緒に行います。",
    extra: ["cron"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "workflowReplayCheckpoint",
    title: "ワークフロー再開時の定義版・成果物・依存完了照合",
    group: "ai",
    purpose:
      "中断したワークフローを再開するとき、検証済み成果物のあるステップだけを再利用します。",
    tags: ["実行の再開と復旧"],
    aliases: ["workflow-replay-checkpoint", "実行の再開と復旧"],
    caution:
      "成果物のダイジェストは実データから確認して渡します。定義版が違う実行は移行手順を別に用意します。",
    extra: ["workflowDag"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "workflowWorkerLease",
    title: "ワークフローワーカーの期限付きリースと古い書き込みの防止",
    group: "ai",
    purpose:
      "ワーカー交代時にフェンシング番号を進め、前のワーカーの遅延した完了を拒否します。",
    tags: ["実行の再開と復旧"],
    aliases: ["workflow-worker-fencing-lease", "実行の再開と復旧"],
    caution:
      "取得と確定は同じ永続行のCASで行います。外部サービスにも冪等キーを渡し、リース期限だけで副作用の重複を防がないようにします。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "workflowDeadlineRetry",
    title: "ワークフローのRetry-Afterと期限を守る再試行計画",
    group: "ai",
    purpose:
      "一時障害で、外部サービスの再試行指定と実行全体の期限を両方守る時刻を求めます。",
    tags: ["実行の再開と復旧"],
    aliases: ["workflow-retry-after-deadline", "実行の再開と復旧"],
    caution:
      "自動再試行が許可された操作のHTTP応答が対象です。タイムアウトで結果が不明な書き込みは別の照合へ回します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "workflowSagaRollback",
    title: "失敗したAIワークフローの逆順補償と未確定時の保留",
    group: "ai",
    purpose:
      "書き込みに成功したステップだけを逆順で取り消し、結果が不明な補償は先に照合します。",
    tags: ["実行の再開と復旧"],
    aliases: ["workflow-saga-rollback-order", "実行の再開と復旧"],
    caution:
      "成功順と補償の状態は永続台帳から渡します。補償も冪等な処理として実装します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "workflowSignalDeadline",
    title: "待機ワークフローの完了通知とタイムアウト競合",
    group: "ai",
    purpose:
      "外部完了通知を受信時刻で照合し、遅れて配送された期限内通知を取りこぼさないようにします。",
    tags: ["実行の再開と復旧"],
    aliases: ["workflow-signal-timeout-race", "実行の再開と復旧"],
    caution:
      "watermarkは、その時刻までの永続受信記録を読み切った値です。永続層で最初の確定を一意にします。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "workflowApprovalQuorum",
    title: "AIワークフローの役割別承認・否決・提案版照合",
    group: "ai",
    purpose:
      "同じ提案版に対する承認を役割別に数え、担当者の二重投票と自分の申請の承認を防ぎます。",
    tags: ["有人承認と手動復旧"],
    aliases: ["workflow-multi-role-approval", "有人承認と手動復旧"],
    caution:
      "承認者の一覧はサーバーから渡します。承認後の操作は提案ダイジェストと結び付け、永続ストアで一度だけ確定します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "workflowReviewerCapacity",
    title: "AIレビューの期限順・担当者容量・申請者分離",
    group: "ai",
    purpose:
      "レビュー待ちの案件を期限の早い順に、担当可能なレビュアーへ割り当てます。",
    tags: ["有人承認と手動復旧"],
    aliases: ["workflow-reviewer-capacity-dispatch", "有人承認と手動復旧"],
    caution:
      "担当者の権限と稼働状況は信頼できる台帳から渡します。割り当ての予約は保存時に再検査します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "workflowApprovalForm",
    title: "ボット承認フォームの項目・選択肢・提出版照合",
    group: "ai",
    purpose:
      "ボットの承認カードから返る値を、提示した選択肢、入力上限、フォームの版に照合します。",
    tags: ["有人承認と手動復旧"],
    aliases: ["workflow-approval-form-admission", "有人承認と手動復旧"],
    caution:
      "署名と提出者の権限を検証してから呼び出します。ブラウザから届くフォーム定義は信頼しません。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "workflowHumanCorrection",
    title: "AI抽出の人手訂正を許可項目だけ反映して再開",
    group: "ai",
    purpose:
      "レビュー担当者が訂正できる項目を絞り、古い版への訂正で新しい結果を上書きしないようにします。",
    tags: ["有人承認と手動復旧"],
    aliases: ["workflow-human-correction-resume", "有人承認と手動復旧"],
    caution:
      "訂正できる値は文字列かnullです。状態と再開キーは永続層の同じトランザクションで保存します。",
    extra: ["jsonMergePatch"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "workflowChangePreview",
    title: "AIワークフローの書き込み前プレビューと対象環境の照合",
    group: "ai",
    purpose:
      "提案された変更を実行前に確認し、対象環境と許可された操作の範囲から外れた変更を止めます。",
    tags: ["有人承認と手動復旧"],
    aliases: ["workflow-operator-dry-run", "有人承認と手動復旧"],
    caution:
      "入力は操作メタデータだけです。実行時は承認、同一版の照合、権限確認を行います。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "agentToolBatchBudget",
    title: "エージェントのツール一括予算と全件事前検査",
    group: "ai",
    purpose:
      "複数のツール呼び出しを受けたとき、呼び出し数と操作単位を合算して実行前に判定します。",
    tags: ["エージェント実行計画"],
    aliases: ["agent-tool-batch-budget", "エージェント実行計画"],
    caution:
      "単位数はサーバーが定義します。予算の予約と実行の記録は永続層で原子的に行います。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "agentReplanDependencies",
    title: "エージェントの前提変更で下流だけを再計画",
    group: "ai",
    purpose:
      "参照データの版が変わったとき、影響のあるステップだけを失効させ、無関係な結果を再利用します。",
    tags: ["エージェント実行計画"],
    aliases: ["agent-replan-stale-dependencies", "エージェント実行計画"],
    caution:
      "再利用対象は検証済み成果物だけです。既に確定した外部操作を再実行する場合は別の承認と照合が必要です。",
    extra: ["workflowDag"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "agentToolConflictLayers",
    title: "同じ資源を操作するエージェントツールの競合直列化",
    group: "ai",
    purpose:
      "モデルが提案した並列操作から、同じ資源を変更する操作だけを順番に並べます。",
    tags: ["エージェント実行計画"],
    aliases: ["agent-conflicting-tool-layers", "エージェント実行計画"],
    caution:
      "資源キーはサーバーで正規化して渡します。実行時の外部ロックや並行ワーカーの調整は別に行います。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "agentArtifactExport",
    title: "エージェント成果物の許可パス・サイズ・型の検査",
    group: "ai",
    purpose:
      "隔離環境から出力された成果物を、許可フォルダー、サイズ、型、チェックサムで検査します。",
    tags: ["エージェント実行計画"],
    aliases: ["agent-artifact-export-manifest", "エージェント実行計画"],
    caution:
      "入力は信頼済みのファイル一覧です。実際に読むときは実パスとシンボリックリンクを照合し、ハッシュを再確認します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "agentCompletionReceipts",
    title: "エージェントの完了報告を外部操作の確認票と照合",
    group: "ai",
    purpose:
      "エージェントの報告前に、必要な操作が対象ワークスペースと同じ提案内容で確定したことを確認します。",
    tags: ["エージェント実行計画"],
    aliases: ["agent-completion-receipt-gate", "エージェント実行計画"],
    caution:
      "確認票は接続先の照会など、信頼済みの記録から用意します。モデルの自己申告を確認票に使いません。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "a2aTaskLifecycle",
    title: "A2Aタスクの状態遷移と終端からの巻き戻り防止",
    group: "ai",
    purpose:
      "エージェント間タスクを状態通知から更新し、別タスクの通知や終了後の巻き戻りを拒否します。",
    tags: ["マルチエージェント連携"],
    aliases: ["a2a-task-lifecycle-reducer", "マルチエージェント連携"],
    caution:
      "A2A状態を正規化し、アダプターが付けた単調なseqを渡します。seqはA2Aのワイヤー項目として扱いません。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "a2aSkillEndpoint",
    title: "A2A Agent Cardのスキル・バインディング・接続先選択",
    group: "ai",
    purpose:
      "外部エージェントのカードから、要求スキルを持つ許可済みのHTTPS接続先を選びます。",
    tags: ["マルチエージェント連携"],
    aliases: ["a2a-agent-card-skill-endpoint", "マルチエージェント連携"],
    caution:
      "正規化済みのカードを入力します。発行元と認証方式は別に検証し、ネットワーク層でもDNS解決とリダイレクトを管理します。",
    extra: ["safeUrl"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "a2aArtifactAssembly",
    title: "A2A成果物のappend・lastChunkと分割テキスト復元",
    group: "ai",
    purpose:
      "エージェントから届く分割成果物を、appendとlastChunkを照合して確定します。",
    tags: ["マルチエージェント連携"],
    aliases: ["a2a-artifact-text-assembly", "マルチエージェント連携"],
    caution:
      "TextPartを連結する用途に限定します。受信順のseqはアダプターで付け、バイナリや外部URLは別処理にします。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "a2aTaskInputResume",
    title: "A2Aの入力待ちタスクへ回答を戻す権限・版照合",
    group: "ai",
    purpose:
      "人への質問で止まっているタスクに、同じ担当者・コンテキスト・版からの回答だけを受け付けます。",
    tags: ["マルチエージェント連携"],
    aliases: ["a2a-task-input-resume", "マルチエージェント連携"],
    caution:
      "担当者IDは認証済みセッションから取得します。回答受付キーの一意性と状態更新は同じトランザクションで保証します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "a2aDelegationScope",
    title: "エージェント間委任の再委任上限と引き渡しデータ最小化",
    group: "ai",
    purpose:
      "別のエージェントに渡す項目を明示的に選び、同じ担当へ戻る循環や再委任の増えすぎを防ぎます。",
    tags: ["マルチエージェント連携"],
    aliases: ["a2a-delegation-data-minimization", "マルチエージェント連携"],
    caution:
      "プロジェクトと送信先の許可はサーバー設定で渡します。委任データに生の認証情報を入れません。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "botWorkflowStatusReply",
    title: "複数チャネルのボットから本人のワークフロー進捗だけ照会",
    group: "ai",
    purpose:
      "同じ進捗照会ハンドラーを複数チャネルで使い、本人に許可された状態だけを返信します。",
    tags: ["複数チャネルのボット"],
    aliases: ["chat-sdk-workflow-status-bot", "複数チャネルのボット"],
    caution:
      "本人とワークスペースは認証済みのチャネル情報から渡します。スレッドへの返信にはチャネル側の権限も確認します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "botThreadRehydrate",
    title: "ボットスレッドの永続状態をチャネル・版・期限で復元",
    group: "ai",
    purpose:
      "再起動したボットが保存済みスレッドを復元するとき、ワークスペースと設定版を確認します。",
    tags: ["複数チャネルのボット"],
    aliases: ["bot-thread-state-rehydrate", "複数チャネルのボット"],
    caution:
      "スレッドIDとワークスペースはアダプターの検証済み情報から渡します。再購読前には接続先の権限を確認します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "botInboundCoalescing",
    title: "短時間に連投されたボット宛メッセージの静穏時間集約",
    group: "ai",
    purpose:
      "利用者の連投を一つの処理にまとめ、最後のメッセージから一定時間後に確定します。",
    tags: ["複数チャネルのボット"],
    aliases: ["bot-inbound-quiet-window", "複数チャネルのボット"],
    caution:
      "同じチャネル・利用者の受信記録だけを渡します。時刻はサーバーの受信時刻で、確定と消費は原子的に行います。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "botOutboxReconcile",
    title: "送信結果不明のボット返信をチャネル側で照合",
    group: "ai",
    purpose:
      "ボット返信の送信結果が不明なとき、チャネルの記録で確認できるまで二重送信を保留します。",
    tags: ["複数チャネルのボット"],
    aliases: ["bot-outbox-reply-reconcile", "複数チャネルのボット"],
    caution:
      "チャネルの照会結果と整合性の保証はアダプターから渡します。再送できる場合も同じ冪等キーを使用します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "botBridgeLoopGuard",
    title: "複数ボット間で転送が循環する場合の停止と履歴付与",
    group: "ai",
    purpose:
      "メッセージの転送履歴からボット間のループを検出し、許可した接続先へだけ転送します。",
    tags: ["複数チャネルのボット"],
    aliases: ["bot-bridge-loop-guard", "複数チャネルのボット"],
    caution:
      "転送履歴は自サービスが作った署名済みメタデータから取得します。利用者本文に含まれる履歴文字列は無視します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "grokHookSignedIntake",
    title: "Grok Bot推論フックの署名検証と重複検出",
    group: "ai",
    purpose:
      "署名済みの生ボディを照合し、テナントとリクエストIDで再配信を判定します。",
    tags: ["Grok Bot"],
    aliases: ["grok-hook-signed-intake", "Grok Bot"],
    caution:
      "claimは原子的な登録に接続します。拒否や許可の返却側は、正当な再配信に対し保存済みの判定を取得してください。",
    extra: ["svixWebhook", "webhookSignature"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "grokHookPromptPolicy",
    title: "Grok Botプロンプトフックの情報持ち出し検査",
    group: "ai",
    purpose:
      "複数のブロック型を対象に固定マーカーを検出し、本文を含まない拒否理由を返します。",
    tags: ["Grok Bot"],
    aliases: ["grok-hook-prompt-policy", "Grok Bot"],
    caution:
      "文字列マーカーとサイズ上限を題材にしています。実サービスの検査ルールはデータ分類と運用要件に合わせます。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "grokHookToolBatchPolicy",
    title: "Grok Botのツール実行前ポリシー",
    group: "ai",
    purpose:
      "同じ応答から生じたすべてのツール呼び出しを検査し、外部ツールの名前・ツールセット・検証済みオリジン・対象を照合します。",
    tags: ["Grok Bot"],
    aliases: ["grok-hook-tool-batch-policy", "Grok Bot"],
    caution:
      "許可する操作の引数形状を明示します。フックに送られない操作の制御は接続サービスや実行環境側に置きます。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "grokHookRolloutMode",
    title: "Grok Bot推論フックのShadow・障害時モード検証",
    group: "ai",
    purpose:
      "判定結果と通信障害を区別し、監視専用と本番適用の想定結果を比較します。",
    tags: ["Grok Bot"],
    aliases: ["grok-hook-rollout-mode", "Grok Bot"],
    caution:
      "フックの運用設定を検証するシミュレータです。設定未取得、ロールアウト率、サーキットブレーカーは別途管理します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "grokHookAuditCorrelation",
    title: "Grok Bot推論フックの監査ログ突合",
    group: "ai",
    purpose:
      "同じテナントとリクエストIDのログを突合し、疎通確認を集計対象から分離します。",
    tags: ["Grok Bot"],
    aliases: ["grok-hook-audit-correlation", "Grok Bot"],
    caution:
      "識別子と判定コードだけを出力します。セッションIDは複数の会話で共有されます。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "assistantWatchlistChanges",
    title: "常駐リサーチボットのウォッチリスト差分検知",
    group: "ai",
    purpose:
      "監視項目ごとに観測履歴を保存し、一時的な欠落を待ってから変更を通知します。",
    tags: ["Muse"],
    aliases: ["assistant-watchlist-change-detection", "Muse"],
    caution:
      "取得自体に失敗した回は観測として取り込まず、観測時刻のCASで並行更新を管理します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "assistantResearchEvidence",
    title: "リサーチボットの根拠鮮度と矛盾チェック",
    group: "ai",
    purpose:
      "主張ごとに有効な期間内の出典を絞り、賛否が混在する主張を確認待ちに回します。",
    tags: ["Muse"],
    aliases: ["assistant-research-evidence-freshness", "Muse"],
    caution:
      "賛否ラベルは引用を読んだ調査処理から受け取ります。取得時刻を資料の公表時刻と区別してください。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "assistantClarificationSlots",
    title: "個人アシスタントの不足条件を聞き返すタスク受付",
    group: "ai",
    purpose:
      "信頼できる条件定義から入力候補を検査し、不足や曖昧さがある項目の質問だけを返します。",
    tags: ["Muse"],
    aliases: ["assistant-clarification-slots", "Muse"],
    caution:
      "候補の型と選択肢は業務定義から設定します。本人の確認が必要な項目をモデルの推測で埋めない設計です。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "assistantDigestCheckpoint",
    title: "日次ダイジェストの配信区間とチェックポイント",
    group: "ai",
    purpose: "確定済みの取込連番区間から決定的な配信IDと出力順序を作ります。",
    tags: ["Muse"],
    aliases: ["assistant-digest-checkpoint", "Muse"],
    caution:
      "through以下のイベントが揃ったスナップショットを渡し、配信済み確認とチェックポイントの更新を原子的に記録します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "assistantSourceIndependence",
    title: "リサーチボットの独立出典数チェック",
    group: "ai",
    purpose:
      "登録済みの配信元と編集主体を照合し、同じ主体による転載を1票にまとめます。",
    tags: ["Muse"],
    aliases: ["assistant-source-independence", "Muse"],
    caution:
      "独立性は運用側で確認した配信元・編集主体の台帳で管理します。URLや候補のURLホストだけで独立性を判断しません。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "agentPermissionLayers",
    title: "常駐エージェントの組織・利用者ポリシー合成",
    group: "ai",
    purpose:
      "接続済みアプリの操作権限に組織と利用者の制約を重ね、現在のポリシー版で判定します。",
    tags: ["Dots"],
    aliases: ["dot-style-agent-permission-layers", "Dots"],
    caution:
      "ポリシーとアプリ権限はサーバーから渡します。対象が明示されていない場合は遮断します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "agentDraftApprovalBinding",
    title: "メール下書きと送信承認の内容照合",
    group: "ai",
    purpose:
      "承認後に宛先や件名、本文が変わっていないことをハッシュと有効期限で確かめ、送信計画を作ります。",
    tags: ["Dots"],
    aliases: ["dot-style-agent-draft-approval", "Dots"],
    caution:
      "CLIは送信計画を返します。送信側で配信IDを一意に登録し、承認者と下書きIDを信頼できる台帳から読み込みます。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "agentBrowserViewportGuard",
    title: "画面操作エージェントの古いスクリーンショットによるクリック防止",
    group: "ai",
    purpose:
      "画面認識時のタブ・文書・表示領域が一致する場合だけ、領域内の座標を実行計画に含めます。",
    tags: ["Dots"],
    aliases: ["agent-browser-action-viewport-guard", "Dots"],
    caution:
      "viewRevisionにはスクロール、ズーム、再描画で変わる識別子を実行環境側から設定します。比較とクリックの間隔を最小限にしてください。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "agentRoutineRevocation",
    title: "アプリ接続失効時の常駐ルーチン一時停止",
    group: "ai",
    purpose:
      "定期タスクが登録されたときの権限と現在の接続状態を比較し、失効や接続の変更で一時停止します。",
    tags: ["Dots"],
    aliases: ["dot-style-agent-routine-revocation", "Dots"],
    caution:
      "自動再開はせず、利用者が新しい権限を確認したうえで登録を更新します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "agentActivityView",
    title: "常駐エージェントの本人向け活動一覧",
    group: "ai",
    purpose:
      "本人の操作履歴を実行・世代単位に絞り、同じ実行の最新状態と確認が必要な操作を返します。",
    tags: ["Dots"],
    aliases: ["dot-style-agent-activity-view", "Dots"],
    caution:
      "永続層でも利用者スコープを絞り、表示用の固定項目だけを返します。サンプルの連番は利用者内で単調増加する前提です。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "botChannelAttachmentRouting",
    title: "複数チャネルのボット添付ルーティング",
    group: "ai",
    purpose:
      "チャネルのMIME・サイズ・件数制約で添付を分け、共有リンクが許可されない場合は手動確認に回します。",
    tags: ["エージェント運用"],
    aliases: ["bot-channel-attachment-routing", "エージェント運用"],
    caution:
      "リンクの発行はアクセス管理されたストレージ側で行います。ここでは実ファイルや公開URLを出力しません。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "agentTenantFairQueue",
    title: "複数テナントのAIジョブを公平に選ぶキュー",
    group: "ai",
    purpose:
      "テナントごとの同時実行枠を守り、ラウンドロビンで待機中のジョブを選びます。",
    tags: ["エージェント運用"],
    aliases: ["agent-tenant-fair-queue", "エージェント運用"],
    caution:
      "キューの選択・枠の確保・カーソル保存は同じトランザクションで確定します。期限切れは別経路で記録してください。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "agentConnectorSecretBinding",
    title: "エージェントのコネクタ資格情報を実行側だけに渡す",
    group: "ai",
    purpose:
      "実行テナント・コネクタ・アクション・許可された送信先に資格情報の参照を束縛します。",
    tags: ["エージェント運用"],
    aliases: ["agent-connector-secret-binding", "エージェント運用"],
    caution:
      "モデルへ渡すツール定義には参照も含めず、実行側でのみVaultの値を解決します。リダイレクトやDNSの接続制御は送信側で行います。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "workflowDeadLetterRedrive",
    title: "失敗したAIジョブのデッドレター再投入",
    group: "ai",
    purpose:
      "隔離時と一致するリビジョン、回数上限、原因コードを確認し、元ジョブを参照する新しい試行を作ります。",
    tags: ["エージェント運用"],
    aliases: ["workflow-dead-letter-redrive", "エージェント運用"],
    caution:
      "元のペイロードを表示せず、登録済みの参照から解決します。再投入IDの一意性と状態更新を永続側で保証します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "workflowResearchBriefApproval",
    title: "調査から承認付き配信計画までのAIワークフロー",
    group: "ai",
    purpose:
      "調査の根拠、ブリーフ生成、承認、配信計画をDAGとしてつなぎ、再試行と承認待ちを確認します。",
    tags: ["エージェント運用"],
    aliases: ["workflow-research-brief-approval", "エージェント運用"],
    caution:
      "ローカルの生成処理と配信計画を使います。実行台帳のCAS、承認サービス、送信outboxは呼び出し側に接続します。",
    extra: [
      "workflowDag",
      "assistantResearchEvidence",
      "workflowApprovalQuorum",
    ],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "groundedSupportChat",
    title: "AIサポートチャットの回答・引用・有人引き継ぎ",
    group: "ai",
    purpose:
      "問い合わせを許可済みのFAQで回答し、根拠がない場合は有人対応へ引き継ぎます。",
    tags: ["AIチャット"],
    aliases: ["ai-sdk-support-chat", "AIチャット"],
    caution:
      "呼び出し側で認証し、検索に渡すテナントIDはセッションから取得します。引用IDの一致は回答の意味的な正しさとは別に評価します。",
    extra: ["promptTemplate"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "chatReplyCommit",
    title: "AI回答保存のリビジョン照合と同一リクエスト再送",
    group: "ai",
    purpose:
      "生成中に履歴が更新されても別のターンに回答を書き込まないよう、リビジョンとリクエストIDを照合します。",
    tags: ["AIチャット"],
    aliases: ["chat-reply-revision-commit", "AIチャット"],
    caution:
      "永続層では読み取り・比較・更新をCASまたは同じトランザクションで行います。認証済みの会話を渡します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "chatSseReplay",
    title: "AIチャットSSEの再開カーソル・欠番・未完了検出",
    group: "ai",
    purpose:
      "切断したチャットのSSEを確定済みイベント番号から再開し、欠番や途中終了を検出します。",
    tags: ["AIチャット"],
    aliases: ["chat-sse-cursor-replay", "AIチャット"],
    caution:
      "同じ生成IDのイベント列だけを渡します。再開カーソルは検証済みイベントの保存と一緒に進めます。",
    extra: ["sse"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "chatUserParts",
    title: "AIチャットのクライアント入力からuserテキストだけ受理",
    group: "ai",
    purpose:
      "クライアントから届くメッセージ部品を検査し、偽のassistant・toolメッセージを会話履歴へ混入させません。",
    tags: ["AIチャット"],
    aliases: ["chat-user-parts-admission", "AIチャット"],
    caution:
      "UIの新規userメッセージ専用です。信頼済みの履歴・ツール結果・添付はサーバーで別に読み込みます。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "chatGenerationReducer",
    title: "AIチャット再生成で古いストリームの到着を隔離",
    group: "ai",
    purpose:
      "再生成の後で届いた古い応答やキャンセル済みイベントをUIの状態に反映しないようにします。",
    tags: ["AIチャット"],
    aliases: ["chat-generation-tab-race", "AIチャット"],
    caution:
      "生成IDはサーバーで一意に割り当てます。未着イベントがある場合は再開・再読み込みを行います。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "supportHandoffDecision",
    title: "AI問い合わせの有人引き継ぎと優先度決定",
    group: "ai",
    purpose:
      "問い合わせを自動回答・要確認・有人引き継ぎに振り分け、利用者の有人希望を優先します。",
    tags: ["問い合わせ対応"],
    aliases: ["support-human-handoff", "問い合わせ対応"],
    caution:
      "リスク分類はサーバーのルールで渡します。モデルの確信度は補助入力として扱い、有人希望や必須対応を上書きしません。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "orderChatDisclosure",
    title: "注文状況チャットの本人照合と公開項目抽出",
    group: "ai",
    purpose:
      "注文照会で本人・店舗・注文番号のすべてを照合し、応答に必要な項目だけをモデルへ渡します。",
    tags: ["問い合わせ対応"],
    aliases: ["order-status-chat-privacy", "問い合わせ対応"],
    caution:
      "本人と店舗は認証済みセッションから渡します。不一致は一律に照会不可として返し、存在の有無を区別しません。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "chatTicketDedupe",
    title: "チャット起点CRMチケットの依頼単位重複排除",
    group: "ai",
    purpose:
      "同じチャットターンから繰り返し起票された依頼を識別し、別の問い合わせと混ぜずにまとめます。",
    tags: ["問い合わせ対応"],
    aliases: ["chat-crm-ticket-dedupe", "問い合わせ対応"],
    caution:
      "チケットの作成は永続ストアの一意制約またはCRMの冪等キーで保護します。本文・顧客名はキーへ入れません。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "handoffEvidencePacket",
    title: "有人引き継ぎ要約の会話引用検証と連絡先マスク",
    group: "ai",
    purpose:
      "要約が参照する発言を照合し、担当者に渡す抜粋から連絡先をマスクします。",
    tags: ["問い合わせ対応"],
    aliases: ["chat-handoff-evidence-packet", "問い合わせ対応"],
    caution:
      "認証済みの同一スレッドを入力します。マスクは既存の検出規則が対象で、自由記述の機密情報は運用側でも確認します。",
    extra: ["piiMask"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "chatLocaleQueue",
    title: "多言語チャットの言語交渉と有人キュー振り分け",
    group: "ai",
    purpose:
      "利用者の言語希望に対応できる有効なキューへ振り分け、該当言語が閉じていれば受付に残します。",
    tags: ["問い合わせ対応"],
    aliases: ["multilingual-chat-queue", "問い合わせ対応"],
    caution:
      "対応言語・受付状態はサーバー設定を使います。Accept-Languageは利用者の希望として扱い、居住地の推定には使いません。",
    extra: ["acceptLanguage"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "ragRankFusion",
    title: "RAG ハイブリッド検索のReciprocal Rank Fusion",
    group: "ai",
    purpose:
      "キーワード検索とベクトル検索を順位で統合し、尺度が異なるスコアを直接比較せずに再ランクします。",
    tags: ["RAG検索"],
    aliases: [
      "rag-hybrid-rank-fusion",
      "RAG検索",
      "再ランキング",
      "リランキング",
      "検索結果 統合",
      "ベクトル検索 キーワード検索 併用",
      "順位の統合",
    ],
    caution:
      "検索元の各リストは同じ認可済みID空間を使います。重みと順位定数は評価データで調整します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "ragRevisionAcl",
    title: "RAG資料の版と閲覧権限の評価順序",
    group: "ai",
    purpose:
      "資料の有効版を先に確定し、新版で閲覧権限が外れた利用者に旧版が出ないようにします。",
    tags: ["RAG検索"],
    aliases: ["rag-revision-acl-query", "RAG検索"],
    caution:
      "候補には最新版と権限変更・削除の記録を含めます。検索の前段でもテナントを絞り込みます。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "ragEvidenceSpans",
    title: "RAGの資料版とUnicode範囲を照合する逐語引用",
    group: "ai",
    purpose:
      "生成AIの引用が資料の版・位置・原文に一致するかを検証し、再現可能な引用を返します。",
    tags: ["RAG検索"],
    aliases: ["rag-verbatim-evidence-spans", "RAG検索"],
    caution:
      "開始と終了はUnicodeコードポイント単位の半開区間です。引用元は認可済み資料に限定し、回答全体の正しさは別に評価します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "ragIndexReconcile",
    title: "RAGインデックスの再埋め込み・権限更新・削除計画",
    group: "ai",
    purpose:
      "資料スナップショットを比較し、本文変更と権限変更を別の更新として扱います。",
    tags: ["RAG検索"],
    aliases: ["rag-source-index-reconcile", "RAG検索"],
    caution:
      "削除を含むため、完全に取得した同一テナントの台帳を渡します。結果を適用するときは版を固定して公開を切り替えます。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "ragMarkdownSections",
    title: "RAG向けMarkdown見出し・コードフェンス付き文書分割",
    group: "ai",
    purpose:
      "文書を見出しごとに分け、埋め込みと引用に使う見出し階層と元テキストの位置を保持します。",
    tags: ["RAG検索"],
    aliases: ["rag-markdown-section-chunking", "RAG検索"],
    caution:
      "ATX見出しとコードフェンスを扱います。位置はUTF-16です。HTML、Setext、入れ子コンテナは利用先で事前処理します。",
    extra: ["chunkText"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "agentActionGrant",
    title: "AIエージェントの承認を操作・担当者・引数へ暗号的に束縛",
    group: "ai",
    purpose:
      "人が承認した操作を署名し、操作実行時に担当者・期限・変更されていない引数を照合します。",
    tags: ["AIエージェント"],
    aliases: ["agent-approved-action-binding", "AIエージェント"],
    caution:
      "発行は本人確認と承認が済んだサーバーで行います。grantIdの一度限りの消費を実行記録と原子的に処理します。",
    extra: ["canonicalJson", "webhookSignature"],
    runtime: "node",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "agentEffectLedger",
    title: "エージェント副作用の実行リースと結果不明の隔離",
    group: "ai",
    purpose:
      "同じ操作の再実行を防ぎ、通信途絶で結果が不明な処理を照会待ちにします。",
    tags: ["AIエージェント"],
    aliases: ["agent-effect-execution-ledger", "AIエージェント"],
    caution:
      "永続層でoperation IDを一意にし、状態更新はCASで行います。結果不明の操作は接続先で照合してから再実行します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "agentToolScope",
    title: "エージェントの役割・許可スコープ・承認別ツール公開",
    group: "ai",
    purpose:
      "セッションの権限に合うツールだけをモデルに公開し、書き込み操作には承認要否を付けます。",
    tags: ["AIエージェント"],
    aliases: ["agent-role-tool-inventory", "AIエージェント"],
    caution:
      "実行直前にも同じ権限を再確認します。ツールの定義と役割はサーバーで管理します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "agentFetchRoute",
    title: "エージェント取得ツールの公開HTTPS・パス許可リスト",
    group: "ai",
    purpose:
      "モデルが指定したURLを、信頼済みの公開オリジンと許可パスに限定します。",
    tags: ["AIエージェント"],
    aliases: ["agent-fetch-route-allowlist", "AIエージェント"],
    caution:
      "ネットワーク層でも名前解決後の接続先を検査し、リダイレクトを禁止します。許可オリジンはモデルに設定させません。",
    extra: ["safeUrl"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "agentValidatedTools",
    title: "モデル提案のツール引数検証と内部エラーの非公開化",
    group: "ai",
    purpose:
      "モデルから届くツール引数をスキーマで検査してから実行し、内部エラーの詳細をモデルへ返さないようにします。",
    tags: ["AIエージェント"],
    aliases: ["agent-validated-tool-runner", "AIエージェント"],
    caution:
      "入力検査に加え、利用先で権限と副作用の冪等性を管理します。対応するJSON Schemaは既存バリデーターの範囲です。",
    extra: ["toolLoop", "claudeClient", "structuredOutput"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "voiceVadHysteresis",
    title: "音声AIのVADヒステリシスと発話区間",
    group: "ai",
    purpose:
      "短いノイズで応答を開始しないよう、連続フレームのVADスコアから発話の開始・終了を求めます。",
    tags: ["音声AI"],
    aliases: ["voice-vad-utterance-boundaries", "音声AI"],
    caution:
      "VADモデルの推定済みスコアを入力します。固定20msフレーム用の例で、途切れた音声は別区間として処理します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "voiceBargeIn",
    title: "音声AIの割り込み時に再生済み位置だけを保持",
    group: "ai",
    purpose:
      "利用者が話し始めたとき、現在の応答を停止し、実際に再生された位置で会話履歴を切り詰めます。",
    tags: ["音声AI"],
    aliases: ["voice-barge-in-playback", "音声AI"],
    caution:
      "再生確定時刻はクライアントまたは音声ゲートウェイで測ります。clear後に返る確認は再生完了として数えません。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "voiceTranscriptRevisions",
    title: "音声文字起こしの訂正版・部分結果・確定結果の統合",
    group: "ai",
    purpose:
      "順不同の文字起こしイベントから、最新の確定セグメントだけを時刻順にまとめます。",
    tags: ["音声AI"],
    aliases: ["voice-transcript-final-order", "音声AI"],
    caution:
      "各認識サービスのイベントを共通形式へ変換してから使います。最新版が途中結果なら、その区間は確定一覧に入れません。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "voiceContactReadback",
    title: "音声受付の折り返し番号の読み上げ確認",
    group: "ai",
    purpose:
      "音声認識した折り返し番号を本人の再入力と照合し、古い会話の確認を拒否します。",
    tags: ["音声AI"],
    aliases: ["voice-contact-readback", "音声AI"],
    caution:
      "数字へ転写済みの番号だけを扱います。認証や電話番号の実在確認には使わず、ログには番号末尾だけを残します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "voiceBookingHold",
    title: "電話AI予約の仮押さえと期限切れ競合検査",
    group: "ai",
    purpose:
      "同じ枠を複数の通話が予約しないよう、確定枠と有効な仮押さえを照合します。",
    tags: ["音声AI"],
    aliases: ["voice-booking-slot-hold", "音声AI"],
    caution:
      "時刻はUTCのミリ秒です。検索と仮押さえは同じトランザクションで実行し、空き枠確定後にカレンダーを更新します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "ocrReadingOrder",
    title: "文書AIのOCRブロックを列・行・位置から読み順へ復元",
    group: "ai",
    purpose:
      "順不同のOCRブロックを、ページ、列、行、横位置の順で並べてモデルへ渡します。",
    tags: ["文書AI"],
    aliases: ["ocr-columns-reading-order", "文書AI"],
    caution:
      "OCRから列番号とブロック座標が得られる場合を対象にします。表構造や縦書きの復元は別工程です。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "docAiPageBatches",
    title: "PDF抽出AIのページ・入力サイズ・トークン上限別分割",
    group: "ai",
    purpose:
      "文書AIに渡すページを原順序のまま分割し、トークンと画像サイズの上限を同時に守ります。",
    tags: ["文書AI"],
    aliases: ["pdf-ai-page-budget-batches", "文書AI"],
    caution:
      "各ページの見積値はモデルと解像度に合わせて入力します。単独でも上限を超えるページは再処理に回します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "docFieldEvidence",
    title: "契約文書AIの抽出候補とページ原文の照合",
    group: "ai",
    purpose:
      "契約書などの抽出候補を、ページ原文と項目別の形式に照らして確認します。",
    tags: ["文書AI"],
    aliases: ["document-ai-contract-field-proof", "文書AI"],
    caution:
      "明示的な項目ラベルに続く日付・日数を扱います。契約の解釈と採否は担当者の確認工程で行います。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "docAiIntakeIdentity",
    title: "文書AIの受領番号とファイルSHA256による二重処理防止",
    group: "ai",
    purpose:
      "同じ文書の再受領、同一番号の内容変更、同一バイトの再利用を別々に扱います。",
    tags: ["文書AI"],
    aliases: ["document-ai-intake-dedupe", "文書AI"],
    caution:
      "SHA256は受領ファイルからサーバーで計算します。受付番号の一意性と索引更新は永続層で保証します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "docAiFieldReview",
    title: "文書AIの抽出結果を項目別に照合してレビューへ振り分け",
    group: "ai",
    purpose:
      "OCRとテキスト抽出が食い違う項目や、根拠が足りない必須項目をレビューへ回します。",
    tags: ["文書AI"],
    aliases: ["document-ai-field-review-queue", "文書AI"],
    caution:
      "閾値は検証データで調整し、候補は抽出元を分けて入力します。自動承認は設定済み項目に限定します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "llmBlindReview",
    title: "生成AI回答のブラインドA/B評価と対応表の分離",
    group: "ai",
    purpose:
      "同じ設問の回答をモデル名を伏せてA/Bに並べ、評価者ごとに再現可能な割り当てを作ります。",
    tags: ["LLM評価"],
    aliases: [
      "llm-blind-answer-review",
      "LLM評価",
      "LLM as a judge 偏り 位置",
      "位置バイアス",
      "A/B 評価 順序 入れ替え",
      "ブラインド評価 割り当て",
    ],
    caution:
      "対応表はサーバー側だけで保管します。回答本文にモデル名が含まれる場合は別途取り除きます。",
    extra: ["webhookSignature"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "ragRetrievalMetrics",
    title: "RAG検索のRecall@KとMRR@Kのオフライン評価",
    group: "ai",
    purpose:
      "既知の正解資料で、上位K件の取りこぼしと最初の正解順位を測ります。",
    tags: ["LLM評価"],
    aliases: ["rag-retrieval-recall-mrr", "LLM評価"],
    caution:
      "正解資料なしのケースは分母から外して件数を記録します。正解資料なしでの拒否性能は別に評価します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "llmEvalSliceGate",
    title: "LLM評価の言語・用途別の最低件数と合格率ゲート",
    group: "ai",
    purpose:
      "全体平均で見落としやすい言語・用途ごとに、評価件数と合格率の基準を確認します。",
    tags: ["LLM評価"],
    aliases: ["llm-eval-language-slice-gate", "LLM評価"],
    caution:
      "評価ケースと閾値は運用側で固定します。件数不足は合格から分離して追加評価に回します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "promptPairedRegression",
    title: "プロンプト変更の対応あり回帰比較と重要ケースの停止",
    group: "ai",
    purpose:
      "同じケースの旧・新の結果を照合し、合計が改善しても重要なケースが失敗した変更を止めます。",
    tags: ["LLM評価"],
    aliases: ["prompt-paired-regression-gate", "LLM評価"],
    caution:
      "同じ評価データと判定ルールで比較します。重要ケースの指定は候補結果から分離します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "chatCanarySlo",
    title: "AIチャットのカナリア配信で初回トークンp95と失敗率を判定",
    group: "ai",
    purpose:
      "少量トラフィックの初回トークン時間と失敗率から、配信範囲を拡大するか判断します。",
    tags: ["LLM評価"],
    aliases: ["chat-canary-first-token-gate", "LLM評価"],
    caution:
      "p95は成功応答の最近順位法で、失敗率は全リクエストで計算します。閾値と集計期間は運用側で指定します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "chatProviderFailover",
    title: "AI応答の出力前だけフェイルオーバーする判定",
    group: "ai",
    purpose:
      "モデル接続が失敗したとき、既に受理・配信した応答の二重生成を避けて再試行を判断します。",
    tags: ["LLM運用"],
    aliases: ["chat-provider-failover-decision", "LLM運用"],
    caution:
      "受理有無は通信層の確実な結果を渡します。結果不明や出力済みの応答は自動で別モデルへ切り替えません。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "chatQuotaLease",
    title: "AIチャットのトークン予約・実績確定・重複精算",
    group: "ai",
    purpose:
      "同時に走る生成のためトークンを先に予約し、実測値で一度だけ精算します。",
    tags: ["LLM運用"],
    aliases: ["chat-token-quota-reservation", "LLM運用"],
    caution:
      "各テナント・期間のクォータ行を原子的に更新します。通信結果が不明な予約はプロバイダーの実績照合まで解放しません。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "chatContextGroups",
    title: "AI会話のコンテキスト上限と不可分なツール履歴",
    group: "ai",
    purpose:
      "会話の直近履歴を予算内に入れながら、ツール呼び出しと結果の組を途中で切りません。",
    tags: ["LLM運用"],
    aliases: ["chat-context-tool-pair-budget", "LLM運用"],
    caution:
      "モデルごとのトークン計測結果を渡します。systemと最新user・出力予約を優先し、呼び出し側でプロバイダーの追加分も確保します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "genAiTelemetry",
    title: "GenAIトレースの入力・出力トークンと機密本文の除外",
    group: "ai",
    purpose:
      "モデル呼び出しの属性とトークン数を、プロンプトや回答本文を含めずに計測基盤へ渡します。",
    tags: ["LLM運用"],
    aliases: ["genai-telemetry-attributes", "LLM運用"],
    caution:
      "モデル・プロバイダー名はサーバーの設定値を使います。採用するOpenTelemetryのセマンティック規約バージョンを運用側で固定します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "llmBudgetRoute",
    title: "LLMルーティングの必要機能・コンテキスト・費用上限",
    group: "ai",
    purpose:
      "必要な機能を満たす候補だけを比較し、見積上限に収まるモデルを選びます。",
    tags: ["LLM運用"],
    aliases: ["llm-budget-capability-routing", "LLM運用"],
    caution:
      "単価は同一通貨の整数ナノ単位で利用先が渡します。予約出力長で比較し、実際の課金・品質は別途測定します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "ragErasureGraph",
    title: "RAG原本削除時のチャンク・埋め込み・回答キャッシュの追跡",
    group: "ai",
    purpose:
      "資料を削除するとき、その資料から派生した索引と回答キャッシュを同じテナント内で追跡します。",
    tags: ["AIプライバシー"],
    aliases: ["rag-source-erasure-plan", "AIプライバシー"],
    caution:
      "完全な派生台帳が対象です。実際の削除、バックアップ・保存義務、失敗時の再開は利用先で管理します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "chatExportPseudonyms",
    title: "品質評価用チャットログの仮名化と連絡先マスク",
    group: "ai",
    purpose:
      "同じ評価エクスポート内だけで発言者を関連付け、別テナントのログと連絡先を除きます。",
    tags: ["AIプライバシー"],
    aliases: ["chat-quality-export-pseudonyms", "AIプライバシー"],
    caution:
      "エクスポートごとに異なる秘密鍵を使います。仮名化したログにも機密記述が残り得るため保管権限を管理します。",
    extra: ["piiMask", "webhookSignature"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "chatMaskReferences",
    title: "AI会話のリクエスト別マスク参照と偽プレースホルダー拒否",
    group: "ai",
    purpose:
      "個人情報をリクエスト専用のプレースホルダーに置き換え、回答中の未発行参照を拒否します。",
    tags: ["AIプライバシー"],
    aliases: ["chat-mask-reference-boundary", "AIプライバシー"],
    caution:
      "名前空間はサーバーでランダムに生成します。このフローは原文を復元せず、自由記述の機密情報は別ルールで管理します。",
    extra: ["piiMask"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "chatSafeLinkCards",
    title: "AI回答のリンクIDを許可済みのカードへ解決",
    group: "ai",
    purpose:
      "モデルにはリンクIDだけを選ばせ、表示するURLとラベルはサーバー管理のカタログから取り出します。",
    tags: ["AIプライバシー"],
    aliases: ["chat-safe-link-cards", "AIプライバシー"],
    caution:
      "回答本文はテキストとして表示します。リンクカードの接続先は信頼済みのHTTPSに限定します。",
    extra: ["safeUrl"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "llmPromptRevisionLock",
    title: "プロンプト配布版の内容ハッシュと同じ版の上書き防止",
    group: "ai",
    purpose:
      "プロンプトとモデル設定を同じ版として固定し、後から違う内容を同じ版名で公開する操作を拒否します。",
    tags: ["AIプライバシー"],
    aliases: [
      "プロンプト バージョン 管理 A/B",
      "プロンプト 版 管理 配布",
      "プロンプト 変更 履歴 ハッシュ",
      "プロンプト バージョン 管理",
      "プロンプト 版管理",
      "プロンプト 変更履歴",
      "llm-prompt-version-lock",
      "AIプライバシー",
    ],
    caution:
      "版とハッシュの一意性は永続層で保証します。プロンプトやツール設定に秘密鍵を含めないようにします。",
    extra: ["canonicalJson"],
    runtime: "node",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "mcpTokenBinding",
    title: "MCPアクセストークンのresource・issuer・scope照合",
    group: "ai",
    purpose:
      "署名確認済みのトークンを、対象MCPサーバーと必要スコープに照合します。",
    tags: ["MCP・メッセージ連携"],
    aliases: ["mcp-tool-token-audience-scope", "MCP・メッセージ連携"],
    caution:
      "JWT署名と鍵の信頼性の検証を済ませてから呼び出します。発行元・resource・ツール別スコープはサーバー設定です。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "mcpToolContractDiff",
    title: "MCPツール一覧の説明・スキーマ変更と再承認対象",
    group: "ai",
    purpose:
      "ツール一覧の前後差分から、追加・削除と説明やスキーマが変わったツールを検出します。",
    tags: ["MCP・メッセージ連携"],
    aliases: ["mcp-tool-contract-drift", "MCP・メッセージ連携"],
    caution:
      "比較結果をレビューと承認の更新に使います。ツール説明は外部から届くデータとして扱い、命令として解釈しません。",
    extra: ["canonicalJson"],
    runtime: "node",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "whatsappAiReplyWindow",
    title: "WhatsApp AI返信のサービス時間枠とテンプレート送信判定",
    group: "ai",
    purpose:
      "顧客の直近メッセージをもとに、自由文、承認済みテンプレート、送信保留を切り分けます。",
    tags: ["MCP・メッセージ連携"],
    aliases: ["whatsapp-ai-reply-window", "MCP・メッセージ連携"],
    caution:
      "最終受信時刻と同意状態は信頼済みの記録から渡します。テンプレートは利用可能なものを事前に確認します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "slackAiThreadRoute",
    title: "Slack AIアシスタントのメンションと既存スレッドの振り分け",
    group: "ai",
    purpose:
      "認証済みのSlackイベントを、許可したチャンネルでのメンションやボットが担当するスレッドだけへ振り分けます。",
    tags: ["MCP・メッセージ連携"],
    aliases: ["slack-ai-thread-router", "MCP・メッセージ連携"],
    caution:
      "署名検証とevent_idの永続的な重複排除を先に行います。ボット自身や編集イベントからの応答ループを防ぎます。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "discordAiReply",
    title: "Discord AI長文返信の安全な分割とメンション通知抑止",
    group: "ai",
    purpose:
      "生成した長文を文字上限内に分割し、モデルが出したメンションで通知を発生させない投稿データを作ります。",
    tags: ["MCP・メッセージ連携"],
    aliases: ["discord-ai-mention-safe-reply", "MCP・メッセージ連携"],
    caution:
      "本文をそのまま分割するため、コードフェンスをまたぐ整形は利用先で行います。実際の送信と権限チェックは別工程です。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "fastaReferenceStats",
    title: "FASTA 参照配列のストリーム検査とGC集計",
    group: "data",
    purpose:
      "参照ゲノムのFASTAを逐次読み、配列ごとの塩基数とGC比を検査します。",
    tags: ["ゲノム解析"],
    aliases: ["fasta-reference-qc", "ゲノム解析"],
    caution:
      "アラインメント前のDNA FASTAを対象にし、GC比の分母は確定塩基A・C・G・Tとします。",
    extra: ["ndjsonStream"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "fastqReadQc",
    title: "FASTQ 4行リードのPhred+33品質集計",
    group: "data",
    purpose:
      "シーケンサーのFASTQを読み、リードの整合性とQ30以上の塩基割合を集計します。",
    tags: ["ゲノム解析"],
    aliases: ["fastq-sequencing-qc", "ゲノム解析"],
    caution:
      "Illumina型の4行FASTQとPhred+33を対象にします。圧縮解除とペアエンドIDの照合は利用先で行います。",
    extra: ["ndjsonStream"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "vcfTargetSnv",
    title: "VCF のPASS済みSNVを指定領域から抽出",
    group: "data",
    purpose:
      "VCFの1始まりの座標とFILTERを確認し、対象領域の一塩基変異を抽出します。",
    tags: ["ゲノム解析"],
    aliases: ["vcf-target-snv", "ゲノム解析"],
    caution:
      "VCF 4.xのPASS済み単塩基置換が対象です。アレルの臨床的な意味や遺伝子型は判定しません。",
    extra: ["ndjsonStream"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "samCigarSpan",
    title: "SAM CIGAR の参照区間とリード長の計算",
    group: "data",
    purpose: "SAMのPOSとCIGARから、参照座標とクエリ配列の消費長を求めます。",
    tags: ["ゲノム解析"],
    aliases: ["sam-cigar-span", "ゲノム解析"],
    caution:
      "標準のMIDNSHP=X演算子を扱います。POS=0またはCIGAR=*は座標不明として返し、SAMファイル全体の適合性は検証しません。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "bedIntervalCoverage",
    title: "BED 区間の重複を除いたターゲット被覆集計",
    group: "data",
    purpose:
      "BED3の0始まり半開区間を重ね、指定領域に含まれる塩基数を二重計上せずに求めます。",
    tags: ["ゲノム解析"],
    aliases: ["bed-target-coverage", "ゲノム解析"],
    caution:
      "既に同じ参照ゲノムへ整列したBED3が対象です。染色体名の別表記やゲノム版の変換は利用先で行います。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "fitsPrimaryHeader",
    title: "FITS 主画像ヘッダーのBITPIX・NAXIS検査",
    group: "data",
    purpose:
      "天体画像のFITSヘッダーから軸長、格納位置、必要なデータ量を算出します。",
    tags: ["科学画像"],
    aliases: ["fits-image-preflight", "科学画像"],
    caution:
      "標準FITSの非圧縮主HDUのヘッダーに限定します。拡張HDUと実画像の完全性は別工程で確認します。",
    extra: ["protocolBytes"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "nifti1VolumeHeader",
    title: "NIfTI-1 単一ファイルのエンディアンとボリューム寸法検査",
    group: "data",
    purpose:
      "NIfTI-1のヘッダーから画像寸法、データ型、ボクセル開始位置を読み取ります。",
    tags: ["科学画像"],
    aliases: ["nifti-volume-preflight", "科学画像"],
    caution:
      "展開済みの単一ファイルn+1ヘッダーと主要なスカラー型を扱います。空間変換と画像の医学的解釈は対象外です。",
    extra: ["protocolBytes"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "las12Header",
    title: "LAS 1.2 LiDAR 点群の範囲とファイル長の検査",
    group: "data",
    purpose:
      "LASのヘッダーだけで点数、XYZ範囲、点レコードに必要なファイル長を照合します。",
    tags: ["科学画像"],
    aliases: ["las-point-cloud-header", "科学画像"],
    caution:
      "未圧縮LAS 1.2の点形式0〜3を対象にします。実測点とヘッダーの範囲一致は全点の走査で確認してください。",
    extra: ["protocolBytes"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "pcdAsciiBounds",
    title: "PCD ASCII 点群の行数・欠損座標・境界検査",
    group: "data",
    purpose:
      "PCDのASCII点群を読み、NaNの点を分けて有効点のXYZ範囲を集計します。",
    tags: ["科学画像"],
    aliases: ["pcd-ascii-cloud-qc", "科学画像"],
    caution:
      "PCD 0.7のASCII、COUNT=1の各フィールドに限定します。binaryとbinary_compressedは別のデコーダーを使います。",
    extra: ["ndjsonStream"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "cocoYoloBoxes",
    title: "COCO バウンディングボックスのクリップとYOLO出力",
    group: "data",
    purpose:
      "COCOのxywh注釈を画像境界で切り取り、YOLO形式の正規化座標へ変換します。",
    tags: ["科学画像"],
    aliases: ["coco-yolo-bbox-export", "科学画像"],
    caution:
      "検出ボックスに限定します。カテゴリ順を明示し、iscrowd付き注釈と画面外のボックスは出力から除きます。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "iso6346Container",
    title: "ISO 6346 コンテナ番号のOCR後チェック",
    group: "data",
    purpose:
      "コンテナ番号を正規化し、OCRで読み取った番号のチェックディジットを照合します。",
    tags: ["貿易EDI"],
    aliases: ["container-number-ocr-check", "貿易EDI"],
    caution:
      "ISO 6346のU・J・Z区分を対象にします。所有者の登録や現物との同一性は別途確認します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "x12OrderEnvelope",
    title: "X12 850 発注EDIの制御番号とセグメント数検査",
    group: "data",
    purpose:
      "EDIで受け取った850発注のISA・GS・STの制御番号、件数、発注番号を検査します。",
    tags: ["貿易EDI"],
    aliases: ["x12-purchase-order-preflight", "貿易EDI"],
    caution:
      "単一ISAと単一GS内の850を扱います。パートナー固有の必須項目や承認応答は利用先で検証します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "edifactDesadv",
    title: "EDIFACT DESADV 出荷通知のエスケープとUNT検査",
    group: "data",
    purpose:
      "EDIFACTの区切りとリリース文字を解釈し、出荷通知のメッセージ参照と件数を照合します。",
    tags: ["貿易EDI"],
    aliases: ["edifact-desadv-preflight", "貿易EDI"],
    caution:
      "任意のUNAと単一のUNH〜UNTを対象にします。外側のUNBと取引先ごとのメッセージ実装ガイドは別工程で扱います。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "epcisShippingEvents",
    title: "EPCIS 2.0 出荷観測のeventID重複排除",
    group: "data",
    purpose:
      "EPCISの出荷ObjectEventを選び、同じeventIDの再送と内容の衝突を区別します。",
    tags: ["貿易EDI"],
    aliases: ["epcis-shipping-dedupe", "貿易EDI"],
    caution:
      "eventID付きのOBSERVE出荷イベントを対象にします。JSON-LD展開、CBVの全語彙、永続的な重複排除は利用先で扱います。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "unlocodePortRouting",
    title: "UN/LOCODE 港湾マスターの運用可否チェック",
    group: "data",
    purpose:
      "UN/LOCODEの港機能とステータスを使い、船積み先コードを事前検査します。",
    tags: ["貿易EDI"],
    aliases: ["unlocode-port-routing", "貿易EDI"],
    caution:
      "固定版のマスターから選んだ6列を使います。利用を認めるステータスは運用側で明示し、マスターの更新日を管理してください。",
    extra: ["csv"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "modbusRtuHolding",
    title: "Modbus RTU 0x03 読み取り応答のCRCとレジスタ復号",
    group: "infra",
    purpose:
      "取得済みのModbus RTU応答のCRC・機器アドレス・件数を照合してレジスタを読みます。",
    tags: ["産業機器"],
    aliases: ["modbus-holding-register-read", "産業機器"],
    caution:
      "FC03とその例外応答に限定します。受信タイミング、電気的な接続、レジスタの物理単位は機器側の仕様を確認します。",
    extra: ["protocolBytes"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "mqttTopicFilter",
    title: "MQTT 3.1.1 センサートピックのワイルドカード照合",
    group: "infra",
    purpose:
      "MQTTトピックを購読フィルターと照合し、階層ワイルドカードとシステムトピックを扱います。",
    tags: ["産業機器"],
    aliases: ["mqtt-sensor-subscriptions", "産業機器"],
    caution:
      "MQTT 3.1.1の通常購読を対象にします。ブローカーのACLとMQTT 5共有購読は利用先で処理します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "canIntelSignal",
    title: "CAN DBC Intel順の信号抽出と符号復元",
    group: "infra",
    purpose:
      "CANフレームからビット位置と長さで信号を切り出し、符号と係数を適用します。",
    tags: ["産業機器"],
    aliases: ["can-dbc-signal-read", "産業機器"],
    caution:
      "DBC Intelリトルエンディアンの整数信号が対象です。Motorola順、マルチプレクス、CAN ID照合は利用先で扱います。",
    extra: ["protocolBytes"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "intelHexSegments",
    title: "Intel HEX のチェックサム・アドレス・重複区間の検査",
    group: "infra",
    purpose:
      "ファームウェアのIntel HEXを検査し、実機へ書き込む前のアドレス区間を抽出します。",
    tags: ["産業機器"],
    aliases: ["intel-hex-flash-plan", "産業機器"],
    caution:
      "00、01、04レコードに限定し、実際の書き込みや機種固有の許可領域判定は利用先で行います。",
    extra: ["protocolBytes"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "bacnetPrioritySimulation",
    title: "BACnet 16段優先順位の解除シミュレーション",
    group: "infra",
    purpose:
      "BACnetの優先順位配列から有効値を求め、上位の解除で下位の値へ戻る動作を再現します。",
    tags: ["産業機器"],
    aliases: ["bacnet-priority-relinquish", "産業機器"],
    caution:
      "数値コマンドのローカルシミュレーションです。機器へ送信せず、予約優先度6には外部の操作を適用しません。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "hl7v2OriginalAck",
    title: "HL7 v2.5.1 元メッセージ制御ID付きACK生成",
    group: "integration",
    purpose:
      "受信済みのHL7 v2メッセージからMSHを読み、送受信先を反転したアプリケーションACKを組み立てます。",
    tags: ["医療データ交換"],
    aliases: ["hl7-v2-ack-routing", "医療データ交換"],
    caution:
      "HL7 v2.5.1のoriginal acknowledgment modeを対象にします。受け付け結果の判断とMLLPフレーミングは呼び出し側で行います。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "fhirTransactionLinks",
    title: "FHIR R4 transaction Bundle のfullUrlと参照先検査",
    group: "integration",
    purpose:
      "FHIRの新規作成トランザクションでローカルUUID参照を照合し、参照が欠けたBundleを送信前に検出します。",
    tags: ["医療データ交換"],
    aliases: ["fhir-transaction-reference-check", "医療データ交換"],
    caution:
      "R4のPOSTによる新規作成だけを扱います。FHIRプロファイルや臨床内容の検証、サーバーへの送信は利用先で行います。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "fhirBulkManifest",
    title: "FHIR Bulk Data $export の成果物と認証先検査",
    group: "integration",
    purpose:
      "FHIR Bulk Dataの完了応答からNDJSON成果物とエラー出力を分け、取得先とトークン送付先を照合します。",
    tags: ["医療データ交換"],
    aliases: ["fhir-bulk-download-manifest", "医療データ交換"],
    caution:
      "完了応答のoutputとerrorに限定します。HTTP側ではURLのリダイレクトを禁止し、エラー成果物があれば取り込み前に確認します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "dicomUid",
    title: "DICOM UI値のパディング検査とUUID由来UID生成",
    group: "integration",
    purpose:
      "DICOM UIの数値成分と終端パディングを検査し、UUIDを2.25形式へ変換します。",
    tags: ["医療データ交換"],
    aliases: ["dicom-uid-import", "医療データ交換"],
    caution:
      "UID文字列の構造だけを扱います。UIDの登録、DICOMファイルの解析、匿名化処理は別工程です。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "cdaDocumentIndex",
    title: "HL7 CDA 文書の名前空間付きヘッダー抽出",
    group: "integration",
    purpose: "CDA文書の識別子、文書コード、文書日時を索引用に取り出します。",
    tags: ["医療データ交換"],
    aliases: ["cda-document-index", "医療データ交換"],
    caution:
      "CDA R2の直下ヘッダーを対象にします。患者情報と本文は出力せず、文書識別子のアクセス制御は保管側で行います。",
    extra: ["xmlLite"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "epubRootfiles",
    title: "EPUB container.xml のパッケージ探索と安全なパス照合",
    group: "data",
    purpose:
      "EPUBのcontainer.xmlからOPFを見つけ、ZIP内にあることとパスの安全性を確認します。",
    tags: ["電子図書館"],
    aliases: ["epub-package-discovery", "電子図書館"],
    caution:
      "ZIPを展開する前にエントリー一覧を検証します。ZIPの重複名、展開サイズ、OPF自体の妥当性は利用先で別に確認します。",
    extra: ["xmlLite"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "iiifImageCrop",
    title: "IIIF Image API 3 のページ切り抜きURL作成",
    group: "data",
    purpose:
      "デジタルアーカイブの画像で、元画像の範囲に収まるIIIF切り抜きURLを作ります。",
    tags: ["電子図書館"],
    aliases: ["iiif-scan-crop", "電子図書館"],
    caution:
      "ピクセル単位の領域と幅指定に対応するImage API 3サービスが対象です。info.jsonからサーバーの対応機能を確認してから使います。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "oaiPmhHarvest",
    title: "OAI-PMH ListRecords の削除とresumptionToken保持",
    group: "data",
    purpose:
      "リポジトリのOAI-PMH応答から更新と削除を分け、継続トークンをそのまま次の取得に使います。",
    tags: ["電子図書館"],
    aliases: ["oai-pmh-harvest-page", "電子図書館"],
    caution:
      "ListRecordsの1応答を対象にします。全ページの成功を確認してからハーベストのチェックポイントを進めます。",
    extra: ["xmlLite"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "orcidIdentifier",
    title: "ORCID 著者識別子のチェックサムと正規化",
    group: "data",
    purpose:
      "研究者のORCID iDを検査して、論文メタデータへ保存する同一形式のURLに変換します。",
    tags: ["電子図書館"],
    aliases: ["orcid-author-import", "電子図書館"],
    caution:
      "識別子の構文とチェックサムを検査します。本人の認証やレコードの存在確認はORCID側の連携で行います。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "isbnCatalogKey",
    title: "ISBN-10とISBN-13の照合による書誌キー統一",
    group: "data",
    purpose:
      "書籍カタログでISBNの検査桁を確認し、10桁と13桁で重複する書誌を同じキーにします。",
    tags: ["電子図書館"],
    aliases: ["isbn-book-catalog-dedupe", "電子図書館"],
    caution:
      "ISBNの構文と検査桁の確認に限定します。媒体・版をまたいで別ISBNを統合したり、登録の存在を判定したりしません。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "smpteDropframe",
    title: "SMPTE ドロップフレームのフレーム番号変換",
    group: "data",
    purpose:
      "放送素材の29.97／59.94 fpsタイムコードを、欠番を考慮して連続フレーム番号に変換します。",
    tags: ["放送メディア"],
    aliases: ["smpte-dropframe-cue", "放送メディア"],
    caution:
      "セミコロンで表すドロップフレームと24時間内のラベルを扱います。複数日の通算やノンドロップフレームは対象外です。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "wavPcmLayout",
    title: "RIFF WAVE PCM のチャンク境界とサンプル数検査",
    group: "data",
    purpose:
      "WAVE音源のチャンクをたどり、PCM形式、1フレームの幅、サンプル数を照合します。",
    tags: ["放送メディア"],
    aliases: ["wav-pcm-ingest-check", "放送メディア"],
    caution:
      "RIFFの非圧縮PCM形式1を扱います。RF64、RIFX、浮動小数点、WAVE_FORMAT_EXTENSIBLEは別処理にします。",
    extra: ["protocolBytes"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "hlsLiveWindow",
    title: "HLS ライブ配信のMedia Sequence差分と欠落検出",
    group: "data",
    purpose:
      "ライブプレイリストの更新で、再取得済みの区間、新規区間、取り逃したシーケンス数を区別します。",
    tags: ["放送メディア"],
    aliases: ["hls-live-window-resume", "放送メディア"],
    caution:
      "単一の通常HLSメディアプレイリストを対象にします。同一オリジンを使い、バイト範囲と低遅延差分プレイリストは扱いません。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "dashSegmentTimeline",
    title: "MPEG-DASH SegmentTimeline の負のrepeatと時刻展開",
    group: "data",
    purpose:
      "MPDのSegmentTimelineから、取り出すセグメントの時刻と長さを展開します。",
    tags: ["放送メディア"],
    aliases: ["dash-segment-timeline-expansion", "放送メディア"],
    caution:
      "整数tickで扱います。負のrepeatは次の明示時刻かPeriod終端で制限し、展開上限を設けます。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "mp4BoxIndex",
    title: "ISO BMFF のトップレベルboxとfast-start配置検査",
    group: "data",
    purpose: "MP4のトップレベルboxを読み、moovとmdatの位置を確認します。",
    tags: ["放送メディア"],
    aliases: ["mp4-top-level-preflight", "放送メディア"],
    caution:
      "完全な小容量ファイルの検査用です。サイズ拡張と終端までのboxを扱い、コーデックやコンテナ全体の妥当性は検証しません。",
    extra: ["protocolBytes"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "cidrOverlap",
    title: "IPv4・IPv6 CIDR のアドレス区間と重複検査",
    group: "infra",
    purpose:
      "アクセス許可リストのIPv4とIPv6のCIDRを正規化して、重なる範囲を確認します。",
    tags: ["ネットワーク"],
    aliases: [
      "IP 許可 リスト CIDR",
      "IP アドレス 許可 リスト",
      "CIDR 判定",
      "cidr-firewall-overlap",
      "ネットワーク",
    ],
    caution:
      "IPv4とIPv6を別ファミリーとして扱います。IPv4マップドIPv6をIPv4へ変換する環境では先に変換してください。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "dnsSerialArithmetic",
    title: "DNS SOA シリアルの周回と順序未定義の比較",
    group: "infra",
    purpose: "ゾーン転送のSOAシリアルを、32ビットの周回を考慮して比較します。",
    tags: ["ネットワーク"],
    aliases: ["dns-zone-serial-rollover", "ネットワーク"],
    caution:
      "RFC 1982の32ビット比較に限定します。差が2³¹の場合は順序未定義として人手確認に回します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "sshEd25519Fingerprint",
    title: "OpenSSH Ed25519 公開鍵のwire形式と指紋照合",
    group: "infra",
    purpose:
      "インベントリに取り込むOpenSSH公開鍵を検査し、SHA256指紋に正規化します。",
    tags: ["ネットワーク"],
    aliases: ["openssh-ed25519-inventory", "ネットワーク"],
    caution:
      "ssh-ed25519の単一公開鍵行を対象にします。コメントは識別に使わず、許可鍵の配布や鍵所有の確認は別に行います。",
    extra: ["protocolBytes"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "jwkPublicThumbprint",
    title: "JWK 公開鍵のRFC 7638 thumbprintで鍵ローテーション照合",
    group: "infra",
    purpose:
      "JWKの公開メンバーだけからSHA-256のthumbprintを求め、kidが変わっても同じ鍵を識別します。",
    tags: ["ネットワーク"],
    aliases: ["jwk-thumbprint-key-rotation", "ネットワーク"],
    caution:
      "RSAと標準NIST ECの公開表現を扱います。鍵の信頼性、強度、曲線上の点かどうかは暗号ライブラリで検証します。",
    extra: ["protocolBytes"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "sriAssetIntegrity",
    title: "SRI の最強ハッシュ選択による配信アセット照合",
    group: "infra",
    purpose:
      "配信前の静的アセットをSRIメタデータと比較し、指定された最強のハッシュだけで判定します。",
    tags: ["ネットワーク"],
    aliases: ["sri-release-asset-check", "ネットワーク"],
    caution:
      "ローカルのバイト列検査です。CORSやブラウザの読込条件は別途確認します。オプション付きのメタデータは扱いません。",
    extra: ["protocolBytes"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "capAlertRevision",
    title: "CAP 1.2 災害通知の更新・取消参照の抽出",
    group: "data",
    purpose:
      "CAP XMLの識別子と参照を取り出し、更新・取消を元の通知と結び付けます。",
    tags: ["地理・気象"],
    aliases: ["cap-alert-revision-links", "地理・気象"],
    caution:
      "署名と送信元を検証済みのCAP Alert・Update・Cancelが対象です。TestとActualを混在させず、配信と永続状態の更新は利用先で制御します。",
    extra: ["xmlLite"],
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "xyzTileCover",
    title: "XYZ 地図タイルの日付変更線をまたぐ範囲計算",
    group: "data",
    purpose:
      "日付変更線をまたぐ地図範囲を分割し、必要なXYZタイルを重複なく求めます。",
    tags: ["地理・気象"],
    aliases: ["xyz-antimeridian-tile-cover", "地理・気象"],
    caution:
      "Web MercatorのXYZを対象にします。座標はタイル境界を含む扱いです。ダウンロードの許可とプロバイダー制限は利用先で確認します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "nmeaGgaFix",
    title: "NMEA GGA のチェックサムと緯度経度の復元",
    group: "data",
    purpose:
      "GPS受信機のGGA文を検査し、測位できた行から緯度経度と高度を取り出します。",
    tags: ["地理・気象"],
    aliases: ["nmea-gga-fix-import", "地理・気象"],
    caution:
      "GGAの単一文を扱います。測位品質0は座標なしとして保持し、時刻には受信日の情報を付与しません。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "metarWind",
    title: "METAR 地上風の風向・突風・単位の抽出",
    group: "data",
    purpose:
      "METARとSPECIから地上風のグループを読み、固定風向、可変風向、無風を区別します。",
    tags: ["地理・気象"],
    aliases: ["metar-wind-ingest", "地理・気象"],
    caution:
      "地上風の抽出に限定します。月・年の補完や運航上の判断は行いません。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "worldFileFootprint",
    title: "World File の回転付きアフィン変換と画像フットプリント",
    group: "data",
    purpose:
      "World Fileの6係数を読み、ピクセル中心と画像外周の違いを考慮して四隅を求めます。",
    tags: ["地理・気象"],
    aliases: ["raster-world-file-footprint", "地理・気象"],
    caution:
      "CRSを推定しません。画像とWorld Fileの組み合わせ、および座標系は別途確認します。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "gitLfsObject",
    title: "Git LFS v1 ポインターと取得済みオブジェクトのSHA256照合",
    group: "infra",
    purpose:
      "Git LFSポインターと実ファイルを照合し、欠損や別オブジェクトを検出します。",
    tags: ["ソフトウェア供給網"],
    aliases: ["git-lfs-object-audit", "ソフトウェア供給網"],
    caution:
      "標準3行の拡張なしポインターを対象にします。オブジェクトの取得やGitの設定変更は行いません。",
    runtime: "node",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "sarifBaselineGate",
    title: "SARIF 2.1.0 の既知指摘除外と新規警告ゲート",
    group: "infra",
    purpose:
      "SARIFのルールID・相対パス・指紋で基準との差分を求め、新規警告をCIへ渡します。",
    tags: ["ソフトウェア供給網"],
    aliases: ["sarif-ci-baseline-gate", "ソフトウェア供給網"],
    caution:
      "単一ランの明示ruleIdとprimaryLocationLineHashを使います。スキャンツールと指紋の方式は基準と同じものを使ってください。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "slsaSubjectMatch",
    title: "SLSA Provenance v1 の成果物・ビルダー・SHA256照合",
    group: "infra",
    purpose:
      "署名検証後のprovenanceに記録されたビルダーと成果物SHA256を、配布ファイルに照合します。",
    tags: ["ソフトウェア供給網"],
    aliases: ["slsa-artifact-subject-check", "ソフトウェア供給網"],
    caution:
      "検証済みのin-toto Statementだけを入力します。署名・証明書・透明性ログの検証やSLSAレベルの認定は別工程です。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "cycloneDxPurlDiff",
    title: "CycloneDX SBOM のpurl追加・削除・ハッシュ変化の検査",
    group: "infra",
    purpose:
      "リリース間のSBOMから、追加・削除されたパッケージと同じ版のハッシュ変化を抽出します。",
    tags: ["ソフトウェア供給網"],
    aliases: ["cyclonedx-release-bom-diff", "ソフトウェア供給網"],
    caution:
      "版付きpurlを持つコンポーネントとSHA-256を対象にします。脆弱性やライセンスの判定は別工程です。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "unifiedDiffHunks",
    title: "Unified diff のhunk範囲と変更行数の検査",
    group: "infra",
    purpose:
      "単一ファイルのunified diffを読み、hunkヘッダーと実際の変更行数の整合性を確認します。",
    tags: ["ソフトウェア供給網"],
    aliases: ["unified-patch-hunk-audit", "ソフトウェア供給網"],
    caution:
      "GNU形式のテキストdiffを対象にします。差分適用やGitのrename・binary patchの解析は行いません。",
    verification: "各案件のCLIテストで架空データの正常系と異常系を確認。",
  },
  {
    name: "hubspotWebhookV3",
    title: "HubSpot Webhook v3 の署名検証",
    group: "integration",
    purpose:
      "HubSpotから届くCRM通知を、生のURI・本文・ミリ秒タイムスタンプで検証します。",
    tags: ["HubSpot", "CRM", "Webhook"],
    aliases: ["hubspot-crm-hook", "HubSpot", "CRM", "Webhook"],
    caution:
      "公開URIは信頼済みの設定と生のリクエストターゲットから復元します。受信サイズ制限とイベントの重複排除は利用先で行います。",
    extra: ["webhookSignature"],
  },
  {
    name: "zoomWebhook",
    title: "Zoom Webhook の署名検証とURLチャレンジ応答",
    group: "integration",
    purpose:
      "Zoomの署名付きWebhookを受け付け、URL検証イベントにチャレンジ応答を生成します。",
    tags: ["Zoom", "Webhook", "HMAC"],
    aliases: ["zoom-webhook-challenge", "Zoom", "Webhook", "HMAC"],
    caution:
      "署名付きのZoomアプリWebhookを対象にします。アプリのSecret Tokenを使い、検証後の通常イベントは重複排除して処理します。",
    extra: ["webhookSignature"],
  },
  {
    name: "gitlabPushHook",
    title: "GitLab Push Webhook のデプロイ受付判定",
    group: "integration",
    purpose:
      "GitLabのPush通知から、指定プロジェクトとブランチに対応するデプロイ候補SHAを取り出します。",
    tags: ["GitLab", "CI/CD", "Webhook"],
    aliases: ["gitlab-push-deploy", "GitLab", "CI/CD", "Webhook"],
    caution:
      "X-Gitlab-Token 方式のHTTPS配送に限定します。トークンは専用の秘密設定から渡し、候補SHAをデプロイする前に承認・重複排除を行います。",
    runtime: "node",
  },
  {
    name: "wooOrderWebhook",
    title: "WooCommerce 注文Webhook の署名検証とID抽出",
    group: "integration",
    purpose:
      "WooCommerceの注文Webhookを検証し、再取得する注文IDを取り出します。",
    tags: ["WooCommerce", "Webhook", "受注"],
    aliases: ["woocommerce-order-hook", "WooCommerce", "Webhook", "受注"],
    caution:
      "店舗ごとに異なるWebhookシークレットを用意します。トピックヘッダーは署名対象外のため、最新の注文状態は認証済みのAPIで再取得します。",
    extra: ["webhookSignature"],
  },
  {
    name: "telegramTextWebhook",
    title: "Telegram Bot Webhook のシークレット検証とテキスト受付",
    group: "integration",
    purpose:
      "Telegram BotのWebhookから、認証済みテキストと重複排除用のupdate_idを取り出します。",
    tags: ["Telegram", "Bot", "Webhook"],
    aliases: ["telegram-text-intake", "Telegram", "Bot", "Webhook"],
    caution:
      "setWebhook の secret_token を設定します。チャットや送信者の利用権限、update_id の永続的な重複排除は処理側で行います。",
    runtime: "node",
  },
  {
    name: "paddleWebhook",
    title: "Paddle Billing のWebhook署名と再送受付",
    group: "integration",
    purpose:
      "Paddle Billingの署名ヘッダーを検証し、課金イベントIDを取り出します。",
    tags: ["Paddle", "決済", "Webhook"],
    aliases: ["paddle-billing-hook", "Paddle", "決済", "Webhook"],
    caution:
      "受信時刻とPaddle署名時刻を比較します。Paddle推奨の短い許容時間を既定とし、業務処理の重複排除はevent_idで行います。",
    extra: ["webhookSignature"],
  },
  {
    name: "svixWebhook",
    title: "Svix Webhook のv1署名とバイナリキー検証",
    group: "integration",
    purpose:
      "Resendなどが配送するSvix形式のWebhookを、生本文、ID、時刻、Base64の秘密鍵で検証します。",
    tags: ["Svix", "Resend", "Webhook"],
    aliases: ["resend-svix-delivery", "Svix", "Resend", "Webhook"],
    caution:
      "受信した3種類のSvixヘッダーを渡し、IDで配送を重複排除します。メール本文や秘密鍵をログに含めないようにします。",
    extra: ["webhookSignature"],
  },
  {
    name: "squareWebhook",
    title: "Square Webhook の通知URL付き署名検証",
    group: "integration",
    purpose:
      "Squareの決済Webhookを、登録済みの通知URLとパース前の本文で検証します。",
    tags: ["Square", "決済", "Webhook"],
    aliases: ["square-payment-hook", "Square", "決済", "Webhook"],
    caution:
      "通知URLはSquareに登録した値をサーバーの設定から渡します。イベントIDの重複排除と対象加盟店の照合は処理側で行います。",
    extra: ["webhookSignature"],
  },
  {
    name: "dropboxWebhook",
    title: "Dropbox ファイル変更Webhookの署名とアカウント抽出",
    group: "integration",
    purpose:
      "Dropboxの署名付き通知から、変更の差分取得が必要なアカウントを重複なく取り出します。",
    tags: ["Dropbox", "Webhook", "ファイル同期"],
    aliases: ["dropbox-change-trigger", "Dropbox", "Webhook", "ファイル同期"],
    caution:
      "GETの検証時はchallengeをtext/plainとnosniffで返します。署名を検証したPOSTは、保存済みのカーソルで差分取得を行う処理へ渡します。",
    extra: ["webhookSignature"],
  },
  {
    name: "mailchimpAudienceWebhook",
    title: "Mailchimp 購読Webhookのフォーム取り込み",
    group: "integration",
    purpose:
      "Mailchimpのフォーム形式の購読通知から、登録済みリストの変更を抽出します。",
    tags: ["Mailchimp", "Webhook", "購読"],
    aliases: ["mailchimp-audience-intake", "Mailchimp", "Webhook", "購読"],
    caution:
      "呼び出し前にHTTPSで非公開のコールバックを認証します。イベントは同期のきっかけに使い、Mailchimp APIで最新の購読状態を確認します。",
  },
  {
    name: "ndjsonStream",
    title: "NDJSON のUTF-8ストリーム読み取りと行サイズ制限",
    group: "data",
    purpose:
      "分割されたUTF-8のJSON Linesを、行のバイト上限を守って逐次読み込みます。",
    tags: ["NDJSON", "JSONL", "ストリーミング"],
    aliases: ["ndjson-stream-import", "NDJSON", "JSONL", "ストリーミング"],
    caution:
      "空行とBOMは拒否します。入力全体の容量、レコード数、トランザクションの境界は利用先で制限します。",
  },
  {
    name: "shopifyBulkCatalog",
    title: "Shopify Bulk Operation の商品とバリエーション復元",
    group: "integration",
    purpose:
      "ShopifyのBulk Operation出力を読み、商品ごとにバリエーションをまとめて取り込みます。",
    tags: ["Shopify", "GraphQL", "JSONL"],
    aliases: ["shopify-catalog-bulk-import", "Shopify", "GraphQL", "JSONL"],
    caution:
      "完了済み操作のJSONLを対象にします。products直下にvariantsを持つクエリをgroupObjects=trueで実行してください。途中失敗時は取り込み先でステージングからやり直します。",
    extra: ["ndjsonStream"],
  },
  {
    name: "graphDriveDelta",
    title: "Microsoft Graph driveItem の差分同期とチェックポイント",
    group: "integration",
    purpose:
      "OneDriveとSharePointのdeltaを最後まで読み、更新・削除と次回のチェックポイントをまとめます。",
    tags: ["Microsoft Graph", "OneDrive", "SharePoint", "delta"],
    aliases: [
      "onedrive-drive-delta",
      "Microsoft Graph",
      "OneDrive",
      "SharePoint",
      "delta",
    ],
    caution:
      "graph.microsoft.com のHTTPS URLに限定します。fetch側はリダイレクトを禁止します。全ページ成功後、変更とチェックポイントを一緒に保存し、410の場合はプロバイダーの手順で再同期します。",
  },
  {
    name: "searchConsoleRows",
    title: "Search Console Search Analytics の行オフセット取得",
    group: "integration",
    purpose:
      "Search ConsoleのSearch Analyticsを行オフセットで取得し、APIから得られる行をまとめます。",
    tags: ["Search Console", "Google", "SEO", "ページング"],
    aliases: [
      "search-console-page-export",
      "Search Console",
      "Google",
      "SEO",
      "ページング",
    ],
    caution:
      "Search Analyticsは上位データのみを返すことがあるため、結果を検索全体の完全な集計とみなしません。期間・プロパティ・ディメンション・認証は呼び出し側が固定します。",
  },
  {
    name: "appStoreSalesUnits",
    title: "App Store Connect 売上レポートのTSV取り込みと純ユニット集計",
    group: "integration",
    purpose:
      "App Store ConnectのSales and Trendsレポートから、SKUと国ごとの正負のUnitsを集計します。",
    tags: ["App Store Connect", "TSV", "売上"],
    aliases: ["app-store-sales-units", "App Store Connect", "TSV", "売上"],
    caution:
      "解凍・UTF-8デコード済みのSummary Sales Reportが対象です。対象商品種別の選択は利用先で行います。Unitsは金額や純ダウンロード数とは別の指標です。",
    extra: ["csv"],
  },
  {
    name: "ga4PurchaseEvent",
    title: "GA4 Measurement Protocol の同意付き購入イベント",
    group: "integration",
    purpose:
      "購入明細の整数金額からGA4 purchaseを作り、計測同意がある場合にだけ送信候補を返します。",
    tags: ["GA4", "Measurement Protocol", "ecommerce"],
    aliases: [
      "ga4-consent-purchase",
      "GA4",
      "Measurement Protocol",
      "ecommerce",
    ],
    caution:
      "Webのclient_idを対象にします。通貨ごとの小数桁は設定で渡し、IDは個人情報を含まない値を使います。送信前の重複排除と検証エンドポイントでの確認は利用先で行います。",
  },
  {
    name: "s3ObjectEvent",
    title: "S3 オブジェクト通知のキー復号とsequencer比較",
    group: "integration",
    purpose:
      "S3オブジェクト通知のURLエンコードされたキーを復元し、同一キー内の通知順序を比較します。",
    tags: ["Amazon S3", "Lambda", "ファイル処理"],
    aliases: ["s3-document-event-order", "Amazon S3", "Lambda", "ファイル処理"],
    caution:
      "ObjectCreatedとObjectRemovedのイベントを対象にします。sequencerは同じバケット・同じキーでのみ比較します。最終採用値は永続ストアで原子的に更新します。",
  },
  {
    name: "pubsubPush",
    title: "Google Cloud Pub/Sub Push のラップ済みメッセージ取り込み",
    group: "integration",
    purpose:
      "認証済みPub/Sub Pushのラップを検証し、メッセージIDと生バイトを取り出します。",
    tags: ["Google Cloud", "Pub/Sub", "PubSub", "Push"],
    aliases: [
      "pubsub-push-ingest",
      "Google Cloud",
      "Pub/Sub",
      "PubSub",
      "Push",
    ],
    caution:
      "PushエンドポイントでGoogle署名済みOIDCトークンとaudience・サービスアカウントを先に検証します。データを永続化してから成功応答を返します。",
  },
  {
    name: "cloudEventRoute",
    title: "CloudEvents 1.0 構造化JSONの受信ルーティング",
    group: "integration",
    purpose:
      "CloudEventsの構造化JSONから、許可された送信元と種類のイベントをルーティングします。",
    tags: ["CloudEvents", "イベント駆動", "CNCF"],
    aliases: [
      "cloudevents-inbox-routing",
      "CloudEvents",
      "イベント駆動",
      "CNCF",
    ],
    caution:
      "CloudEvents 1.0の構造化JSONを対象にします。sourceは送信元の自己申告なので、搬送路の認証を先に行い、sourceとidを組にして重複排除します。",
  },
  {
    name: "prometheusText",
    title: "Prometheus テキスト形式のカウンターとゲージ出力",
    group: "integration",
    purpose:
      "監視用の数値をPrometheusテキスト形式へ変換し、ラベルの改行や引用符をエスケープします。",
    tags: ["Prometheus", "メトリクス", "exporter"],
    aliases: [
      "prometheus-queue-exporter",
      "Prometheus",
      "メトリクス",
      "exporter",
    ],
    caution:
      "text/plain; version=0.0.4のcounterとgaugeに限定します。ヒストグラム、時系列の永続化、ラベル数の運用上限は利用先で扱います。",
  },
  {
    name: "grafanaAlertBatch",
    title: "Grafana Alerting Webhook の発報・解消と欠落判定",
    group: "integration",
    purpose:
      "Grafanaのアラート通知から、発報・解消の処理キーと通知に含まれなかった件数を取り出します。",
    tags: ["Grafana", "監視", "Webhook"],
    aliases: ["grafana-alert-triage", "Grafana", "監視", "Webhook"],
    caution:
      "認証済みの既定Webhookペイロードが対象です。欠落件数が正の場合は全状態を置換せず、監視側から再取得します。永続的な重複排除は利用先で行います。",
  },
  {
    name: "jsonMergePatch",
    title: "JSON Merge Patch のnull削除と配列置換",
    group: "data",
    purpose:
      "RFC 7396に従い、設定の部分更新でオブジェクトをマージし、nullによる削除と配列の置換を扱います。",
    tags: ["RFC 7396", "JSON", "PATCH"],
    aliases: ["settings-json-merge-patch", "RFC 7396", "JSON", "PATCH"],
    caution:
      "JSONパース後の値を対象にします。変更後のスキーマ・権限・同時更新を検証してから保存してください。入出力は不変データとして扱います。",
  },
  {
    name: "jsonPointer",
    title: "JSON Pointer のフィールド参照とエスケープ",
    group: "data",
    purpose:
      "RFC 6901のJSON Pointerで、連携データから設定済みのフィールドを安全に取り出します。",
    tags: ["RFC 6901", "JSON Pointer", "データ変換"],
    aliases: [
      "json-pointer-field-map",
      "RFC 6901",
      "JSON Pointer",
      "データ変換",
    ],
    caution:
      "JSON文字列形式のPointerを対象にします。URIフラグメント形式は利用先で変換します。存在しない値とnullを区別します。",
  },
  {
    name: "junitSummary",
    title: "JUnit XML の入れ子スイート集計とCI判定",
    group: "infra",
    purpose:
      "複数のJUnit XMLを読み、実際のtestcaseから成功・失敗・エラー・スキップを集計します。",
    tags: ["JUnit XML", "pytest", "CI"],
    aliases: ["junit-ci-report", "JUnit XML", "pytest", "CI"],
    caution:
      "pytestなどのtestsuiteとtestsuites形式を対象にします。再実行の結果をまとめる場合は、利用先で集計対象のファイルを選びます。",
    extra: ["xmlLite"],
  },
  {
    name: "acceptLanguage",
    title: "Accept-Language の重み付き言語選択",
    group: "infra",
    purpose:
      "対応する言語からAccept-Languageに合う候補を選び、q=0の除外を適用します。",
    tags: ["HTTP", "Accept-Language", "多言語"],
    aliases: ["accept-language-routing", "HTTP", "Accept-Language", "多言語"],
    caution:
      "RFC 4647のBasic Filteringに限定します。未対応ならnullを返すため、既定言語で返すか406にするかを利用先で決めます。キャッシュにはVary: Accept-Languageを設定します。",
  },
  {
    name: "calendlyInviteeChange",
    title: "Calendly 招待者の予約変更と再予約リンク判定",
    group: "integration",
    purpose:
      "Calendlyの署名検証済みWebhookから、予約・取消・再予約に必要な招待者IDと関連URIを取り出します。",
    tags: ["Calendly", "予約", "Webhook"],
    aliases: ["calendly-reschedule-link", "Calendly", "予約", "Webhook"],
    caution:
      "イベントを招待者URI単位で保存します。再予約の取消と作成は到着順に依存せず処理し、既にキャンセルされた招待者を古い作成通知で復活させないようにします。",
  },
  {
    name: "quickbooksBatch",
    title: "QuickBooks Online Batch のbId別部分成功判定",
    group: "integration",
    purpose:
      "QuickBooks Onlineのバッチ応答を、送信時のbIdで照合して成功・Fault・結果不明に分けます。",
    tags: ["QuickBooks Online", "会計", "batch"],
    aliases: [
      "quickbooks-batch-outcomes",
      "QuickBooks Online",
      "会計",
      "batch",
    ],
    caution:
      "1バッチ分を対象にします。成功済みの項目は再送せず、応答欠落・通信失敗は状態を照会してから再試行します。",
  },
  {
    name: "httpEtagCache",
    title: "HTTP If-None-Match の弱いETag比較と304判定",
    group: "infra",
    purpose:
      "GET・HEADの再検証で、ETagのリストを弱い比較で照合して304を判断します。",
    tags: ["HTTP", "ETag", "キャッシュ", "304"],
    aliases: ["http-etag-revalidation", "HTTP", "ETag", "キャッシュ", "304"],
    caution:
      "認可と表現の選択を済ませてから呼び出します。GETとHEAD専用です。304は本文を付けず、200にも付けるETagやCache-Controlなどの必要なヘッダーを返します。",
  },
  {
    name: "sheetsRawAppend",
    title: "Google Sheets values.append のRAW書き込みとA1範囲",
    group: "integration",
    purpose:
      "フォームの値を数式にせずGoogle Sheetsに追記するリクエストを作ります。",
    tags: ["Google Sheets", "フォーム", "A1", "CSVインジェクション"],
    aliases: [
      "sheets-raw-form-append",
      "Google Sheets",
      "フォーム",
      "A1",
      "CSVインジェクション",
    ],
    caution:
      "スプレッドシートIDとシート名はサーバー設定で指定します。OAuthと、通信エラー時に追記が済んだかの確認は利用先で行います。",
  },
  {
    name: "stripePayoutBalance",
    title: "Stripe 自動入金と残高取引の整数照合",
    group: "integration",
    purpose:
      "Stripeの自動入金額と、その入金に割り当てられた残高取引の純額を照合します。",
    tags: ["Stripe", "残高取引", "payout", "照合"],
    aliases: [
      "stripe-payout-balance-check",
      "Stripe",
      "残高取引",
      "payout",
      "照合",
    ],
    caution:
      "同じアカウント・通貨で、payoutで絞り込んだ全ページを取得してから実行します。入金自体の残高取引と失敗・取消の相殺取引は含めません。銀行明細との照合は別工程です。",
  },
  {
    name: "sqsBatch",
    title: "AWS SQS Lambda の部分バッチ再試行",
    group: "infra",
    purpose:
      "レコード単位の失敗を Lambda の batchItemFailures に変換する。標準キューは残りを処理し、FIFO キューは最初の失敗以降を未処理で返す。",
    tags: ["AWS", "SQS", "Lambda", "FIFO", "retry"],
    aliases: [
      "ReportBatchItemFailures",
      "partial batch response",
      "キュー再試行",
    ],
    caution:
      "イベントソースマッピングで ReportBatchItemFailures を有効にする。メッセージの再配信に備えて処理を冪等にし、可視性タイムアウトと DLQ を設定する。",
  },
  {
    name: "teamsWorkflowCard",
    extra: ["safeUrl"],
    title: "Microsoft Teams Workflows の申請通知カード",
    group: "integration",
    purpose:
      "申請の概要を Adaptive Card にし、HTTPS の Workflows URL へ送る。利用者の文面はプレーンテキストとして表示し、詳細リンクを指定オリジンに制限する。",
    tags: ["Microsoft Teams", "Power Automate", "Adaptive Card", "Webhook"],
    aliases: ["Teams通知", "Workflows", "申請通知"],
    caution:
      "Anyone 認証の Teams Workflows トリガーが対象。Webhook URL はサーバーの秘密設定から読み込む。送信成功はトリガーの受理を表す。ワークフロー実行結果とチャネル表示は運用環境で確認する。",
  },
  {
    name: "httpByteRange",
    title: "HTTP の単一バイト範囲配信（Range・If-Range・HEAD）",
    group: "infra",
    purpose:
      "選択済みの表現のサイズから、200・206・416 の応答ヘッダーと配信するバイト位置を計算する。",
    tags: ["HTTP", "Range", "If-Range", "ETag", "メディア配信"],
    aliases: ["Content-Range", "Accept-Ranges", "ダウンロード再開", "シーク"],
    caution:
      "GET・HEAD の単一 bytes 範囲に限定する。複数範囲と 256 文字超の Range は全体応答に戻す。If-Range は強い ETag の一致を扱う。認可、表現の選択、If-None-Match などの事前条件は利用先で先に処理する。",
  },
  {
    name: "stripeEntitlements",
    extra: ["stripeApi"],
    title: "Stripe Entitlements の全ページ取得と機能権限の差分",
    group: "integration",
    purpose:
      "顧客の有効な機能キーを全ページから取得し、Stripe 管理分の追加・削除を計算する。空の継続ページや重複 ID は拒否する。",
    tags: ["Stripe", "Entitlements", "サブスク", "機能権限"],
    aliases: ["active_entitlements", "機能アクセス", "権限同期"],
    caution:
      "Webhook の要約を全件として保存せず、取得完了後に顧客単位で更新する。顧客とテナントの対応、署名済みイベントの受信、更新の直列化は呼び出し側で行う。",
  },
  {
    name: "gs1ProductLink",
    title: "GS1 Digital Link の商品 URI（GTIN・ロット・シリアル）",
    group: "data",
    purpose:
      "GTIN のチェックディジットを検査し、14 桁に揃えて、ロット・シリアルの URI パスを構成する。",
    tags: ["GS1", "GTIN", "Digital Link", "商品"],
    aliases: [
      "EAN-13",
      "JAN チェックデジット",
      "バーコード JAN チェックデジット",
      "GTIN-13",
      "チェックディジット 検証",
      "JANコード",
      "EAN",
      "UPC",
      "バーコード",
    ],
    caution:
      "HTTPS オリジン直下の AI 01・10・21 に限定する。GTIN の割当・所有権検証、QR 画像生成、リゾルバーの公開は対象外。",
  },
  {
    name: "traceContext",
    title: "W3C Trace Context の traceparent 検証と子スパン伝搬",
    group: "infra",
    purpose:
      "version 00 の traceparent を検証し、信頼済みの親を引き継ぐか、別のトレースとして開始する。送出する予約ビットはゼロにする。",
    tags: ["OpenTelemetry", "traceparent", "分散トレース"],
    aliases: ["W3C Trace Context", "span id", "トレース伝搬"],
    caution:
      "信頼境界はサーバー設定で指定する。version 00 のヘッダー処理のみ。tracestate・baggage・スパンの記録やエクスポートは対象外。",
  },
  {
    name: "sesEmailFeedback",
    title: "Amazon SES の恒久バウンス・苦情と配信抑止の判定",
    group: "integration",
    purpose:
      "認証済み SES 通知を分類し、恒久バウンスと宛先を特定できる苦情を抑止候補にする。宛先が曖昧な通知は要確認にする。",
    tags: ["Amazon SES", "SNS", "bounce", "complaint"],
    aliases: ["配信抑止", "suppression list", "苦情処理"],
    caution:
      "受信経路を検証した後の SES JSON が対象。実際の抑止書き込み、SNS 外側の署名確認、フィードバック ID の重複排除は利用先で行う。",
  },
  {
    name: "lighthouseBudget",
    title: "Lighthouse の性能予算（LCP・CLS・TBT の中央値）",
    group: "data",
    purpose:
      "同じ URL・計測プロファイルの Lighthouse JSON を比較し、LCP・CLS・TBT の中央値が上限を超えるか判定する。",
    tags: ["Lighthouse", "性能予算", "CI", "LCP", "CLS", "TBT"],
    aliases: ["performance budget", "Web パフォーマンス", "回帰検査"],
    caution:
      "同一設定で収集済みのラボ計測に限定する。フォームファクターとスロットリング方式を検査する。計測の実行、実ユーザーの Core Web Vitals 評価は別工程。",
  },
  {
    name: "s3Multipart",
    extra: ["s3Presign"],
    title: "S3 マルチパートアップロードの分割・パート署名・完了リスト",
    group: "infra",
    purpose:
      "S3 の上限に収まるバイト範囲を計算し、UploadId と PartNumber を含む PUT URL を署名する。全 ETag を検査して完了用リストにする。",
    tags: ["S3", "マルチパート", "大容量", "SigV4"],
    aliases: ["multipart upload", "UploadPart", "CompleteMultipartUpload"],
    caution:
      "Amazon S3 の一般用途バケットが対象。UploadId の作成・記録・所有権確認、ListParts、完了リクエスト、チェックサム、期限切れの中止は呼び出し側で行う。",
  },
  {
    name: "terraformPlanGate",
    title: "Terraform Plan JSON の削除・置換・管理解除レビュー判定",
    group: "infra",
    purpose:
      "Terraform の plan JSON から削除、置換、管理解除、エラーや未完了を抽出する。リソース属性値を出力しない。",
    tags: ["Terraform", "CI", "IaC"],
    aliases: ["terraform show -json", "plan review", "削除検出"],
    caution:
      "Terraform Plan JSON 形式 1.x が対象。レビュー要否を返す。apply の実行、変更の承認、全属性や権限の安全性評価は利用先の責務。",
  },
  {
    name: "salesforceBulkUpsert",
    extra: ["csv"],
    title: "Salesforce Bulk API 2.0 の外部 ID 一括 upsert",
    group: "integration",
    purpose:
      "外部 ID の空・重複を検査し、CSV を生成して Bulk API 2.0 の job 作成・アップロード・UploadComplete を行う。途中失敗では取得済みの job ID を返せる。",
    tags: ["Salesforce", "Bulk API", "upsert", "CSV"],
    aliases: ["外部 ID", "CRM同期", "一括取り込み"],
    caution:
      "サーバー設定の My Domain と OAuth トークンを使う。CSV は直接 API 送信用。空値・#N/A の扱いと外部 ID 設定を事前に確認する。行別結果の取得、ジョブの再開、承認は利用先で行う。",
  },
  {
    name: "githubPrWebhook",
    extra: ["webhookSignature"],
    title: "GitHub PR Webhook の署名検証とレビュー受付フィルター",
    group: "integration",
    purpose:
      "署名、リポジトリ、対象ブランチを確認し、同一リポジトリの非ドラフト PR からレビュー対象の SHA と配送 ID を取り出す。",
    tags: ["GitHub", "Webhook", "Pull Request", "CI"],
    aliases: ["X-Hub-Signature-256", "PRレビュー", "レビューキュー"],
    caution:
      "JSON の HTTPS 配送が対象。HTTP 側でサイズを制限し、配送 ID で重複を排除する。受信結果はコード実行やマージの承認を表さない。",
  },
  {
    name: "wcagTextContrast",
    title: "WCAG 2.2 AA の文字コントラスト検査（sRGB HEX・透過合成）",
    group: "data",
    purpose:
      "文字色・背景色の合成と相対輝度からコントラスト比を計算し、通常文字 4.5:1・大きな文字 3:1 を丸め前に判定する。",
    tags: ["WCAG", "アクセシビリティ", "コントラスト"],
    aliases: ["contrast ratio", "1.4.3", "デザイントークン"],
    caution:
      "単色 sRGB の文字と背景が対象。表示サイズと太字は入力する。画像・グラデーション・他の達成基準やサイト全体の適合判定は対象外。",
  },
  {
    name: "lineWebhookInbox",
    extra: ["webhookSignature"],
    title: "LINE Webhook の署名検証と再送 Inbox 取り込み",
    group: "integration",
    purpose:
      "生バイト列の署名と destination を検証し、webhookEventId を使って永続ストアで重複排除できる形で受信する。",
    tags: ["LINE", "Webhook", "再送", "冪等性"],
    aliases: ["Messaging API", "LINE Bot", "webhookEventId"],
    caution:
      "ストアは宛先とイベント ID に一意制約を付けて原子的に保存し、保存成功後に HTTP 成功応答を返す。業務処理、取り消しイベントの反映、本文サイズの制限は利用先で行う。",
  },
  {
    name: "linePushRetry",
    extra: ["lineBot"],
    title: "LINE プッシュ通知の Retry Key つき再試行",
    group: "integration",
    purpose:
      "永続化済みの同一 UUID と本文で LINE プッシュを再試行する。24 時間の有効期間を守り、409 の受理済みリクエスト ID を区別する。",
    tags: ["LINE", "通知", "再試行"],
    aliases: ["Messaging API", "X-Line-Retry-Key", "二重送信防止"],
    caution:
      "初回送信前に宛先・本文・キー・初回時刻を保存する。プラットフォームの受理を返す。相手への到達確認、送信キューの永続化、複数ジョブのレート制御は対象外。",
  },
  {
    name: "lineRichMenuAlias",
    title: "LINE リッチメニュー切替とエイリアス更新計画",
    group: "integration",
    purpose:
      "richmenuswitch アクションと、エイリアス作成・更新に必要な API パスと JSON を組み立てる。",
    tags: ["LINE", "リッチメニュー", "エイリアス"],
    aliases: ["Messaging API", "richmenuswitch", "タブ切替"],
    caution:
      "メニュー本体の作成と画像登録は事前に済ませる。実際の送信とエイリアスの現在値取得は利用先で行う。",
  },
  {
    name: "lineWorksCallback",
    extra: ["webhookSignature"],
    title: "LINE WORKS Bot の署名付きテキストコールバック",
    group: "integration",
    purpose:
      "Bot ID と HMAC を検証し、設定済みドメインのテキストイベントを取り出す。",
    tags: ["LINE WORKS", "Bot", "Webhook"],
    aliases: ["WORKS API", "X-WORKS-Signature", "コールバック"],
    caution:
      "メッセージ受信部分のみ。HTTP 本文上限、応答、業務処理、送信 API の OAuth 認証は利用先で扱う。",
  },
  {
    name: "slackCommand",
    extra: ["webhookSignature"],
    title: "Slack Slash Command の署名・時刻・ワークスペース検証",
    group: "integration",
    purpose:
      "生フォームの署名と時刻を検証し、許可したアプリ・ワークスペース・コマンドの入力を抽出する。",
    tags: ["Slack", "Slash Command", "Webhook"],
    aliases: ["スラッシュコマンド", "Slack署名", "api_app_id"],
    caution:
      "HTTP 本文上限、3 秒以内の応答、ユーザーごとの業務権限と書き込み操作の冪等化は利用先で実装する。",
  },
  {
    name: "discordInteraction",
    runtime: "node",
    title: "Discord Interaction の Ed25519 署名検証と PING 応答",
    group: "integration",
    purpose:
      "生ボディと時刻の Ed25519 署名を検証し、PING の応答またはチャット入力コマンドの識別子を返す。",
    tags: ["Discord", "Ed25519", "Interaction"],
    aliases: ["Slash Command", "Discord Bot", "PING PONG"],
    caution:
      "HTTP 受信側で本文上限と期限内の ACK を実装し、コマンドの権限を別途確認する。コンポーネント、モーダル、コマンド登録は対象外。",
  },
  {
    name: "shopifyOrderWebhook",
    extra: ["webhookSignature"],
    title: "Shopify 注文作成 Webhook の署名検証と配送 ID 抽出",
    group: "integration",
    purpose:
      "orders/create の署名、ショップ、トピックを確認し、注文 GID と Webhook ID を返す。Event ID は別の相関キーとして保持する。",
    tags: ["Shopify", "Webhook", "注文"],
    aliases: ["orders/create", "X-Shopify-Webhook-Id", "注文連携"],
    caution:
      "HTTPS 配送のみ。ショップに紐づいたサーバー設定を使い、配送 ID を永続ストアで一意化する。注文の取り消し、再照合、Webhook 登録は利用先で行う。",
  },
  {
    name: "googleCalendarSync",
    extra: ["googleApi"],
    title: "Google Calendar の同期トークンと差分取り込み",
    group: "integration",
    purpose:
      "予定をページングし、最終ページの同期トークンと変更を返す。410 は全件同期し直し、繰り返し予定の取消例外を保持する。",
    tags: ["Google Calendar", "同期", "ページング"],
    aliases: ["syncToken", "差分同期", "410 Gone"],
    caution:
      "カレンダー別に変更とトークンを同時保存し、mode が full のときはローカルの該当スナップショットを置換する。展開済みの繰り返し予定と日時範囲フィルターは対象外。最大 200 ページ。",
  },
  {
    name: "twilioSmsStatus",
    extra: ["twilioSms"],
    title: "Twilio SMS ステータスコールバックの検証と状態更新判定",
    group: "integration",
    purpose:
      "設定済みの公開 URL とフォームから署名を検証し、同じ SID の途中状態の逆戻りや終端状態の競合を判定する。",
    tags: ["Twilio", "SMS", "Webhook"],
    aliases: ["MessageStatus", "ステータスコールバック", "配信結果"],
    caution:
      "送信 SMS のフォームのみ。重複するフォーム項目名は拒否する。SID ごとの状態更新を原子的に保存し、終端競合は Twilio API で照合する。",
  },
  {
    name: "kintoneRevisionSync",
    extra: ["kintoneApi"],
    title: "kintone の revision つき差分同期と更新競合検知",
    group: "integration",
    purpose:
      "取得済み revision で変更のある文字列フィールドだけを更新し、他の更新との競合を別結果として返す。",
    tags: ["kintone", "外部連携", "楽観ロック"],
    aliases: ["revision", "GAIA_CO02", "差分更新"],
    caution:
      "文字列値のフィールドに限定する。対象アプリとフィールドは利用先で許可リスト化し、競合時は再読込して業務側で判断する。",
  },
  {
    name: "sitemapXml",
    extra: ["xmlLite"],
    title: "サイトマップ XML の生成（同一オリジン・件数・サイズ検査）",
    group: "data",
    purpose:
      "正規 URL の一覧からサイトルート用の XML サイトマップを生成する。重複、別オリジン、URL 長、件数、UTF-8 サイズを検査する。",
    tags: ["sitemap", "XML", "SEO"],
    aliases: ["サイトマップ", "canonical URL", "インデックス登録"],
    caution:
      "公開対象と正規 URL は入力側で確定する。lastModified は日付のみ。複数ファイルへの分割、サイトマップインデックス、検索エンジンへの送信は対象外。",
  },
  {
    name: "scanAudit",
    title: "個体バーコードの入出荷照合（不足・重複・再送）",
    group: "data",
    purpose:
      "個体ラベルを予定リストと照合し、不足・予定外・二重読み取りを返す。イベント ID が同じ再送は一度だけ数える。",
    tags: ["バーコード", "倉庫", "入出荷"],
    aliases: ["barcode reconciliation", "検品", "個体照合"],
    caution:
      "バーコードは個体ごとに一意とする。同一商品コードの数量照合、読み取り機器、イベントの永続化は対象外。",
  },
  {
    name: "redactionFilter",
    title: "動画の固定領域マスキング用 FFmpeg フィルター",
    group: "data",
    purpose:
      "ピクセル矩形とミリ秒区間から FFmpeg の drawbox フィルターを生成する。開始を含み終了を含まない区間で不透明な黒塗りを行う。",
    tags: ["FFmpeg", "動画", "マスキング"],
    aliases: ["video redaction", "drawbox", "黒塗り"],
    caution:
      "固定矩形だけに対応。回転・拡縮を反映したフィルター入力フレームの寸法と座標を使い、先頭フレーム基準で区間を指定する。追跡、音声編集、匿名化の成否の判定は対象外。",
  },
  {
    name: "dmarcAggregate",
    extra: ["xmlLite"],
    title: "DMARC 集計 XML の要約（アラインメント・適用処置）",
    group: "data",
    purpose:
      "DMARC 集計レポートの件数を、SPF/DKIM アラインメントと none・pass・quarantine・reject の適用処置に分けて集計する。",
    tags: ["DMARC", "SPF", "DKIM", "XML"],
    aliases: ["RUA", "RFC 9990", "メール認証レポート"],
    caution:
      "解凍済みの XML 1 件が対象。RFC 9990 の名前空間と旧来の名前空間なしの形式に対応する。XSD 全体の検証、メール受信、レポート間の重複排除は対象外。",
  },
  {
    name: "rssArticles",
    extra: ["xmlLite"],
    title: "RSS 2.0 記事の正規化と複数フィードの重複排除",
    group: "data",
    purpose:
      "RSS XML から記事名・リンク・GUID・公開時刻を抽出し、URL とフィード内の GUID で重複を除く。",
    tags: ["RSS", "XML", "フィード"],
    aliases: ["RSS aggregator", "記事取り込み", "ニュース集約"],
    caution:
      "RSS 2.0 の取得済み XML が対象。記事本文や Atom、ネットワーク取得は扱わない。URL は HTTP(S) の形式を確認する。取得時の接続先検証は呼び出し側で行う。",
  },
  {
    name: "chessStandings",
    title: "チェス大会の順位集計（勝点と Sonneborn–Berger）",
    group: "data",
    purpose:
      "完了した対局から勝点と対戦相手の成績を用いたタイブレークを計算する。二重登録を検出し、同点は同順位にする。",
    tags: ["チェス", "大会", "順位"],
    aliases: ["chess standings", "Sonneborn-Berger", "タイブレーク"],
    caution:
      "勝ち 1、引き分け 0.5、負け 0 の大会例。実対局のみで、棄権・不戦勝・組み合わせの生成・大会固有の規則は対象外。",
  },
  {
    name: "focalCrop",
    title: "焦点を基準にした画像の切り抜き矩形計算",
    group: "data",
    purpose:
      "元画像と出力の縦横比、正規化した焦点から、画像外にはみ出さない最大の切り抜き領域を求める。",
    tags: ["画像", "切り抜き", "アスペクト比"],
    aliases: ["focal point", "crop rectangle", "壁紙プレビュー"],
    caution:
      "戻り値は元画像上の小数座標。画像の回転、リサイズ、ピクセルへの丸め、書き出しは利用先で行う。",
  },
  {
    name: "restoreDigest",
    extra: ["canonicalJson"],
    runtime: "node",
    title: "復元ファイルの SHA-256 マニフェスト照合",
    group: "data",
    purpose:
      "読み取り済みバイト列を信頼済みの SHA-256 マニフェストと照合し、不足・予定外・ハッシュ不一致を分ける。",
    tags: ["バックアップ", "SHA-256", "整合性"],
    aliases: ["restore verification", "checksum manifest", "復元検証"],
    caution:
      "呼び出し側で復元ファイルを列挙・読み取る。パスは区切りが / の相対パス。マニフェストの真正性の検証、ファイルの復元・取得は対象外。",
  },
  {
    name: "scimGroupPatch",
    title: "SCIM 2.0 グループのメンバー差分 PATCH 生成",
    group: "integration",
    purpose:
      "現在と希望のメンバー ID の集合から SCIM の追加・削除操作を組み立てる。削除フィルター内の ID は JSON 文字列としてエスケープする。",
    tags: ["SCIM", "グループ", "プロビジョニング"],
    aliases: ["RFC 7644", "Entra ID", "identity provisioning"],
    caution:
      "Groups の PATCH 本文のみを生成する。HTTP 送信、利用先の実装差の確認、If-Match による同時更新の制御は呼び出し側で行う。",
  },
  {
    name: "localeAudit",
    title: "翻訳 JSON のキーと i18next 補間の差分検査",
    group: "data",
    purpose:
      "原文と翻訳の文字列辞書を比較し、欠落・余分なキー、補間名・回数・エスケープ指定の差を検出する。",
    tags: ["i18next", "翻訳", "i18n", "JSON"],
    aliases: ["locale QA", "プレースホルダー", "翻訳辞書チェック"],
    caution:
      "同一キー構成の辞書と、既定の区切り文字による単純な i18next 補間を対象とする。複数形キーの言語差、引数付きフォーマッター、HTML と翻訳文の校正は対象外。",
  },
  {
    name: "srtToWebVtt",
    title: "SRT 字幕の WebVTT 変換とタイミング補正",
    group: "data",
    purpose:
      "番号付きの SRT 字幕を HTML の track 要素で使える WebVTT に変換する。ミリ秒単位で遅延・前倒しし、開始時刻順に整列する。重なりと複数行の本文を保持し、除外・切り詰めの件数を返す。",
    tags: ["字幕", "SRT", "WebVTT", "動画"],
    aliases: [
      "Whisper 音声 文字起こし 字幕 SRT",
      "文字起こし 字幕 作成",
      "字幕 タイムコード 変換",
      "SubRip",
      "VTT",
      "captions",
      "字幕変換",
      "タイムコード",
      "字幕同期",
      "字幕オフセット",
    ],
    caution:
      "空行で区切られた、重複しない字幕番号と時刻行を持つプレーンテキスト SRT が対象。本文の装飾タグは文字として保持する。ファイルの文字コード変換、既存の WebVTT の編集、動画からの字幕抽出は呼び出し側で行う。",
  },
  {
    name: "gpxPreview",
    extra: ["xmlLite", "geo"],
    title: "GPX 1.1 の経路取り込みと GeoJSON プレビュー",
    group: "data",
    purpose:
      "GPS のルートとトラックを区間別の GeoJSON に変換し、距離と累積上昇を求める。トラックが途切れた区間の間には線を引かず、標高が欠けた区間の累積上昇は null にする。",
    tags: ["GPX", "GeoJSON", "GPS", "経路"],
    aliases: ["ルートプレビュー", "トラックログ", "標高差", "ナビゲーション"],
    caution:
      "GPX 1.1 の rte と trk が対象。ウェイポイント・時刻・拡張属性・完全な XSD 検証は対象外。日付変更線を横断する区間は拒否する。距離は球面上の近似で、累積上昇には GPS の標高ノイズが含まれる。",
  },
  {
    name: "eventIcal",
    title: "イベントの iCalendar 書き出し（ICS・終日と UTC）",
    group: "data",
    purpose:
      "終日・時刻指定のイベントを .ics に書き出す。UID を保持し、テキストをエスケープして UTF-8 の 75 バイト境界で折り返す。",
    tags: ["iCalendar", "ICS", "予定", "カレンダー"],
    aliases: [
      "ICS カレンダー 出力",
      "iCal 書き出し",
      "カレンダー ファイル 配布",
      "iCal",
      "VEVENT",
      "RFC 5545",
      "カレンダーに追加",
      "イベントのエクスポート",
    ],
    caution:
      "単発イベントのエクスポート用。開始・終了は YYYY-MM-DD または秒精度の UTC。終了は排他的。UID と DTSTAMP の管理、タイムゾーンの変換、定期予定、招待、同期は呼び出し側で扱う。",
  },
  {
    name: "openapiCompatibility",
    title: "OpenAPI 3.1 の契約変更チェック（操作・必須入力・成功ステータス）",
    group: "data",
    purpose:
      "変更前後の OpenAPI JSON を比較し、操作やパラメーターの削除、必須入力の追加、2xx 成功ステータスの削除を検出する。パスレベルのパラメーターは操作ごとの上書きを反映する。",
    tags: ["OpenAPI", "API契約", "互換性", "CI"],
    aliases: [
      "Swagger",
      "破壊的変更",
      "API diff",
      "breaking changes",
      "APIバージョン管理",
    ],
    caution:
      "対象は OpenAPI 3.1 JSON の paths。パス項目・パラメーター・リクエストボディの $ref は事前に展開する。スキーマ、メディアタイプ、セキュリティ設定、レスポンス本文の比較、仕様全体の検証は対象外。",
  },
  // --- 認証・セキュリティ
  {
    name: "jwt",
    title: "JWT の署名と検証（HS256）",
    group: "auth",
    purpose:
      "HS256 の JWT を署名・検証する。alg 固定・有効期限・iss/aud 検証付き。",
    tags: ["jwt", "token", "hmac"],
    aliases: ["ログイントークン", "アクセストークン", "セッション"],
    caution:
      "HS256 は署名と検証で同じ秘密鍵を使う。第三者へ検証を委ねる場合は RS256/ES256 を使うこと。秘密鍵は 32 バイト以上の乱数を環境変数で管理する。失効（ログアウト）は別途ブラックリスト／短い有効期限で対応する。",
  },
  {
    name: "passwordHash",
    title: "パスワードのハッシュ化と検証（scrypt）",
    group: "auth",
    purpose:
      "scrypt でパスワードをハッシュ化し、定数時間で検証する。再ハッシュ判定付き。",
    tags: ["password", "scrypt", "hash"],
    aliases: [
      "パスワード保存",
      "ログイン認証",
      "パスワード ハッシュ化",
      "argon2 bcrypt の代わり",
      "bcrypt",
      "argon2",
      "パスワード 平文 保存しない",
      "パスワード 検証 タイミング攻撃",
      "ソルト ストレッチング",
    ],
    runtime: "node",
    caution:
      "Node.js 標準の node:crypto が必要（Workers では使えない）。1 回あたり約 100ms の CPU を使うため、ログイン試行のレート制限と併用すること。",
  },
  {
    name: "totp",
    title: "二要素認証 TOTP（Google Authenticator 対応）",
    group: "auth",
    purpose: "RFC 6238 の TOTP を生成・検証し、otpauth URI を作る。",
    tags: ["2fa", "totp", "otp"],
    aliases: ["二段階認証", "2FA", "認証アプリ", "ワンタイムパスワード"],
    caution:
      "検証成功時の counter を保存し、同じコードの再利用を拒否すること。シークレットは暗号化して保存し、リカバリーコードも別途用意する。",
  },
  {
    name: "cookies",
    title: "Cookie のパースと生成・署名付き Cookie",
    group: "auth",
    purpose:
      "Cookie を安全な既定値（HttpOnly・Secure・SameSite）で生成・解析し、HMAC 署名を付ける。",
    tags: ["cookie", "session", "hmac"],
    aliases: ["セッションCookie", "Set-Cookie"],
    caution:
      "署名は改ざん検知のみで暗号化ではない。機密値を入れず、セッション ID などの参照値だけを入れる。",
  },
  {
    name: "rbac",
    title: "ロールベースのアクセス制御（RBAC）",
    group: "auth",
    purpose:
      "ロール継承・ワイルドカード権限・所有者判定を持つ認可チェック。許可しないものは常に拒否。",
    tags: ["rbac", "authorization", "permission"],
    aliases: ["権限管理", "認可", "ロール", "アクセス制御"],
    caution:
      "認可はサーバー側の API で必ず実行すること（画面の出し分けだけでは不十分）。テナント分離（他社データの参照禁止）は別途クエリ条件で担保する。",
  },
  {
    name: "oauthPkce",
    title: "OAuth 2.0 認可コードフロー（PKCE）の補助",
    group: "auth",
    purpose:
      "PKCE の生成、認可 URL の組み立て、state 検証、コールバック解析、トークン要求本文の生成。",
    tags: ["oauth", "pkce", "oidc", "login"],
    aliases: ["Googleログイン", "ソーシャルログイン", "SSO", "LINEログイン"],
    caution:
      "state と code_verifier はサーバー側セッションに保存すること。ID トークンの署名・nonce・iss/aud の検証は別途必要（JWKS による検証は本スニペットに含まない）。",
  },
  {
    name: "passwordReset",
    title: "パスワードリセットトークンとパスワードポリシー",
    group: "auth",
    purpose:
      "ワンタイムトークン発行（ハッシュ保存）・有効期限/使用済み検証と、長さ重視のパスワードポリシー。",
    tags: ["password-reset", "token", "policy"],
    aliases: ["パスワード再設定", "メール確認", "招待リンク"],
    caution:
      "利用成功後は usedAt を記録し、既存セッションを失効させる。メール存在有無が分かる応答は避ける。再設定要求にはレート制限を付ける。",
  },
  {
    name: "webhookSignature",
    title: "Webhook 署名検証（Stripe・Slack・LINE・汎用 HMAC）",
    group: "auth",
    purpose:
      "Stripe / Slack / LINE / 汎用 HMAC の Webhook 署名を生バイト列または元の文字列から検証する。Stripe と Slack はタイムスタンプも検査する。",
    tags: ["webhook", "hmac", "stripe", "slack", "line"],
    aliases: ["署名検証", "Webhook受信"],
    caution:
      "デコード・パース前の生バイト列を渡す。従来の文字列引数は、UTF-8 で元のバイト列を再現できるときに使う。イベント ID での重複排除も併用する。",
  },
  {
    name: "pin",
    title: "短い暗証番号（PIN）の発行・HMAC 保存・照合・ロック判定",
    group: "auth",
    purpose:
      "推測されにくい PIN の生成、サーバー秘密（pepper）を使った HMAC での保存と定数時間照合、連続失敗のロック判定。",
    tags: ["pin", "hmac", "lockout", "kiosk"],
    aliases: [
      "暗証番号",
      "タイムカードPIN",
      "打刻認証",
      "数字コード",
      "ロック",
    ],
    runtime: "node",
    caution:
      "PIN は桁数が少ないため、保存を遅いハッシュにしても総当たりには強くならない。防御の本体は連続失敗のロック（onFailure）と、pepper を DB と別の場所に置くこと。ロック状態は DB に保存する（メモリだと再起動・複数台で消える）。IP ごとのレート制限と併用し、同じ拠点から多数が同時にアクセスしても弾かない上限にする。",
  },
  {
    name: "textSearch",
    title: "日本語の全文検索（文字 2-gram + BM25）",
    group: "data",
    purpose:
      "形態素解析器や埋め込み API なしで、社内マニュアル・FAQ を日本語で検索する。語の途中の一致や言い換え（返金の手順 → 返金手続き）も拾い、RAG の資料取得に使える。",
    tags: ["search", "bm25", "ngram", "rag", "japanese"],
    aliases: [
      "全文検索",
      "あいまい検索",
      "マニュアル検索",
      "FAQ検索",
      "RAG検索",
      "Elasticsearch代替",
    ],
    extra: ["chunkText"],
    caution:
      "メモリ上の索引（再起動で作り直す。数万件程度まで）。意味の近さ（同義語・言い換え）までは捉えないので、精度が足りない場合は埋め込みによるベクトル検索（vectorSearch）と併用する。語彙のずれが大きい質問は取りこぼす。",
  },
  {
    name: "fieldCrypto",
    title:
      "個人情報の項目暗号化（AES-256-GCM・鍵ローテーション・ブラインドインデックス）",
    group: "auth",
    purpose:
      "受給者証番号・住所・マイナンバーなどを列単位で暗号化して保存し、暗号化したまま完全一致で検索する（HMAC の索引値）。鍵 ID を暗号文に含め、鍵の追加・入れ替えに対応する。",
    tags: ["encryption", "aes-gcm", "pii", "key-rotation", "blind-index"],
    aliases: [
      "暗号化",
      "個人情報保護",
      "機微情報",
      "DB暗号化",
      "カラム暗号化",
      "鍵管理",
    ],
    runtime: "node",
    caution:
      "鍵は環境変数やシークレット管理で渡し、DB・リポジトリに置かない（鍵を失うとデータを復元できない。バックアップも別管理）。aad に表名:列名:行ID を渡して貼り替えを防ぐ。ブラインドインデックスは完全一致のみで、値の種類が少ない項目（性別など）は総当たりで推測される。aad に行 ID を使う場合、INSERT 前は ID が決まらないため、同じトランザクションで「行を作る → ID を使って暗号化して UPDATE」するか、アプリ側で採番した UUID を主キーにする。暗号化は DB の漏えい対策であり、アプリが乗っ取られた場合は守れない。",
  },
  {
    name: "xlsxRead",
    title:
      "Excel（.xlsx）の読み取り（ライブラリ不要・日付・飛んだセル・上限つき）",
    group: "data",
    purpose:
      "Excel ファイルをシートごとの行列に読み、日付書式のセルは ISO 日付にする。見出し行からオブジェクト化するヘルパー付き。業務システムへの Excel 取り込みに使う。",
    tags: ["excel", "xlsx", "import", "zip"],
    aliases: [
      "Excel取込",
      "エクセル読み込み",
      "xlsx",
      "スプレッドシート取り込み",
      "利用者一覧インポート",
    ],
    runtime: "node",
    caution:
      "読むだけ（書き出しは別）。書式・数式の再計算・マクロ・画像は扱わず、数式は保存済みの結果を読む。暗号化・ZIP64 は非対応。先頭が 0 の番号（0012）は Excel 側で数値になっていると失われるので、文字列セルで入力してもらうか、桁数で補完する。古い .xls は読めない。",
  },
  {
    name: "tableImport",
    title:
      "Excel / CSV 一括取り込みの下ごしらえ（文字コード判定・見出しゆれ・日付・先頭0・行エラー集約）",
    group: "data",
    purpose:
      "アップロードされた xlsx / CSV を見出し付きの行にし、見出しの別名、和暦を含む日付、Excel で先頭の 0 が落ちた番号の補正、金額（¥・円・カンマ・△の負数）の整数化、行ごとのエラー・警告の集約を行う。「1 行でもエラーなら全件登録しない」運用の部品。",
    tags: ["import", "excel", "csv", "upload", "validation"],
    aliases: [
      "一括登録",
      "インポート",
      "Excel取込",
      "CSV取込",
      "ドライラン",
      "利用者一覧取り込み",
    ],
    extra: ["csv", "xlsxRead", "wareki"],
    runtime: "node",
    caution:
      "createRowIssues の errors / warnings は関数（errors() で取り出す）。errors.length は常に 0 になるので、エラーの有無は hasErrors で判定する。 認証・ファイルサイズの上限・保存は呼び出し側で行う（ここは読み取りと補正だけ）。最初のシートの 1 行目を見出しとみなす。数値として保存された番号の桁数補正は、桁数が決まっている項目だけに使う。検証ルールは項目ごとに書く（このモジュールは業務ルールを持たない）。",
  },
  {
    name: "idempotency",
    title: "冪等性キーによる二重実行防止",
    group: "auth",
    purpose:
      "同じ Idempotency-Key のリクエストを 1 回だけ実行し、同時実行も統合する。",
    tags: ["idempotency", "retry", "payment"],
    aliases: ["二重送信防止", "二重課金防止", "重複リクエスト"],
    caution:
      "メモリ実装のため複数台・再起動をまたぐ保証はない。本番では Redis や DB の一意制約に差し替えること。",
  },
  // --- 金額・決済
  {
    name: "money",
    title: "金額の整数演算・按分・通貨整形",
    group: "payment",
    purpose:
      "金額を最小通貨単位の整数で扱い、丸め（四捨五入・切り捨て・切り上げ・五捨六入・銀行丸め）・按分（最大剰余法）・文字列変換・整形を行う。",
    tags: ["money", "currency", "rounding"],
    aliases: ["金額計算", "端数処理", "按分", "円"],
    caution:
      "対応通貨は EXPONENT の表に定義したものだけ。必要な通貨を追加する。Number の安全整数範囲を超える金額（桁数が極端に大きい）は bigint 化が必要。",
  },
  {
    name: "jpTax",
    title: "消費税・インボイス計算（税率別に端数処理）",
    group: "payment",
    purpose:
      "標準税率 10%・軽減税率 8% の請求書集計（税率は 0〜100 の整数なら受け付け、改正後の税率も扱える）。税率ごとに 1 回だけ端数処理する。",
    tags: ["tax", "invoice", "japan", "消費税"],
    aliases: [
      "税 区分 計算 内税 外税",
      "内税 外税 計算",
      "消費税計算",
      "軽減税率",
      "インボイス制度",
      "税込税抜",
    ],
    extra: ["money"],
    caution:
      "制度・税率は変更され得る。どの日付にどの税率を使うかは effectiveDated（有効期間つきの値）で引き、取引日（資産の譲渡等の時）で判定する。端数処理方法（切り捨て等）は取引先との取り決めに合わせて指定すること。税務上の最終判断は税理士へ確認する。",
  },
  {
    name: "invoiceNumber",
    title: "法人番号・インボイス登録番号の検証",
    group: "payment",
    purpose:
      "法人番号のチェックデジット検証、入力欄向けの正規化(全角・ハイフン除去)と 4-4-5 桁の表示整形、T+13桁の適格請求書発行事業者番号の正規化。",
    tags: ["invoice", "japan", "validation"],
    aliases: ["適格請求書", "登録番号", "法人番号", "T番号"],
    caution:
      "形式とチェックデジットのみ検証する。登録の実在確認は国税庁の公表サイト／Web-API で行うこと。",
  },
  {
    name: "stripeApi",
    title: "Stripe API クライアント（Checkout・サブスク状態）",
    group: "payment",
    purpose:
      "SDK なしで Stripe を呼ぶ最小クライアント。フォームエンコード・冪等性キー・Checkout 作成・利用可否判定。",
    tags: ["stripe", "payment", "checkout", "subscription"],
    aliases: ["決済", "サブスクリプション", "クレジットカード"],
    caution:
      "テストモードのキーで実接続を確認してから本番化すること。金額はクライアント入力を信用せず、サーバー側の price ID で指定する。API バージョンは固定を推奨。",
  },
  // --- 日本向け
  {
    name: "jpHolidays",
    title: "日本の祝日判定・営業日計算",
    group: "japan",
    purpose:
      "2003〜2099 年の祝日（振替休日・国民の休日・特例）判定と営業日加減算、月末営業日補正。月末にそろえる月の加算（有効期限・契約期間）と、時刻から日本時間の日付への変換つき。",
    tags: ["holiday", "calendar", "business-day", "japan"],
    aliases: ["祝日", "営業日", "支払期日", "休日判定"],
    caution:
      "法改正や臨時の祝日は反映されない（2026 年までの公表分と照合済み）。年末年始・会社休日は引数で指定する（支払期日の計算は yearEnd: true で 12/29〜1/3 も避ける）。2100 年以降は例外。",
  },
  {
    name: "wareki",
    title: "和暦と西暦の相互変換",
    group: "japan",
    purpose:
      "令和・平成・昭和・大正・明治（1873 年以降）の和暦と西暦を変換する。元年・表記ゆれ対応。",
    tags: ["wareki", "date", "japan"],
    aliases: ["和暦", "元号", "令和", "生年月日"],
    caution:
      "1873-01-01 より前は未対応。元号の改元日の境界は公式の日付を使用している。",
  },
  {
    name: "kana",
    title: "全角・半角・かな変換と検索用正規化",
    group: "japan",
    purpose:
      "全角/半角英数、ひらがな/カタカナ、半角カナ（濁点）変換と、名寄せ・検索用の正規化。銀行の振込人名義の正規化(法人格の略記ｶ)・半角カナ・小書き文字)にも対応。",
    tags: ["kana", "zenkaku", "normalize", "japan"],
    aliases: ["全角半角", "ひらがなカタカナ", "フリガナ", "名寄せ"],
    caution:
      "漢字の読みや異体字の同一視は行わない。検索の厳密な同一性は用途に応じて別途考慮すること。",
  },
  {
    name: "postalCode",
    title: "郵便番号の検証と住所検索",
    group: "japan",
    purpose:
      "郵便番号の正規化・検証・整形と、zipcloud API による住所候補の検索。",
    tags: ["postal-code", "address", "japan"],
    aliases: ["郵便番号", "住所入力", "住所自動入力"],
    caution:
      "住所検索は外部の無料 API（zipcloud）に依存する。障害・仕様変更・利用制限に備え、手入力へフォールバックできる設計にする。業務利用では提供元の利用規約を確認する。",
  },
  {
    name: "jpPhone",
    title: "電話番号の正規化・種別判定・整形",
    group: "japan",
    purpose:
      "日本の電話番号を正規化し、携帯/固定/IP/フリーダイヤルの種別判定・整形・E.164 変換を行う。",
    tags: ["phone", "validation", "japan"],
    aliases: ["電話番号", "携帯番号", "SMS認証"],
    caution:
      "固定電話の市外局番は網羅していないため、03/06 以外は整形せず null を返す。番号の実在や利用可否は判定しない。parsePhone は桁数が合えば kind が unknown で返すので、入力欄の検証には isValidPhone（unknown を除く）を使う。",
  },
  // --- データ・API
  {
    name: "csv",
    title: "CSV の読み書き（RFC 4180・Excel/Shift_JIS 対応）",
    group: "data",
    purpose:
      "引用符・改行・BOM に対応した CSV パーサーと、Excel で開ける CSV 出力（数式インジェクション対策付き）。",
    tags: ["csv", "import", "export", "excel"],
    aliases: [
      "CSV パース RFC4180",
      "CSV パーサー",
      "CSV 文字コード Shift_JIS",
      "SJIS",
      "Shift_JIS 出力",
      "CSV取込",
      "CSV出力",
      "Excel",
      "Shift_JIS",
    ],
    caution:
      "全体をメモリに読み込む。数十万行以上はストリーミング処理を検討する。文字コード変換は Shift_JIS のデコードのみ（出力は UTF-8 BOM 付き）。",
  },
  {
    name: "pagination",
    title: "ページネーション（page/limit・カーソル）",
    group: "data",
    purpose:
      "page/limit の安全な解釈と、不透明カーソル（limit+1 方式）による次ページ判定。",
    tags: ["pagination", "cursor", "api"],
    aliases: ["ページング", "一覧API", "無限スクロール"],
    caution:
      "カーソルは署名されない。内容は型検証し、権限判定には使わないこと。カーソル型は並び順が一意になるキー（例: created_at + id）を使う。",
  },
  {
    name: "listQuery",
    title: "一覧 API の並び替え・絞り込みクエリ解釈",
    group: "data",
    purpose:
      "許可リストによる sort/filter クエリの解釈（ORDER BY インジェクション対策）と LIKE エスケープ。",
    tags: ["sort", "filter", "api", "sql-injection"],
    aliases: ["検索条件", "ソート", "絞り込み"],
    caution:
      "返すのは検証済みの列名と値。SQL へは列名の許可リスト照合結果のみを連結し、値は必ずプレースホルダーで渡すこと。",
  },
  {
    name: "auditDiff",
    title: "監査ログ用のオブジェクト差分",
    group: "data",
    purpose:
      "更新前後のオブジェクト差分を変更点の一覧にし、機密キーを伏せ字にする。",
    tags: ["audit", "diff", "log"],
    aliases: ["変更履歴", "監査ログ", "差分"],
    caution:
      "配列は全体比較（要素単位の差分は出さない）。機密キー名は redactKeys で用途に合わせて指定する。",
  },
  {
    name: "errors",
    title: "API エラー型・レスポンス変換・Result 型",
    group: "data",
    purpose:
      "HTTP ステータス付き AppError と、内部情報を隠したエラーレスポンス変換、Result 型。",
    tags: ["error", "http", "api", "result"],
    aliases: ["エラーハンドリング", "エラーレスポンス", "例外処理"],
    caution:
      "想定外エラーは onUnexpected でログへ出力すること（応答には出さない）。ログ側でも個人情報・秘密情報をマスクする。",
  },
  {
    name: "canonicalJson",
    title: "正規化 JSON とハッシュ（凍結・再実行の一致確認・署名の土台）",
    group: "data",
    purpose:
      "キー順・空白に依存しない正規化 JSON（RFC 8785 の部分集合）と SHA-256 ハッシュ、構造の等価判定、JSON Pointer 形式の差分。undefined / NaN / Date / 循環参照 / 壊れた文字列は例外にする。",
    tags: ["canonical-json", "sha256", "hash", "diff", "determinism"],
    aliases: [
      "正規化JSON",
      "JCS",
      "ハッシュ",
      "凍結",
      "スナップショット",
      "再現性",
      "差分比較",
      "同一性",
    ],
    runtime: "node",
    caution:
      "数値は JS の number で、金額は円の整数で持つこと（小数の丸め差を入れない）。配列の順序は意味を持つので並べ替えない（集合を表す配列は呼び出し側で先にソートする）。Date や Map は渡さず、ISO 文字列や配列にして渡す。diffJson の配列比較は添字ごと（挿入があると以降がすべて差分になる）。ハッシュ値は「sha256:」付きで保存し、将来のアルゴリズム変更に備える。",
  },
  {
    name: "hashChain",
    title: "改ざん検知つき追記型ログ（ハッシュチェーン・外部アンカー）",
    group: "auth",
    purpose:
      "各行のハッシュに直前の行のハッシュを含め、書き換え・削除・差し込みを検証で検出する追記型ログ（SQLite）。更新・削除禁止と連番の飛び検査のトリガー SQL 付き。外部保管のアンカー（seq とハッシュ）で、末尾の切り詰めや全行の作り直しも検出する。",
    tags: ["audit", "hash-chain", "tamper-evident", "append-only", "event-log"],
    aliases: [
      "監査証跡",
      "改ざん検知",
      "追記型ログ",
      "ブロックチェーン風",
      "イベントログ",
      "履歴",
      "証跡",
    ],
    runtime: "node",
    extra: ["canonicalJson"],
    caution:
      "DB 管理者がトリガーを外して全行を整合するよう作り直すと、DB の中だけでは見抜けない。アンカー（GET で取れる最新の seq とハッシュ）を DB の外（別システム・別アカウントの WORM ストレージ・紙）に定期保管し、verifyChain に渡して照合すること。appendEvent は BEGIN IMMEDIATE のトランザクションの中で呼ぶ（採番の競合防止）。時刻はアプリが渡す。payload に個人情報を入れない（追記専用なので後から消せない。必要なら ID や分類だけにする）。テナントごとに独立したチェーン。",
  },
  {
    name: "ruleExpr",
    title: "3 値論理のルール式（未確定を合格に流さない判定カーネル）",
    group: "data",
    purpose:
      "ルールを JSON のデータで持ち、確定／未確定／欠損の 3 値論理（Kleene）で評価する。未確定は true/false に丸めず、理由として入力パスを返す。比較・整数演算・any/all/count/sum・辞書参照と、人が読める文字列化、ビルダー付き。",
    tags: [
      "rule-engine",
      "three-valued-logic",
      "deterministic",
      "kleene",
      "dsl",
    ],
    aliases: [
      "ルールエンジン",
      "監査ルール",
      "判定ロジック",
      "3値論理",
      "Kleene",
      "未確定",
      "決定論的",
      "検証エンジン",
    ],
    runtime: "universal",
    caution:
      "整数（円）だけを扱う。小数・安全でない整数は入力の検証で拒否しておくこと（評価中の型エラーは KernelError）。外部から来たルール JSON はそのまま評価せず、rulePackage の packageShapeIssues → lintPackage を通す。現在時刻・乱数・外部通信を式に持ち込まない（基準日や期限超過は入力として渡す）。「未確定」を“合格”にしたい例外は、式ではなく承認ワークフロー側で扱う。",
  },
  {
    name: "rulePackage",
    title: "ルールパッケージの管理（lint・署名・互換性判定・適用開始日）",
    group: "data",
    purpose:
      "ルール一式を版つきデータとして扱うための検査と管理: 形式検査、静的 lint（未知の演算・未束縛変数・スコープ違反）、ハッシュと HMAC 署名、意味変更と表示変更の判別、版上げ規則、基準日に有効な版の選択。",
    tags: ["rule-package", "versioning", "signature", "lint", "compatibility"],
    aliases: [
      "ルール管理",
      "ルールの版管理",
      "署名",
      "適用開始日",
      "互換性",
      "意味変更",
      "ルール定義書",
    ],
    runtime: "node",
    extra: ["canonicalJson", "ruleExpr"],
    caution:
      "署名鍵は DB・JWT 鍵とは別の値にして DB の外に保管する。実行のたびにハッシュと署名を検証し、不一致なら実行を中止する。登録済みの版は更新させない（DB トリガーで禁止する）。意味変更は過去の結果の解釈を変えるため、適用開始日を直前の版より後にする。lint は構文的な誤りだけを見る（ルールの意味の正しさは評価セットで確かめる）。",
  },
  {
    name: "envConfig",
    title: "環境変数の検証と型付き設定",
    group: "data",
    purpose:
      "起動時に環境変数を検証して型付きの設定にする。不足・不正をまとめて報告し秘密値は伏せる。",
    tags: ["env", "config", "validation"],
    aliases: ["環境変数", "設定管理", "起動時チェック"],
    caution:
      "process.env を既定の入力にしている。Workers など別環境では source 引数に env オブジェクトを渡す。",
  },
  // --- インフラ
  {
    name: "email",
    title: "メール送信の安全な土台（検証・テンプレート・Resend）",
    group: "infra",
    purpose:
      "アドレス検証、ヘッダーインジェクション対策、HTML エスケープ付きテンプレート、Resend API 送信。",
    tags: ["email", "resend", "template"],
    aliases: ["メール送信", "メール通知", "確認メール"],
    caution:
      "送信ドメインの SPF/DKIM/DMARC 設定が別途必要。実際の送信は検証用アドレスで確認すること。SES・SendGrid へは sendWithResend を参考に差し替える。",
  },
  {
    name: "cron",
    title: "cron 式のパースと次回実行時刻",
    group: "infra",
    purpose:
      "5 フィールド cron 式を解析し、次回実行時刻を計算する（曜日名・刻み・範囲対応）。",
    tags: ["cron", "schedule"],
    aliases: ["定期実行", "スケジュール", "バッチ"],
    caution:
      "タイムゾーンは実行環境のローカル時刻（utc:true で UTC 基準）。秒フィールドや @daily などの別名は未対応。夏時間の境界は存在しない時刻をスキップする。",
  },
  {
    name: "jobQueue",
    title: "インメモリジョブキュー（並列数・再試行・停止）",
    group: "infra",
    purpose:
      "同時実行数制限・指数バックオフ再試行・遅延実行・グレースフル停止を持つジョブキュー。",
    tags: ["queue", "retry", "concurrency"],
    aliases: [
      "非同期処理",
      "バックグラウンドジョブ",
      "ワーカー",
      "優先度つきキュー",
      "ジョブ 再実行",
      "ジョブキュー 優先度 再実行",
      "バックグラウンド処理 キュー",
      "タスクキュー 並列数",
    ],
    caution:
      "プロセス再起動でジョブは失われる。重要な処理（決済・通知の確実な送達）は DB／外部キュー（SQS・BullMQ 等）を使うこと。",
  },
  {
    name: "s3Presign",
    title: "S3 互換ストレージの署名付き URL（SigV4）",
    group: "infra",
    purpose:
      "SDK なしで S3 / R2 / MinIO の署名付き URL を生成する。AWS 公式の署名例と一致を確認済み。",
    tags: ["s3", "r2", "upload", "presign"],
    aliases: [
      "ファイルアップロード",
      "署名付きURL",
      "Cloudflare R2",
      "Azure Blob 代替",
    ],
    caution:
      "アップロード可能なサイズ・Content-Type の制限は署名付き URL だけでは強制できない（POST ポリシー等を検討）。キーはサーバーで生成する。R2/MinIO は実環境で接続確認すること。",
  },
  {
    name: "fileValidation",
    title: "アップロード検証とファイル名の無害化",
    group: "infra",
    purpose:
      "マジックバイトによる種別判定・サイズ上限・拡張子偽装検出と、安全なファイル名/保存キー生成。",
    tags: ["upload", "validation", "security"],
    aliases: [
      "マジックナンバー",
      "マジックバイト",
      "ファイルシグネチャ",
      "ファイルタイプ 判定",
      "MIME 偽装",
      "アップロード ファイル 検証",
      "ファイルアップロード",
      "拡張子チェック",
      "ファイル名サニタイズ",
    ],
    caution:
      "判定対象は主要な画像/PDF/ZIP/MP4。docx・xlsx は ZIP として判定されるため拡張子との整合は別途確認する。ウイルススキャンや画像の再エンコードは含まない。",
  },
  // --- 外部連携
  {
    name: "slack",
    title: "Slack 通知と Block Kit",
    group: "integration",
    purpose:
      "Incoming Webhook への通知送信（URL 検証付き）と Block Kit 部品、mrkdwn エスケープ。",
    tags: ["slack", "notification", "webhook"],
    aliases: ["Slack通知", "アラート通知", "Webhook送信"],
    caution:
      "Webhook URL は秘密情報として環境変数に置く。ユーザー入力は escapeSlack を通して埋め込む。",
  },
  {
    name: "lineBot",
    title: "LINE Bot（Webhook・返信・分割送信）",
    group: "integration",
    purpose:
      "LINE Messaging API の Webhook 受信イベント抽出、返信/プッシュ、UTF-16 の 5000 コード単位・5 件制限に合わせた分割。",
    tags: ["line", "bot", "messaging"],
    aliases: ["LINEボット", "LINE通知", "チャットボット"],
    extra: ["webhookSignature"],
    caution:
      "実際の LINE チャネルとの接続は未検証（API 仕様に基づき fetch モックで検証）。再送イベントは webhookEventId で重複排除すること。",
  },
  {
    name: "gasSheets",
    title: "Google Apps Script: シートの読み書きと Web API",
    group: "integration",
    purpose:
      "スプレッドシートをテーブルとして読み書きし、排他制御つき追記と doPost の簡易 Web API を提供する。",
    tags: ["gas", "spreadsheet", "google"],
    aliases: ["GAS", "スプレッドシート連携", "Apps Script"],
    ext: "js",
    tech: ["Google Apps Script"],
    caution:
      "GAS 環境の API はスタブで検証（実環境の実行は未確認）。Web アプリは「全員がアクセス可」で公開する場合、本文のトークン照合が唯一の認証になる点に注意。クォータに注意。",
  },
  {
    name: "scrape",
    title: "スクレイピング基盤（robots.txt・丁寧な取得・抽出）",
    group: "integration",
    purpose:
      "robots.txt の解釈、ホスト単位のレート制御付き取得、HTML のテキスト/リンク抽出。",
    tags: ["scraping", "crawler", "robots"],
    aliases: ["クローラー", "Webスクレイピング", "データ収集"],
    extra: ["safeUrl"],
    caution:
      "正規表現ベースの簡易抽出のため複雑な HTML には不向き（cheerio / Playwright を使う）。対象サイトの利用規約・著作権・個人情報の取扱いを必ず確認する。JavaScript 描画ページは取得できない。",
  },
  // --- 生成 AI
  {
    name: "claudeClient",
    title: "Claude API クライアント（再試行・タイムアウト）",
    group: "ai",
    purpose:
      "Claude Messages API を SDK なしで呼ぶ。429/5xx/529 の再試行（retry-after 対応）・タイムアウト・型付きエラー。",
    tags: ["claude", "anthropic", "llm", "api"],
    aliases: ["Claude API", "生成AI", "LLM呼び出し", "Anthropic"],
    caution:
      "API キーは必ずサーバー側で保持する（ブラウザへ渡さない）。モデル ID・API バージョンは公式ドキュメントで最新を確認する。公式 SDK が使える環境では SDK を優先してよい。",
  },
  {
    name: "sse",
    title: "SSE（Server-Sent Events）パーサー",
    group: "ai",
    purpose:
      "チャンク境界・CRLF・複数行 data に対応した SSE パーサーと、ReadableStream の非同期イテレーター。",
    tags: ["sse", "streaming", "parser"],
    aliases: ["ストリーミング", "Server-Sent Events", "EventSource"],
    caution: "再接続（Last-Event-ID）や retry フィールドの制御は含まない。",
  },
  {
    name: "claudeStream",
    title: "Claude ストリーミング応答（テキスト差分）",
    group: "ai",
    purpose:
      "Claude のストリーミング応答をテキスト差分の非同期イテレーターで受け取り、最後に usage と stop_reason を返す。",
    tags: ["claude", "streaming", "llm"],
    aliases: [
      "LLM ストリーミング 表示 途中 キャンセル",
      "ストリーミング 中断 AbortController",
      "SSE 生成 途中 停止",
      "ストリーミング応答",
      "チャットUI",
      "タイプライター表示",
    ],
    extra: ["claudeClient", "sse"],
    caution:
      "ストリーミング開始後のエラーは再試行されない（呼び出し側で扱う）。ツール利用ブロックの差分は未対応。",
  },
  {
    name: "toolLoop",
    title: "Claude ツール利用（function calling）ループ",
    group: "ai",
    purpose:
      "モデルの tool_use 要求を並列実行して結果を返し、最終回答が出るまで繰り返す。最大ターン数・エラー返却付き。",
    tags: ["claude", "tool-use", "agent", "function-calling"],
    aliases: ["エージェント", "ツール呼び出し", "AIエージェント"],
    extra: ["claudeClient"],
    caution:
      "副作用のあるツール（送信・削除・課金）は run の中で権限・上限確認を行うこと。ツール入力は信用せず検証する。",
  },
  {
    name: "structuredOutput",
    title: "LLM の構造化出力（JSON 抽出・検証・再生成）",
    group: "ai",
    purpose:
      "LLM 出力から JSON を取り出して JSON Schema 互換の検証を行い、不正なら誤りを伝えて再生成する。",
    tags: ["llm", "json", "schema", "validation"],
    aliases: [
      "LLM 出力 JSON スキーマ 検証 リトライ",
      "LLM JSON 出力 zod 検証 再生成",
      "AI 出力 構造化 型 保証",
      "JSON出力",
      "情報抽出",
      "分類",
      "AI出力検証",
    ],
    extra: ["claudeClient"],
    caution:
      "対応するスキーマ機能は主要なものに限る（oneOf/$ref 等は未対応）。ツール利用による強制 JSON 出力の方が堅牢な場合がある。",
  },
  {
    name: "promptTemplate",
    title: "プロンプト組み立てとインジェクション対策",
    group: "ai",
    purpose: "変数埋め込みと、信頼できない入力の区切り・閉じタグ偽装の無効化。",
    tags: ["prompt", "injection", "security"],
    aliases: [
      "プロンプト インジェクション 対策 入力 サニタイズ",
      "外部テキスト 指示 無効化 LLM",
      "プロンプト 攻撃 防御",
      "プロンプトインジェクション",
      "プロンプト作成",
      "テンプレート",
    ],
    caution:
      "プロンプトインジェクションの完全な防御ではない。ツールの権限最小化、出力検証、人手承認と併用すること。",
  },
  {
    name: "tokenBudget",
    title: "トークン概算と履歴トリミング",
    group: "ai",
    purpose: "トークン数の概算、会話履歴の予算内トリミング、長文の中央省略。",
    tags: ["token", "context", "llm"],
    aliases: ["トークン数", "コンテキスト長", "履歴削減"],
    caution:
      "概算は誤差が大きい。厳密な数が必要な場合は API の token counting を使うこと。",
  },
  {
    name: "chunkText",
    title: "RAG 用テキスト分割（日本語対応）",
    group: "ai",
    purpose:
      "段落・文末（。！？）を尊重し、上限文字数とオーバーラップを守るテキスト分割。",
    tags: ["rag", "chunk", "text"],
    aliases: ["チャンク分割", "テキスト分割", "文書分割", "埋め込み前処理"],
    caution:
      "文字数基準でありトークン数ではない。表・コード・見出し構造の保持は行わない（Markdown 見出し単位の分割等が必要な場合は前処理で行う）。",
  },
  {
    name: "vectorSearch",
    title: "ベクトル検索（コサイン類似度・MMR）",
    group: "ai",
    purpose:
      "インメモリのベクトルストア。コサイン類似度の Top-K、メタデータ絞り込み、MMR による多様化。",
    tags: ["vector", "embedding", "rag", "search"],
    aliases: ["埋め込み検索", "セマンティック検索", "類似検索"],
    caution:
      "全件走査のため数万件程度まで。大規模は pgvector / 専用 DB を使う。テナント分離には必ず filter を指定する。",
  },
  {
    name: "rag",
    title: "RAG 回答生成と引用検証",
    group: "ai",
    purpose:
      "資料つきプロンプトの構築と、回答中の引用番号の検証（grounded 判定）。検索・生成は注入式。",
    tags: ["rag", "citation", "llm"],
    aliases: ["検索拡張生成", "社内FAQ", "ドキュメント検索", "引用"],
    extra: ["promptTemplate", "claudeClient"],
    caution:
      "引用番号の存在確認のみで、回答内容の正しさは保証しない。重要な用途では人手確認・評価データでの測定を行う。",
  },
  {
    name: "llmCost",
    title: "LLM 費用計算と予算管理",
    group: "ai",
    purpose:
      "トークン使用量から費用を計算し、キー別・全体の予算超過を検知する。",
    tags: ["cost", "budget", "llm"],
    aliases: ["AI利用料", "コスト管理", "予算上限"],
    caution:
      "単価は変更されるため必ず最新の料金表を自分で設定する（固定値は持たない）。メモリ集計のため複数台構成では DB 等へ永続化する。 CostTracker はメモリ上の累計で、再起動や複数プロセスでは共有されない。ユーザー別・テナント別の上限を確実に守るなら、使用量を DB に記録して合計で判定する（computeCost だけを使う）。",
  },
  {
    name: "llmCache",
    title: "LLM 呼び出しキャッシュ",
    group: "ai",
    purpose:
      "リクエストの正規化ハッシュによる結果キャッシュと、同時実行の統合（TTL・LRU）。",
    tags: ["cache", "llm", "dedupe"],
    aliases: [
      "LLM キャッシュ セマンティック 類似",
      "同じ 質問 再利用 LLM 費用 削減",
      "プロンプト 結果 キャッシュ",
      "AIキャッシュ",
      "API節約",
    ],
    extra: ["claudeClient"],
    caution:
      "リクエストにテナント ID／ユーザー ID を含めて他者の回答を返さないこと。温度が高い生成や最新情報が必要な用途には不向き。",
  },
  {
    name: "piiMask",
    title: "個人情報マスキング（LLM 送信前）",
    group: "ai",
    purpose:
      "メール・電話・カード（Luhn）・マイナンバー（検査用数字）をプレースホルダーへ置換し、応答で復元する。",
    tags: ["pii", "privacy", "masking"],
    aliases: ["個人情報保護", "マスキング", "匿名化"],
    caution:
      "氏名・住所などの自由記述の個人情報は検出できない。機密性の高い情報はそもそも送らない設計を優先し、完全な匿名化の保証としては使わない。",
  },
  {
    name: "conversation",
    title: "会話履歴の正規化（Messages API 用）",
    group: "ai",
    purpose:
      "空メッセージ除去・同ロール結合・user 始まりに整え、API の 400 エラーを避ける。",
    tags: ["conversation", "messages", "llm"],
    aliases: ["チャット履歴", "会話履歴"],
    caution: "テキストのみ対象（画像やツールブロックを含む履歴は対象外）。",
  },
  {
    name: "llmEval",
    title: "LLM 評価ハーネス（品質退行の検知）",
    group: "ai",
    purpose:
      "テストケース×チェック関数を並列実行して合否と合格率を集計する。CI での品質ゲート用。",
    tags: ["eval", "test", "llm"],
    aliases: ["プロンプト評価", "AIテスト", "回帰テスト"],
    caution:
      "文字列ベースの簡易チェックのみ。意味的な正しさの評価（LLM-as-judge）は別途必要。",
  },
  // --- 追加: 外部サービス連携
  {
    name: "chatwork",
    title: "Chatwork 通知（タグ無効化・Webhook 署名検証）",
    group: "integration",
    purpose:
      "Chatwork API v2 でルームへメッセージを送る。ユーザー入力中のタグ（[To:]等）の無効化、メンション・情報ブロック、Webhook 署名の検証。",
    tags: ["chatwork", "notification", "webhook"],
    aliases: ["Chatwork通知", "チャットワーク", "社内通知"],
    caution:
      "API トークンは環境変数で管理する。ユーザー入力は escapeChatwork を通して本文に入れる（[To:全員] による通知の乗っ取り防止）。実際の Chatwork への接続は未検証。",
  },
  {
    name: "kintoneApi",
    title: "kintone REST API（全件取得・一括登録/更新）",
    group: "integration",
    purpose:
      "カーソルによる全件取得、100 件ずつの一括登録/更新、revision 付き単件更新、{field:{value}} と単純オブジェクトの相互変換。",
    tags: ["kintone", "api", "saas"],
    aliases: ["kintone連携", "サイボウズ", "kintone", "レコード取得"],
    caution:
      "API トークンはアプリ単位で最小権限にする。一括登録は 100 件ごとのトランザクションで、途中のバッチ失敗時は前のバッチが登録済みになる。実際の kintone への接続は未検証。",
  },
  {
    name: "freeeApi",
    title: "freee API（トークン自動更新・全件取得）",
    group: "integration",
    purpose:
      "OAuth2 アクセストークンを 401 で自動更新（使い捨てのリフレッシュトークンの同時更新を 1 回に統合）、ページング全件取得、429 の再試行。",
    tags: ["freee", "accounting", "oauth"],
    aliases: [
      "freee連携",
      "会計ソフト連携",
      "マネーフォワード類似",
      "OAuth更新",
    ],
    caution:
      "リフレッシュトークンは更新のたびに新しくなるため saveTokens で必ず永続化する。API のエンドポイント・項目は freee の最新ドキュメントで確認すること。実接続は未検証。",
  },
  {
    name: "twilioSms",
    title: "Twilio SMS 送信（E.164 変換・分割数見積もり・署名検証）",
    group: "integration",
    purpose:
      "日本の電話番号の E.164 化、日本語(UCS-2)の分割数見積もり、上限つき SMS 送信、ステータスコールバックの署名検証。",
    tags: ["sms", "twilio", "notification"],
    aliases: ["SMS送信", "認証コード送信", "ショートメッセージ"],
    caution:
      "費用は分割数に比例する。maxSegments の既定は 3。送信元（番号／Messaging Service）の審査・日本の規制は利用先で確認する。実接続は未検証。",
  },
  {
    name: "googleApi",
    title: "Google API（サービスアカウント認証・Sheets・Calendar）",
    group: "integration",
    purpose:
      "サービスアカウントの JWT 署名→アクセストークン取得（キャッシュ・同時取得の統合）、googleapis.com 限定の呼び出し、Sheets/Calendar の補助。",
    tags: ["google", "sheets", "calendar", "service-account"],
    aliases: [
      "Googleスプレッドシート連携",
      "Googleカレンダー",
      "サービスアカウント",
    ],
    caution:
      "秘密鍵は環境変数／シークレットで管理する。対象のシートやカレンダーをサービスアカウントのメールに共有する必要がある。Sheets への書き込みは既定で RAW（数式の注入を防ぐ）。実接続は未検証。",
  },
  // --- 追加: 日本向け
  {
    name: "geo",
    title: "住所・位置情報（都道府県コード・住所正規化・距離計算）",
    group: "japan",
    purpose:
      "都道府県コード、住所先頭の都道府県分割、住所の表記ゆれ正規化、全国地方公共団体コードの検査数字、2 点間距離・半径内判定・近傍検索。",
    tags: ["address", "prefecture", "geo", "distance"],
    aliases: [
      "郵便番号 住所 正規化 都道府県",
      "住所 表記ゆれ 全角 半角 番地 ハイフン",
      "都道府県 コード 変換",
      "住所 文字列 から 都道府県 取り出し",
      "距離 緯度 経度 ハーバーサイン",
      "緯度経度 距離",
      "2 点間 距離",
      "都道府県",
      "住所正規化",
      "店舗検索",
      "配送エリア",
      "距離計算",
    ],
    caution:
      "距離は直線距離（ハーサイン）で経路距離ではない。住所の正規化は表記ゆれの吸収までで、住所の実在確認や緯度経度への変換（ジオコーディング）は行わない。",
  },
  // --- 追加: 認証・データ・基盤
  {
    name: "webauthn",
    title: "パスキー（WebAuthn）の登録・認証検証",
    group: "auth",
    purpose:
      "チャレンジ生成、登録レスポンスの検証（ES256/RS256 の公開鍵取り出し）、認証レスポンスの検証（署名・origin・rpId・signCount）。",
    tags: ["passkey", "webauthn", "fido2"],
    aliases: ["パスキー", "生体認証", "FIDO2", "パスワードレス"],
    caution:
      "attestation（認証器の証明）は検証しない。チャレンジは 1 回限りでサーバー側に保存し、signCount は認証のたびに更新する。ブラウザ側の navigator.credentials 呼び出しは別途実装が必要。実機の認証器での検証は未実施（ソフトウェア認証器で署名検証を確認）。",
  },
  {
    name: "magicLink",
    title: "マジックリンク（メールのログインリンク）",
    group: "auth",
    purpose:
      "推測不能なトークンの発行（保存はハッシュのみ）、有効期限、1 回限りの消費、メールとの紐付け、リダイレクト先の検証。",
    tags: ["magic-link", "passwordless", "email"],
    aliases: ["メールでログイン", "パスワードレス", "ログインリンク"],
    caution:
      "take は取得と削除を原子的に実装すること。メール送信側にレート制限を付け、アカウントの有無を応答で漏らさない。メールの先読みでリンクが消費されないよう、GET は確認画面にして POST で消費する構成を推奨。",
  },
  {
    name: "multiTenant",
    title: "マルチテナントのリポジトリ層と論理削除",
    group: "data",
    purpose:
      "tenantId を全クエリに強制、入力による tenantId 書き換えの拒否、他社データは not_found、論理削除（復元・完全削除）。PostgreSQL RLS の例付き。",
    tags: ["multi-tenant", "soft-delete", "repository"],
    aliases: [
      "テナント分離",
      "マルチテナント",
      "論理削除",
      "会社ごとのデータ分離",
    ],
    caution:
      "tenantId は認証情報から決め、リクエスト本文の値を使わない。アプリ層の強制に加え、DB の行レベルセキュリティでの二重防御を推奨。Adapter は利用先の DB に合わせて実装する。",
  },
  {
    name: "sqliteTenantAdapter",
    title: "multiTenant 用の SQLite アダプター（node:sqlite）",
    group: "data",
    purpose:
      "multiTenant の Adapter を node:sqlite で実装する。キーと列名の対応を宣言するだけで、テナント条件つきの検索・登録・更新・削除ができる（null 条件は IS NULL）。",
    tags: ["multi-tenant", "sqlite", "repository"],
    aliases: ["テナント分離 SQLite", "マルチテナント DB", "論理削除 SQLite"],
    extra: ["multiTenant"],
    runtime: "node",
    env: "動作環境: Node.js 22.13 以上（node:sqlite）。外部ライブラリ不要。",
    caution:
      "識別子（テーブル名・列名）は宣言した固定値のみ、値は常にプレースホルダー。複数の文を 1 つのトランザクションにする処理は await を挟めないため、transaction() の中で直接 SQL を書き、テナント条件を自分で付ける。",
  },
  {
    name: "geoJson",
    title: "GeoJSON の検証と空間計算（範囲・包含・長さ・面積）",
    group: "japan",
    purpose:
      "GeoJSON(RFC 7946)の座標・リング・頂点数の検証、bbox と半径の矩形、点が図形(穴あき・凹型)に含まれるか、点から図形までの距離、線の長さ、面積、重心、座標の丸め。",
    tags: ["geojson", "gis", "polygon", "bbox"],
    aliases: [
      "地図データ",
      "空間情報",
      "位置情報の検証",
      "範囲検索",
      "GIS",
      "ポリゴン判定",
    ],
    extra: ["geo"],
    caution:
      "座標は [経度, 緯度] の順。日付変更線をまたぐ図形と、数十 km を超える広域の面積・極付近は不向き(面積は重心まわりの正距円筒図法による近似)。DB の空間索引(PostGIS 等)が使えるなら重い判定は DB に任せ、ここは入力検証と小規模な判定に使う。",
  },
  {
    name: "stateMachine",
    title: "状態遷移の定義と検証（承認・受注・請求のフロー）",
    group: "data",
    purpose:
      "遷移表をデータで持ち、許可されない遷移・終了状態からの操作・ガード条件の不成立を理由つきで拒否する。定義の検査(到達不能・重複・行き止まり)と Mermaid 図の出力つき。",
    tags: ["state-machine", "workflow", "approval"],
    aliases: [
      "受注 引当 出荷 状態",
      "ステータス 遷移 管理",
      "ステータス管理",
      "承認フロー",
      "受注ステータス",
      "状態遷移図",
      "ワークフロー",
    ],
    caution:
      "遷移の可否を判定するだけで、状態の保存はしない。保存時は UPDATE ... WHERE status = 現在の状態 で競合（二重承認）を防ぎ、更新件数 0 を競合として扱う。ガードは副作用の無い関数にする。定義はテストで validate() を必ず確認する。",
  },
  {
    name: "safeUrl",
    title: "外部 URL への接続の安全確認（SSRF 対策・DNS 解決後の検査）",
    group: "infra",
    purpose:
      "利用者が指定した URL へサーバーから接続してよいかを判定する。IP リテラルの別表記・内部アドレス・メタデータ・https/ポート制限、DNS の解決結果の検査。",
    tags: ["ssrf", "url", "security"],
    aliases: ["SSRF", "内部アドレス遮断", "Webhook宛先の検査", "外部URL検証"],
    caution:
      "文字列の検査だけでは、公開名が内部 IP に解決される場合(DNS リバインディング)や、検査後に DNS が変わる場合は防げない。resolvesToPublic で解決後の IP を検査し、可能なら検査した IP へ直接接続する fetch を併用する。リダイレクトは自動で辿らない。",
  },
  {
    name: "webhookDelivery",
    title: "Webhook 配信（署名・再試行間隔・安全な宛先・結果の分類）",
    group: "integration",
    purpose:
      "顧客のサーバーへ署名つきで Webhook を送る。Stripe 互換の署名、https の公開アドレスのみ、リダイレクト非追従、タイムアウト、再試行する失敗としない失敗の分類、再試行の間隔(ゆらぎつき)。",
    tags: ["webhook", "delivery", "retry", "signature"],
    aliases: [
      "Webhook送信",
      "イベント通知",
      "マーチャント連携",
      "外部システム通知",
      "再送",
    ],
    extra: ["safeUrl"],
    caution:
      "配信状況の保存・定期実行・手動再送は呼び出し側で作る。受信側は x-webhook-id で重複を除く（同じイベントが複数回届く前提）。署名は再送のたびに作り直す。宛先の登録時と送信直前の両方で検査し、秘密鍵は顧客ごとに別の値にしてローテーションできるようにする。",
  },
  {
    name: "facetSearch",
    title: "絞り込み検索（複数選択・範囲・ファセット件数）の安全な条件組み立て",
    group: "data",
    purpose:
      "URL のクエリを項目定義で検証し、列名の許可リストとプレースホルダーだけで WHERE 句を作る。複数選択(IN)・範囲・真偽・キーワード、他の条件を保ったままの項目別件数（ファセット）と範囲の最小・最大。",
    tags: ["search", "facet", "filter", "sql"],
    aliases: [
      "絞り込み検索",
      "ファセット検索",
      "中古車検索",
      "商品検索",
      "検索条件",
      "件数つき絞り込み",
    ],
    extra: ["listQuery"],
    caution:
      "識別子（列名・テーブル名）は項目定義と呼び出し側の固定値だけを使い、値は常にプレースホルダー。キーワードは LIKE の部分一致で、数万件を超える全文検索には FTS（SQLite の FTS5 trigram など）や検索エンジンを使う。件数の集計は項目ごとに 1 回の SQL を流すため、項目数と対象件数に応じて索引を用意する。",
  },
  {
    name: "urlMatch",
    title: "URL パターンの照合（ポップアップ・広告の表示ページ指定）",
    group: "infra",
    purpose:
      "パスの区切りごとに比較する URL パターン（* は 1 区間、** は任意の深さ、ホスト指定、クエリ無視）。正規表現に変換しないので ReDoS を起こさない。",
    tags: ["url", "pattern", "glob", "targeting"],
    aliases: [
      "表示ページ指定",
      "URL条件",
      "ワイルドカード",
      "ポップアップ条件",
      "パスマッチ",
    ],
    caution:
      "一致するかの判定のみ。パターンは保存前に compilePattern で検証する（不正なパターンは例外）。パスの大文字小文字は区別し、ホストは区別しない。クエリやフラグメントの条件指定はできない。",
  },
  {
    name: "frequencyCap",
    title: "表示頻度の上限（ポップアップ・バナーを出し過ぎない）",
    group: "data",
    purpose:
      "過去の表示時刻から、いま表示してよいかと次に出せる時刻を返す。毎回・生涯 1 回・一定期間あける・期間内に N 回まで・訪問ごとに N 回まで。履歴の剪定つき。",
    tags: ["frequency-cap", "popup", "banner", "marketing"],
    aliases: [
      "表示回数制限",
      "ポップアップ頻度",
      "フリークエンシーキャップ",
      "出し過ぎ防止",
    ],
    caution:
      "履歴の保存先（Cookie・端末の保存領域・DB）は呼び出し側で決める。端末の履歴は利用者が消せるため、厳密に守る必要がある通知はサーバー側で数える。未来の時刻の履歴は無視する。",
  },
  {
    name: "effectiveDated",
    title: "施行日つきの設定値（税率・保険料率・料金表の改正）",
    group: "data",
    purpose:
      "「この日から変わる」設定を版として持ち、日付からその日に有効な値を引く。定義の検査（昇順・重複・実在しない日付）、遡及の登録の制限、月の途中で変わる期間を版ごとの区間に分ける処理つき。",
    tags: ["tax", "rate", "versioning", "law-change"],
    aliases: [
      "税率改正",
      "施行日",
      "有効期間",
      "料率表",
      "履歴管理",
      "適用開始日",
    ],
    caution:
      "日付は暦の日付（YYYY-MM-DD）の文字列で扱い、時刻・時差は持たない（日本時間の日付に直してから渡す）。最初の施行日より前は「無し」を返し、0 や現行値では埋めない。保存先は呼び出し側で作り、版は追記専用にして、過去の計算には使った版の施行日（または内容のハッシュ）を残す。遡及の登録は既に確定した計算のやり直しを伴うので、差分の確認と承認を挟む。",
  },
  {
    name: "feedDiff",
    title: "取り込みデータの差分と異常検知（価格フィード・マスタ更新）",
    group: "data",
    purpose:
      "外部から取り込む価格表・マスタを前回と突き合わせ、追加・変更・削除に分類し、桁違い・急変・同じカテゴリ内の外れ値・重複キー・価格の欠損・ファイルの欠け（大量の削除）を検知する純粋関数。error は反映を止め、warning は人の確認で承認する運用向け。",
    tags: ["import", "diff", "anomaly", "price", "master-data"],
    aliases: [
      "価格取り込み",
      "相場データ",
      "仕入れ価格",
      "マスタ更新",
      "差分取り込み",
      "異常値検知",
      "価格フィード",
    ],
    caution:
      "外れ値は同じグループの価格（対数）の中央値と MAD からの離れ具合で判定するため、グループの件数が少ない（既定 5 件未満）と行わない。しきい値（急変 30%、外れ値 3.5、削除 20%）は取り扱う商品に合わせて調整する。指摘は新規・変更された行だけに出し、承認済みの据え置き価格は繰り返し指摘しない。DB への反映・承認の記録・同じファイルの二重取り込みの防止は呼び出し側で行う。",
  },
  {
    name: "slaClock",
    title: "営業時間で進む SLA の時計（問い合わせの応答・解決期限）",
    group: "japan",
    purpose:
      "日本時間の営業日・営業時間（昼休み・祝日を除く）だけ進む時計。期限の計算、経過した営業時間の計算、お客様の返信待ちなどで止める区間の除外を行う純粋関数。",
    tags: ["sla", "business-hours", "support", "deadline"],
    aliases: [
      "納期 回答 計算 営業日",
      "営業時間 期限 計算",
      "チケット エスカレーション",
      "SLA",
      "営業時間",
      "応答期限",
      "問い合わせ管理",
      "ヘルプデスク",
      "サポート期限",
      "営業日計算",
    ],
    extra: ["jpHolidays"],
    caution:
      "日本時間（+9、夏時間なし）専用。営業時間は 1 日 1 区間（任意で昼休み 1 つ）。祝日は jpHolidays（2003〜2099 年）の営業日判定を使い、独自の休業日・年末年始は days で渡す。現在時刻は引数で渡す（テスト可能にするため）。停止区間（返信待ち）の保存と、期限超過の通知・エスカレーションは呼び出し側で行う。",
  },
  {
    name: "quizGrading",
    title:
      "確認テストの出題と採点（eラーニング・研修・抽選出題・部分点・再受験の制限）",
    group: "data",
    purpose:
      "受験 ID を種にした設問・選択肢の並べ替え（再読み込みしても同じ順）、問題バンクからの抽選、単一選択・複数選択（部分点つき）・記述（表記ゆれを無視）の採点、整数での合格判定、受験回数と再受験までの間隔の判定を行う純粋関数。",
    tags: ["quiz", "e-learning", "grading", "lms", "training"],
    aliases: [
      "eラーニング",
      "確認テスト",
      "小テスト",
      "採点",
      "研修",
      "受講管理",
      "LMS",
      "理解度テスト",
    ],
    caution:
      "並べ替えは再現用の擬似乱数で、暗号的な安全性は無い（答えの推測には使えないが、並びの予測は可能）。正解は buildAttempt の結果に含めないので、正解・採点はサーバー側だけで扱う。採点に使う設問の版（変更前後）は受験記録に残すこと。受験記録の保存と「受験中」を 1 件に限る一意制約は呼び出し側で作る。",
  },
  {
    name: "proration",
    title:
      "月額料金の日割りと解約予告（月極駐車場・賃貸・サブスクの月の途中の開始・解約）",
    group: "payment",
    purpose:
      "期間を月ごとに分け、端の月だけ月額を暦日数（または 30 日）で日割りし、丸ごとの月は月額にする。解約の申し出日と予告期間（n か月・n 日、月末解約）から最短の解約日を求め、希望日を検査する純粋関数。",
    tags: ["proration", "billing", "contract", "subscription", "parking"],
    aliases: [
      "日割り",
      "日割り計算",
      "月極駐車場",
      "賃料",
      "解約予告",
      "途中解約",
      "月額料金",
      "初月日割り",
    ],
    extra: ["money", "jpHolidays"],
    caution:
      "日割りの基準（暦日数か 30 日か、端数の丸め、開始日・解約日を含むか）は契約書に合わせて指定する（既定は暦日数・切り捨て・両端を含む）。丸めは月ごとに 1 回。日付は日本時間の暦の日付で渡す（toJstDate）。消費税・保証金・前払いの扱いは呼び出し側で決める。",
  },
  {
    name: "parkingFee",
    title:
      "時間貸し駐車場の料金計算（時間帯別単価・24 時間最大・お買い上げで無料時間）",
    group: "japan",
    purpose:
      "昼と夜の単価・単位時間、入庫から 24 時間ごとの最大料金、短時間の無料、お買い上げ金額や施設の利用による無料時間（入庫時刻から差し引く）を扱う駐車料金の計算。料金表の重なり・抜けの検査つき。",
    tags: ["parking", "fee", "tariff", "shopping-mall", "validation-ticket"],
    aliases: [
      "駐車料金",
      "駐車場",
      "駐車サービス",
      "駐車券",
      "買い物割引",
      "最大料金",
      "コインパーキング",
      "商業施設",
    ],
    caution:
      "日本時間（+9）で時間帯を判定する。単位時間は始まった時点の時間帯の単価で数える（出庫時刻で端数を切り上げる）。最大料金は入庫から 24 時間ごと（暦日ごとの最大料金・時間帯ごとの最大料金とは異なる）。無料時間は入庫時刻から差し引く方式で、出庫側から差し引く・料金から割り引く方式の施設は呼び出し側で変える。精算後の出庫猶予（精算から 15 分）・紛失時の料金・車両の種類別料金は含まない。",
  },
  {
    name: "schoolYear",
    title:
      "年度・クラス年齢・学年・満年齢（保育園・学校・習い事。4/1 生まれの早生まれに対応）",
    group: "japan",
    purpose:
      "4 月始まり（任意の開始月）の年度、普段の満年齢と法律上の年齢（誕生日の前日に増える）、保育園の 0〜5 歳児クラス（年度初日時点の年齢）、小学・中学・高校の学年を求める純粋関数。",
    tags: ["fiscal-year", "age", "school", "nursery", "birthday"],
    aliases: [
      "学年 判定",
      "うるう年 誕生日 判定",
      "年齢 制限 判定",
      "年度",
      "学年",
      "クラス年齢",
      "早生まれ",
      "満年齢",
      "保育園",
      "幼稚園",
      "進級",
      "年齢計算",
    ],
    caution:
      "4/1 生まれは上の学年（早生まれ）、2/29 生まれは平年 2/28（法律上）・3/1（普段の満年齢）に年をとる。学年は生年月日からの推定で、留年・飛び級・就学猶予・海外からの転入は在籍の記録を正とする。年度の途中で生まれた子（classAge が -1）を 0 歳児クラスに入れるかは園の運用。日付は日本時間の暦の日付で渡す。",
  },
  {
    name: "stockAllocation",
    title:
      "在庫引当（WMS。賞味期限の早い順・納品期限 1/3 ルール・出荷先ごとの日付逆転防止）",
    group: "data",
    purpose:
      "出荷指示の明細ごとに引き当てるロットを決める純粋関数。FEFO（賞味期限順）/ FIFO（入荷順）、期限切れと納品期限に満たないロットの除外、同じ出荷先へ前回より古い賞味期限を出さない、1 ロットで足りるなら分けない、不足と除外理由の報告、ロケーションの自然順（ピッキングの巡回順）。",
    tags: ["wms", "inventory", "allocation", "fefo", "logistics"],
    aliases: [
      "在庫引当",
      "引当",
      "WMS",
      "倉庫管理",
      "先入れ先出し",
      "賞味期限",
      "1/3ルール",
      "ロット管理",
      "ピッキング",
      "物流",
    ],
    caution:
      "引当の計算だけを行う。在庫の数は「在庫 − 引当済み」を渡し、DB への引当の記録は同じトランザクション（BEGIN IMMEDIATE）で行って、同時の引当で在庫を超えないようにする。明細の順が優先順位になる（急ぎ・大口を先にするかは呼び出し側で並べる）。日付は日本時間の暦の日付。賞味期限が無い商品は FEFO でも最後に回る。前回出荷した賞味期限（日付の逆転防止）の記録は呼び出し側で持つ。",
  },
  {
    name: "workflowDag",
    title: "依存関係つき処理の実行管理（解析パイプライン・バッチ）",
    group: "data",
    purpose:
      "処理の定義（誰が誰を待つか）の検証（循環・未定義・重複）と、実行状態から「いま動かせる処理」「失敗時の再試行（待ち時間つき）と下流の見送り」「全体の状態」を求める純粋関数。",
    tags: ["workflow", "dag", "pipeline", "scheduler"],
    aliases: [
      "ワークフロー",
      "パイプライン",
      "ジョブ管理",
      "依存関係",
      "バッチ実行",
      "解析ジョブ",
    ],
    caution:
      "状態の保存と実際の実行（ワーカー・貸し出し・タイムアウト）は呼び出し側で作る。onFinished は running の処理にだけ通知を受け付ける（二重の完了通知を防ぐ）。同じ処理を複数のワーカーが取り合う場合は、DB の更新を「状態が pending のときだけ」の条件つきにする。貸し出しが切れた（ワーカーが落ちた）処理を失敗として通知するときは、処理自体の失敗とは別に数える（retries が 0 でも引き継げるよう、通知時だけ retries を引き上げる）。別の処理の貸し出し情報（期限・担当）は、状態が変わった処理以外には書き換えない。定義は 500 処理まで。",
  },
  {
    name: "labIds",
    title: "検査室の ID（プレートのウェル位置・検体 ID の検査桁）",
    group: "japan",
    purpose:
      "マイクロプレート（96/384 穴）のウェル位置の解釈・通し番号との相互変換と、検体 ID の検査文字（Luhn mod 36）の付与・検証。1 文字の誤り・隣り合う文字の入れ替えを登録前に見つける。",
    tags: ["laboratory", "plate", "barcode", "check-digit"],
    aliases: [
      "検体ID",
      "バーコード",
      "プレート",
      "ウェル",
      "チェックディジット",
      "遺伝子解析",
    ],
    caution:
      "検査文字は入力ミスの検出用で、ID の偽造防止や秘匿にはならない。ID の連番は採番側（欠番なしの採番など）で管理する。384 穴は 16 行 24 列（A〜P）。装置によってウェルの並び順（列順/行順）が異なるので、取り込む装置の仕様に合わせる。",
  },
  {
    name: "imageMeta",
    title: "画像の検査とメタデータ除去（EXIF/GPS）",
    group: "data",
    purpose:
      "JPEG/PNG/GIF/WebP の形式・サイズ判定、画素爆弾の拒否、EXIF の GPS 検出、JPEG/PNG のメタデータ除去（向きだけ残す）。",
    tags: ["image", "exif", "security", "upload"],
    aliases: ["画像アップロード", "EXIF削除", "位置情報削除", "画像サイズ判定"],
    caution:
      "デコード・リサイズは行わない（必要なら sharp 等を併用）。メタデータ除去は JPEG と PNG のみ。ファイルの安全性の最終判断（ウイルス検査等）は別途行う。",
  },
  {
    name: "wsClient",
    title: "自動再接続つき WebSocket クライアント",
    group: "infra",
    purpose:
      "指数バックオフ＋ジッターの再接続、送信キュー、ハートビート、再接続ごとの URL（トークン）再取得、致命的な切断コードで停止。",
    tags: ["websocket", "realtime", "reconnect"],
    aliases: ["リアルタイム通信", "チャット", "通知", "再接続"],
    env: "動作環境: ブラウザ / Node.js 22 以上（標準 WebSocket）。WebSocketImpl を渡せば他の実装も使える。外部ライブラリ不要。",
    caution:
      "サーバー側の購読状態は再接続で失われるため、onStatus の open で購読をやり直すこと。メッセージの欠落・順序・重複はプロトコル側（連番・再送）で設計する。",
  },
  // --- 追加: 生成 AI
  {
    name: "visionExtract",
    title: "画像・PDF からの構造化抽出（請求書・名刺・申込書）",
    group: "ai",
    purpose:
      "画像/PDF のマジックバイト判定とサイズ上限、書類内の指示に従わないシステムプロンプト、スキーマ検証と再依頼、業務検査（合計一致など）。",
    tags: ["vision", "ocr", "pdf", "extraction"],
    aliases: ["OCR", "請求書読み取り", "名刺読み取り", "書類AI", "PDF抽出"],
    extra: ["structuredOutput", "claudeClient"],
    caution:
      "読み取り結果はゼロ誤りではない。必ず人が確認できる画面を通す。個人情報を含む書類を送る場合は送信先のデータ取扱いを確認する。実際のモデル呼び出しは未検証（スタブで検証）。",
  },
  {
    name: "meetingNotes",
    title: "議事録の自動生成（要約・決定事項・ToDo）",
    group: "ai",
    purpose:
      "文字起こしを発言単位で分割し、部分ごとに抽出して統合。ToDo の重複除去と期限形式の検証、文字起こし内の指示への耐性。",
    tags: ["meeting", "summary", "action-items"],
    aliases: ["議事録", "会議要約", "文字起こし要約", "ToDo抽出"],
    extra: ["structuredOutput", "promptTemplate", "claudeClient"],
    caution:
      "音声の文字起こし自体は含まない（別サービスで作る）。担当者・期限の誤りがありうるため、参加者の確認後に共有する。相対期限は today を基準に解釈させる。",
  },
  {
    name: "mcpServerTemplate",
    title: "自作 MCP サーバーの最小テンプレート（stdio）",
    group: "ai",
    purpose:
      "JSON-RPC 2.0 の initialize/ping/tools/list/tools/call を実装し、引数をスキーマ検証、例外は isError で返す。stdio 待受つき。",
    tags: ["mcp", "agent", "tools", "json-rpc"],
    aliases: [
      "MCP サーバー 自作 ツール 公開",
      "MCP サーバー TypeScript 雛形",
      "Claude に ツール を 渡す サーバー",
      "stdio MCP 最小",
      "MCPサーバー",
      "ツールサーバー",
      "AIエージェント連携",
      "Claude Desktop連携",
    ],
    extra: ["structuredOutput"],
    env: "動作環境: Node.js 20 以上（serveStdio は process.stdin/stdout を使用）。createMcpServer 自体は Web 標準のみ。外部ライブラリ不要。",
    caution:
      "stdout はプロトコル専用でログは stderr へ。resources/prompts・認証付きの HTTP 接続が必要なら公式 SDK を使う。副作用のあるツールは run 内で権限確認を行う。",
  },
  {
    name: "agentMemory",
    title: "エージェントの記憶管理（履歴の要約圧縮・事実の選択）",
    group: "ai",
    purpose:
      "履歴が予算超過のとき古い部分を要約に置換、利用者ごとの事実を関連度・重要度・新しさで選んで system へ入れる。",
    tags: ["memory", "summary", "agent", "context"],
    aliases: ["会話の記憶", "長期記憶", "履歴要約", "パーソナライズ"],
    extra: ["tokenBudget", "conversation", "claudeClient"],
    caution:
      "記憶には個人情報が含まれるため、保存期間・削除要求・暗号化の方針を決める。要約は情報が落ちる。事実は参考情報として渡し、命令として扱わせない。",
  },
  {
    name: "promptInjectionGuard",
    title: "プロンプトインジェクションの検知と出力側の防御",
    group: "ai",
    purpose:
      "不可視文字の除去、指示上書きの兆候の採点、カナリアによる漏えい検知、出力中の外部送信リンク/画像の検査、危険ツールの実行前確認。",
    tags: ["injection", "security", "guardrail"],
    aliases: [
      "インジェクション対策",
      "AIセキュリティ",
      "出力検査",
      "ガードレール",
    ],
    caution:
      "検知は完全ではなく誤検知もある。ブロックの根拠にせず、権限の最小化（ツール・データ範囲）と併用する。区切りによる隔離は promptTemplate の wrapUntrusted を使う。",
  },
  {
    name: "arrears",
    title:
      "滞納の遅延損害金と入金の充当（管理費・会費・家賃・債権。民法の法定充当）",
    group: "data",
    purpose:
      "期限の翌日から入金日までの遅延損害金（年率・365日固定または暦の年ごと・猶予日数・端数処理を整数で計算）と、入金を古い債務から 費用→損害金→元本 の順に充当する純粋関数。持ち越した損害金を二重に数えない。",
    tags: ["滞納", "延滞", "遅延損害金", "充当", "管理費"],
    aliases: [
      "滞納",
      "延滞金",
      "遅延損害金",
      "延滞利息",
      "入金充当",
      "法定充当",
      "督促",
      "管理費",
      "修繕積立金",
      "会費",
      "家賃",
      "債権回収",
    ],
    caution:
      "金額は円の整数、日付は日本時間の暦の日付。民法の法定利率は 3%（3 年ごとに見直し）で、契約・規約の定めがあればそれを渡す。損害金に損害金は付けない。充当の順は民法 488〜489 条の標準（指定充当・相殺・時効にかかった債務は呼び出し側で除く）。部分入金のあとは after と feeFrom を保存して次回に渡すこと。",
  },
  {
    name: "receivables",
    title: "債権管理（年齢別の滞留集計と、消滅時効の完成日・更新・猶予）",
    group: "data",
    purpose:
      "期限からの経過日数で債権の残高を区分して集計し（エイジング）、民法の消滅時効（5 年・起算日の翌日・応当日の前日に満了）の完成日を、承認による更新・催告の 6 か月猶予・裁判上の請求と確定判決（10 年）を踏まえて求める純粋関数。",
    tags: ["債権", "時効", "エイジング", "売掛金", "回収"],
    aliases: [
      "売掛 年齢 分析 エイジング",
      "売掛金 年齢調べ",
      "督促 レター 段階",
      "債権管理",
      "売掛金",
      "未収金",
      "エイジング",
      "滞留",
      "消滅時効",
      "時効の更新",
      "時効の完成猶予",
      "催告",
      "債権回収",
      "貸倒",
    ],
    caution:
      "時効が完成しても債務者が援用して初めて債権が消える（この部品は完成しているかだけを返す）。通常の債権（5 年）以外の短期・特別の時効（不法行為、判決で確定した債権は 10 年など）は years と judgment で表すが、法務の確認を前提にする。一部の弁済を acknowledge として記録し忘れると更新を見落とす。協議を行う旨の合意による猶予・仮差押えなどは扱わない。",
  },
  {
    name: "quorumVote",
    title:
      "総会・組合の議決判定（定足数・頭数と議決権の両方の過半数／3/4／4/5）",
    group: "data",
    purpose:
      "総会の議案ごとに、出席（本人・委任状・書面）の定足数と、賛成の組合員数・議決権の割合を整数の分数で判定する。普通決議（出席の過半数）・特別決議（全員の 3/4 以上）・建替え決議（4/5）の規則つき。",
    tags: ["総会", "議決", "定足数", "組合", "議決権"],
    aliases: [
      "総会",
      "議決権",
      "定足数",
      "委任状",
      "議決権行使書",
      "普通決議",
      "特別決議",
      "過半数",
      "管理組合",
      "区分所有",
      "組合員",
      "採決",
    ],
    caution:
      "規約・法令で割合が違えば Rule を作って渡す（標準管理規約の例が ORDINARY/SPECIAL/REBUILD）。共有の住戸は 1 組合員として議決権を 1 つにまとめて渡す。議決権の数は整数（専有面積比などは整数に換算）。1 人 1 票でない議案（役員選任の累積など）や、代理人の資格（親族・他の組合員に限る等）の確認、議長の裁決権は扱わない。",
  },
  {
    name: "mediaAccess",
    title: "動画・電子書籍の視聴権利（購入・レンタル・見放題）と同時視聴の制限",
    group: "data",
    purpose:
      "購入（永続）・レンタル（購入から n 日、再生開始から m 時間）・見放題プラン（期間＋支払い失敗の猶予）・贈答/無料の権利から、いま見られるかを判定し、レンタルの初回再生を記録すべき権利を返す。1 アカウントの同時視聴数を、端末ごとの枠と心拍の期限で制限する純粋関数。",
    tags: ["視聴権利", "配信", "サブスク", "レンタル", "同時視聴"],
    aliases: [
      "視聴権利",
      "配信サイト",
      "動画配信",
      "電子書籍",
      "サブスクリプション",
      "見放題",
      "レンタル",
      "購入",
      "同時視聴",
      "同時接続",
      "視聴期限",
      "返金",
    ],
    caution:
      "時刻は ISO 8601（タイムゾーン付き）。レンタルの firstPlayAt は canPlay が返す startsRental の権利に、最初の再生の時点で保存すること（保存し忘れると 2 回目以降も 48 時間が始まらない）。同時視聴の枠は心拍（heartbeat）を ttl 内に送り続けることが前提で、サーバー側のセッション保存と排他（同一アカウントの同時リクエスト）は呼び出し側で行う。DRM・署名付き URL・地域制限・年齢制限は扱わない。",
  },
  {
    name: "scoreNorm",
    title:
      "得点の相対評価（偏差値・パーセンタイル順位・順位・スタナイン・段階評価）",
    group: "data",
    purpose:
      "得点の一覧から、偏差値（母標準偏差・標準偏差 0 は 50）・パーセンタイル順位（同点は半分）・競争順位・スタナイン（9 段階）・段階評価を計算する純粋関数。全員分をまとめて同じ結果で返す。",
    tags: ["偏差値", "パーセンタイル", "順位", "アセスメント", "評価"],
    aliases: [
      "偏差値",
      "スタナイン",
      "パーセンタイル",
      "順位",
      "相対評価",
      "アセスメント",
      "適性検査",
      "模試",
      "成績",
      "段階評価",
    ],
    caution:
      "偏差値は母集団の人数が少ないと不安定（isReliable は既定 30 人）。母集団（受検者全体・過去の標準化データ）の選び方は呼び出し側の責任で、個人の評価の唯一の根拠にしないこと。標準偏差は母標準偏差（模試・適性検査の慣行）で、不偏標準偏差が必要なら stats().sdSample を渡す。得点は有限の数のみ。",
  },
  {
    name: "reorderPlan",
    title:
      "発注点・安全在庫・発注量の計算（(s, S) 方式。サービスレベル・ロット・MOQ・最大在庫）",
    group: "data",
    purpose:
      "日次需要の平均・標準偏差とリードタイム・サービスレベルから、安全在庫・発注点・発注up-to水準を求め、在庫ポジション（手持ち+発注済み−欠品）に応じた発注量を、ロット単位・最小発注数・最大在庫を守って決める純粋関数。経済発注量（EOQ）とサービスレベルから z 値への変換つき。",
    tags: ["発注点", "安全在庫", "在庫", "補充", "サプライチェーン"],
    aliases: [
      "発注点",
      "安全在庫",
      "発注量",
      "在庫補充",
      "自動発注",
      "サービスレベル",
      "リードタイム",
      "MOQ",
      "ロット",
      "経済発注量",
      "サプライチェーン",
      "需要予測",
    ],
    caution:
      "需要は正規分布に従う前提の簡易な方式（間欠需要・季節変動・新商品・販促には別の予測が必要）。日次の需要は 0 の日も含め、当日の途中の分は入れずに前日までの日を渡す（途中の日を 0 として含めると平均が下がる）。リードタイムは暦の日数ではなく、発注から入荷までの営業日などを呼び出し側で日数に換算する。発注済みの未入荷を二重に数えないこと（onOrder に入れる）。結果は提案であり、承認・発注は人が行う想定。",
  },
  {
    name: "cvss",
    title:
      "脆弱性の深刻度 CVSS v3.1 基本評価値の計算（ベクター文字列の検証つき）",
    group: "data",
    purpose:
      "CVSS:3.1（3.0 も）のベクター文字列を検証して読み、仕様どおりの式と 3.1 の Roundup で基本評価値を求め、深刻度（None/Low/Medium/High/Critical）に分ける純粋関数。",
    tags: ["脆弱性", "cvss", "セキュリティ", "深刻度", "スコア"],
    aliases: [
      "脆弱性管理",
      "CVSS",
      "脆弱性スコア",
      "深刻度",
      "セキュリティ診断",
      "SBOM",
      "CVE",
      "リスク評価",
      "ベクター文字列",
    ],
    caution:
      "基本評価値のみ（時間的評価・環境評価は含まない。環境固有の優先度は資産の重要度・外部公開の有無と組み合わせて呼び出し側で決める）。v2 と v4.0 のベクターは式が違うため例外にする。ベンダー提供のスコアと食い違ったら、ベクターが同じか確認する（NVD は版ごとに複数のスコアを持つ）。深刻度の期限（SLA）は組織の方針で、この部品は決めない。",
  },
  {
    name: "reconcile",
    title: "突合（台帳と決済会社・銀行明細の照合）と合算入金の組み合わせ探し",
    group: "data",
    purpose:
      "自社の台帳と相手の明細を、キー（決済 ID など）で 1 対 1 に突合し、金額差（許容額つき）・片方だけ・同じキーの重複・同じ注文の件数の食い違い（二重請求の疑い）に分ける。キーが無いものは金額と日付で候補を探し、まとめて入金された金額に合う請求の組み合わせも求める純粋関数。",
    tags: ["突合", "消込", "照合", "決済", "入金"],
    aliases: [
      "在庫 棚卸 差異",
      "敷金 精算 突合",
      "突合",
      "入金消込",
      "消込",
      "決済照合",
      "精算",
      "二重請求",
      "銀行明細",
      "PSP",
      "合算入金",
      "差異",
      "照合",
    ],
    caution:
      "金額は整数（円）。手数料の扱い（総額で突合するか純額か）は呼び出し側で揃えて渡す。キーの重複は「どれを採るか」を決めず報告するだけ。fuzzy は金額と日付だけの推測なので、確定は人が確認する。組み合わせ探しは 24 件まで（先に取引先・期間で絞る）で、複数見つかったら ambiguous として人が選ぶ。",
  },
  {
    name: "dutyRoster",
    title:
      "勤務割の制約チェック（勤務間インターバル・連続勤務・期間ごとの上限・深夜の回数・休日の確保）",
    group: "data",
    purpose:
      "割り当てた勤務（シフト・乗務・当直）の一覧に対し、重なり・勤務間インターバル・1 勤務の長さ・連続勤務日数・直近 n 日の勤務時間・深夜勤務の回数・休日の確保を調べて違反を返し、割り当てを足したときに新しく出る違反だけを返す純粋関数。日本時間の暦の日で数え、日をまたぐ勤務は両方の日に数える。",
    tags: ["勤務割", "シフト", "乗務", "勤務間インターバル", "労務"],
    aliases: [
      "シフト 作成 希望 調整",
      "シフト 自動割り当て 制約",
      "勤務割",
      "シフト",
      "シフト管理",
      "乗員",
      "乗務割",
      "勤務間インターバル",
      "連続勤務",
      "休日",
      "当直",
      "交代制",
      "労務管理",
    ],
    caution:
      "上限の数値（11 時間・6 日・28 日 100 時間など）は法令・労使協定・社内基準で決まるもので、この部品は持たない（渡された規則を機械的に調べるだけ）。航空・医療・運送などの法定の乗務時間基準は所管の最新の規定で確認すること。日をまたぐ勤務の日付は開始・終了の両方の日に数える。祝日・所定休日・変形労働時間制の細かな判定は含めない。",
  },
  {
    name: "wageShare",
    title:
      "工賃・分配金の按分（作業時間に比例・最低額の保証・支払い単位・平均工賃月額）",
    group: "data",
    purpose:
      "分配する総額を作業時間に比例して、合計がちょうど一致するように分け（最大剰余法）、最低額（就労継続支援 B 型の最低工賃月額など）に満たない人を最低額に引き上げて他から比例で減らし、プールが足りなければ不足額を返す純粋関数。支払い単位の端数の繰り越しと、平均工賃月額の計算つき。",
    tags: ["工賃", "按分", "分配", "就労支援", "福祉"],
    aliases: [
      "工賃",
      "工賃計算",
      "就労継続支援",
      "B型",
      "按分",
      "分配金",
      "最低工賃",
      "歩合",
      "出資配当",
      "平均工賃月額",
    ],
    caution:
      "最低額・支払い単位・平均工賃月額の定義は制度・通知・規約で決まる（年度で変わる）ため、数値と式は利用先で確認する。作業時間が 0 の人には配らず最低額も対象外。プールが足りないときの補填（事業所の持ち出しなど）は呼び出し側で決める。金額・時間は整数のみ（大きな金額でも合計が一致するよう整数で計算する）。",
  },
  {
    name: "amortization",
    title:
      "分割払い・ローン・リボ払いの返済予定表（元利均等・元金均等・残価・定額リボ・実質年率）",
    group: "data",
    purpose:
      "借入額・年率・回数から、元利均等／元金均等の返済予定表（最終回で端数を調整して残高を 0 に）、残価据置、定額リボ（手数料は残高にかかる）、実質年率（月ごとの内部収益率 × 12）を整数で計算する純粋関数。",
    tags: ["返済", "分割払い", "リボ", "ローン", "割賦"],
    aliases: [
      "住宅 ローン 返済 シミュレーション",
      "ローン 返済額 計算",
      "返済予定表",
      "分割払い",
      "リボ払い",
      "割賦",
      "ローン",
      "元利均等",
      "元金均等",
      "残価",
      "実質年率",
      "クレジットカード",
      "リース",
    ],
    caution:
      "月払いで利息は月利（年率 ÷ 12）を 1 回ごとに整数へ端数処理する簡易な方式。日割りの利息・ボーナス併用・変動金利・繰上返済後の再計算は含まない。割賦販売法・貸金業法の上限金利や表示の規則は利用先で確認する。定額リボは支払額が手数料以下だと終わらないため例外にする。",
  },
  {
    name: "insuranceRating",
    title:
      "損害保険の保険料まわり（解約返戻金の短期料率・ノンフリート等級・係数の掛け合わせ）",
    group: "data",
    purpose:
      "1 年契約を途中で解約するときの短期料率による返戻金（経過の月数は端数切り上げ）、ノンフリート等級（1〜20）の更新（無事故 +1・3 等級ダウン −3・1 等級ダウン −1・ノーカウントは据え置き）、基準保険料に係数を掛けて最後に 1 回だけ端数処理する純粋関数。",
    tags: ["保険", "保険料", "短期料率", "等級", "解約返戻"],
    aliases: [
      "自動車保険",
      "損害保険",
      "保険料",
      "短期料率",
      "解約返戻金",
      "ノンフリート等級",
      "等級",
      "係数",
      "Guidewire",
      "満期",
    ],
    caution:
      "短期料率の表と等級ごとの割引率は保険会社の約款・届出料率で決まる。既定の表は一般的な例なので、必ず約款で確認して差し替える。事故有係数の適用期間・フリート契約・特約ごとの返戻・消費税は含めない。日付は日本時間の暦の日付。",
  },
  {
    name: "timetable",
    title: "時刻表の検索（25 時台の深夜便・平日/土曜/休日ダイヤ・終電）",
    group: "data",
    purpose:
      "24 時を超える時刻（25:30 など。運行日の続き）を分で持ち、いまの日時以降の発車を前日の運行日の続きも含めて近い順に返し、暦の日付と時刻で返す。運行日ごとのダイヤの種類を渡して、終電（最も遅い発車）も求める純粋関数。",
    tags: ["時刻表", "鉄道", "バス", "終電", "ダイヤ"],
    aliases: [
      "時刻表",
      "次の発車",
      "終電",
      "25時",
      "深夜便",
      "平日ダイヤ",
      "休日ダイヤ",
      "バス",
      "鉄道",
      "運行情報",
      "乗換案内",
    ],
    caution:
      "時刻は運行日の始まりからの分（0:00〜47:59）。ダイヤの種類（平日/土曜/休日/臨時）は dayType で呼び出し側が運行日ごとに決める（祝日・年末年始・臨時ダイヤを含む）。乗り換え・経路探索・遅延は扱わない。日付は日本時間の暦の日付。",
  },
  {
    name: "tieredPricing",
    title:
      "従量課金の料金計算（段階料金・全量料金・課金単位・基本料に含まれる量・頭打ち・プラン比較）",
    group: "data",
    purpose:
      "使用量から、段階ごとの単価（超過分だけ高くなる段階料金／到達した段階の単価を全量にかける全量料金）、課金単位（30 秒ごと・1MB 単位などへの切り上げ）、基本料に含まれる使用量、月額の上限（頭打ち）を整数の分数で計算し、過去の使用量で最も安いプランを選ぶ純粋関数。",
    tags: ["従量課金", "料金プラン", "通信", "段階料金", "課金"],
    aliases: [
      "水道 料金 口径 基本料金 従量",
      "ガス 料金 基本 従量 調整",
      "電気 水道 ガス 料金 計算",
      "数量 割引 段階 単価 ボリュームディスカウント",
      "数量割引",
      "まとめ買い 割引 階段",
      "従量課金",
      "段階料金",
      "料金プラン",
      "通信料金",
      "データ通信",
      "通話料",
      "電気料金",
      "API課金",
      "頭打ち",
      "プラン比較",
      "課金単位",
    ],
    caution:
      "単価は「per 単位あたり price 円」の整数の組で持ち（30 秒ごと 22 円は price: 22, per: 30。per を忘れると 1 秒 22 円になる）、段階を分数のまま足して最後に 1 回だけ端数処理する。税・割引・日割り・無料枠の繰り越しは含めない（日割りは proration と組み合わせる）。料金の表示義務や約款の端数処理（段階ごとに丸めるなど）が異なる場合は利用先に合わせる。",
  },
  {
    name: "budgetPacing",
    title:
      "予算ペーシング（日予算を時間帯の曲線にそって使う・配信の確率・硬い上限・期間予算の日割り）",
    group: "data",
    purpose:
      "日予算と時間帯ごとの配信量の重みから、いまの時刻までに使っているはずの額を求め、実績との比で使いすぎ／遅れ／順調を判定し、使いすぎなら配信の確率を絞る。日予算を超えない硬い上限と、期間全体の予算から今日使ってよい額の計算つきの純粋関数。",
    tags: ["広告", "予算", "ペーシング", "配信", "API"],
    aliases: [
      "広告配信",
      "予算消化",
      "ペーシング",
      "日予算",
      "配信制御",
      "予算超過",
      "入札",
      "キャンペーン",
      "インプレッション",
    ],
    caution:
      "金額は最小単位の整数。時刻は日本時間の 1 日の始まりからの分で渡す。配信量の重みは過去の実績から呼び出し側で作る。乱数（配信の確率）は呼び出し側が渡す（リクエスト ID のハッシュなら再現できる）。確率で絞るだけでは需要が予算よりずっと多いとき期待を先行し続けるので、withinPace の硬い門を併用する。精算の遅延や無効トラフィックによる戻しは扱わない。硬い上限は配信の判断の時点の消化額で見るため、並行する配信が多いと少し超えることがある（呼び出し側で排他する）。",
  },
  {
    name: "binPack",
    title:
      "積載計画（荷物を車両に振り分ける。重量と容積の両方・混載禁止・最も安い車両）",
    group: "data",
    purpose:
      "荷物の重量と容積の 2 つの制約を守り、大きい荷物から順に車両へ振り分け（First Fit Decreasing）、同時に積めない組み合わせを避け、各車両を荷物が入る最も安い車種に小さくする純粋関数。載らない荷物は理由つきで返し、結果は入力の順に左右されない。",
    tags: ["積載", "配車", "物流", "ビンパッキング", "車両"],
    aliases: [
      "積載計画",
      "配車",
      "積み付け",
      "混載",
      "車両選定",
      "運送",
      "物流",
      "ビンパッキング",
      "積載率",
      "荷物",
    ],
    caution:
      "厳密な最適解ではない近似（台数は最適の 11/9 倍以内の保証）。荷物の形（3 次元の積み付け）・積む順番（配送順）・軸重・温度帯は扱わない。重量・容積は整数（kg・リットルなど）で、容積は梱包後の値を渡す。同じ車両に積めない組み合わせは group と noMixWith で指定する。",
  },
  {
    name: "windowAgg",
    title:
      "イベントの時間窓集計（ログ・メトリクスの取り込み。ウォーターマーク・遅れ・重複）",
    group: "data",
    purpose:
      "イベント時刻で固定長の窓に集計し、遅れの許容からウォーターマークを進めて窓を確定する。確定済みの窓に届いた遅れすぎのイベントは別に返し、同じ id の重複は 1 回だけ数える。状態は JSON で保存してバッチをまたいで引き継げる純粋関数。",
    tags: ["ログ", "ストリーム", "集計", "ウォーターマーク", "取り込み"],
    aliases: [
      "ログ取り込み",
      "ストリーム処理",
      "時間窓",
      "タンブリングウィンドウ",
      "ウォーターマーク",
      "遅延データ",
      "重複排除",
      "メトリクス",
      "ETL",
      "Databricks",
    ],
    caution:
      "到着順で late の判定が変わる（バッチの区切りが違っても到着順が同じなら結果は同じ）。重複の判定は未確定の窓の中だけ（確定した窓のイベントは late になるので、再処理側でも id で冪等にすること）。窓は固定幅（スライディング・セッション窓は含まない）。窓の境界を日本時間の日・時にするときは offsetMs に +9 時間を渡す。時刻は ISO 8601（タイムゾーン付き）のみ。",
  },
  {
    name: "testStats",
    title:
      "テスト・評価の統計（合格率の信頼区間・pass@k・不安定なテストの分類・前後比較の検定）",
    group: "data",
    purpose:
      "合格率の Wilson 信頼区間、n 回中 c 回正解からの pass@k の不偏推定、同じテストの複数回の結果から安定／不安定の分類、同じ問題を前後 2 回評価した結果を McNemar の正確検定で比べて悪化・改善を判定する純粋関数。",
    tags: ["テスト", "評価", "LLM", "統計", "品質保証"],
    aliases: [
      "LLM評価",
      "品質保証",
      "テスト自動化",
      "pass@k",
      "信頼区間",
      "不安定なテスト",
      "フレーキー",
      "回帰検出",
      "McNemar",
      "AIテスト",
    ],
    caution:
      "評価の問題どうしは独立という前提。サンプル数が少ないと検定の検出力は低い（有意でない = 悪化していない、ではない）。pass@k の n は同じ問題を試した回数で、n < k は例外。LLM の出力の合否判定そのもの（ルール・LLM-judge）はこの部品の外。多数の問題・複数の指標を同時に検定するときは多重比較の補正（アルファの調整）を呼び出し側で行う。",
  },
  {
    name: "contentVersions",
    title:
      "版管理つきの公開予約（承認した版を日時指定で公開・非公開。差分と必須項目チェックつき）",
    group: "data",
    purpose:
      "商品情報・記事・規約などの版について、承認済みで公開日時が来ている版のうち最新のものをいまの公開版として求め、公開される期間の一覧と、予約の矛盾（同じ公開日時・非公開が先・公開の途切れ・承認されないまま過ぎた公開日時）、項目の差分、必須項目の入力状況を調べる純粋関数。",
    tags: ["公開予約", "版管理", "承認", "商品情報", "CMS"],
    aliases: [
      "公開予約",
      "予約公開",
      "版管理",
      "バージョン",
      "承認フロー",
      "商品情報",
      "CMS",
      "非公開",
      "差分",
      "必須項目",
    ],
    caution:
      "時刻は ISO 8601（タイムゾーン付き）で、[公開日時, 非公開日時) の半開区間。承認の権限・四つ目の目（作成者と承認者を分ける）・公開の実行（キャッシュの無効化）は呼び出し側の責任。公開日時が来ても承認されていない版は公開されない（validateSchedule に now を渡すと検出できる）。",
  },
  {
    name: "meetingSlots",
    title:
      "複数人の空き時間から会議・面接の候補枠を探す（バッファ・必須とオプション）",
    group: "data",
    purpose:
      "各人の空き時間帯（営業時間から予定を引いたもの）の共通部分から、所要時間と前後の余裕が入るキリのよい開始時刻を挙げる。必須の参加者は全員が空いている枠だけ、オプションの参加者は多く参加できる枠を優先する。営業時間から予定を引く関数つきの純粋関数。",
    tags: ["日程調整", "面接", "会議", "空き時間", "カレンダー"],
    aliases: [
      "日程調整",
      "面接日程",
      "会議室",
      "空き時間",
      "共通の空き",
      "カレンダー",
      "予定調整",
      "候補日",
      "面接官",
      "バッファ",
    ],
    caution:
      "空き時間は呼び出し側が区間として作って渡す（営業時間 − 既存の予定。祝日・休憩・移動時間も区間から引く）。時刻は ISO 8601（タイムゾーン付き）。区間は [開始, 終了)。候補の開始時刻は刻みの倍数にそろえる。仮予約（候補を出してから確定するまでの二重取り）は呼び出し側で排他する。会議室などの資源も 1 人として渡せる。",
  },
  {
    name: "rentalFee",
    title: "レンタル料金（課金日数・休日の除外・日額/週額/月額の最安・延滞料）",
    group: "data",
    purpose:
      "貸出日から返却日までの課金日数（日曜・祝日・年末年始などを除く）を数え、日額・週額・月額のうち最も安くなる組み合わせで料金を求め（半端な日数は週額・月額 1 つのほうが安ければそれにする）、予定の返却日を過ぎた分を日額の倍率で延滞料にする純粋関数。",
    tags: ["レンタル", "料金", "建材", "機材", "延滞"],
    aliases: [
      "レンタル料金",
      "建材レンタル",
      "機材レンタル",
      "日額",
      "週額",
      "月額",
      "延滞料",
      "課金日数",
      "休日除外",
      "貸出",
      "返却",
    ],
    caution:
      "週額・月額は「その課金日数分の料金」で、契約の定めに合わせて days と rate を渡す（週額 = 6 課金日など）。除く日は isExcluded で呼び出し側が決める（日曜・祝日・年末年始）。税・保証金・送料・破損/紛失の弁償は含めない。数量が複数の明細は、返却ごと・数量ごとに呼び出して合計する。",
  },
  {
    name: "pointLedger",
    title: "ポイントの付与・利用・失効・返品の戻し（ロットごとの有効期限）",
    group: "data",
    purpose:
      "付与ごと（ロット）に有効期限（付与から n か月後の月末など）を持ち、利用は期限の近いロットから先に使い、期限の翌日に失効させ、近く失効する額を日ごとに集計し、返品では元のロットがまだ有効なら元へ、失効済みなら新しい有効期限で戻す（または戻さない）純粋関数。",
    tags: ["ポイント", "会員", "有効期限", "失効", "ロット"],
    aliases: [
      "ポイント",
      "ポイントサービス",
      "会員プログラム",
      "有効期限",
      "失効",
      "先に期限が来るものから",
      "返品",
      "ロット",
      "残高",
      "ポイント付与",
    ],
    caution:
      "有効期限の日までは使え、翌日に失効する（日本時間の暦の日付）。残高は付与の日付から数える。失効の処理は dueToExpire/expireLots が冪等なので日次バッチで何度流しても同じ。ポイントの付与率・端数・利用の優先順位（現金より先か）・最低利用単位・失効の予告通知の方法は呼び出し側。ロットの保存と、利用・付与の排他は呼び出し側（同じ会員の同時利用でロットを二重に使わない）。",
  },
  {
    name: "bookkeeping",
    title: "記帳代行（明細から仕訳の候補・試算表・期間が重なる明細の重複除去）",
    group: "data",
    purpose:
      "銀行・カードの明細の摘要を正規化（半角カナ・法人格の略記など）してルールで勘定科目を決め、出金は借方=科目/貸方=預金、入金は借方=預金/貸方=科目の仕訳の候補を作り（当たらなければ仮払金・仮受金で要確認）、試算表で科目ごとの残高と貸借の一致を確かめ、取り込み期間が重なる明細の重複を残高や件数で除く純粋関数。",
    tags: ["記帳", "仕訳", "会計", "試算表", "明細"],
    aliases: [
      "記帳代行",
      "仕訳",
      "自動仕訳",
      "銀行明細",
      "試算表",
      "勘定科目",
      "摘要",
      "会計ソフト",
      "重複",
      "仮払金",
    ],
    caution:
      "消費税の内訳（税込から税額を出す）は jpTax と組み合わせる。ルールは顧問先ごとに持ち、仕訳の候補はあくまで候補（確定は人が確認）。借方/貸方は 1 対 1 の単純な仕訳のみ（複合仕訳・源泉徴収・預り金の分解は含めない）。残高の無い明細の重複除去は件数での突き合わせなので、期間の重ならない明細を取り込むのが前提。",
  },
  {
    name: "residencePeriod",
    title:
      "在留期間の管理（更新の申請の時期・特例期間・通算の上限・期限のアラート）",
    group: "data",
    purpose:
      "在留期限の確認、更新の申請ができる時期（満了日の 3 か月前から）、期限までに申請した場合の特例期間（満了日から 2 か月まで、処分があればその日まで）での就労の可否、通算の在留期間（年月日の和）と上限（特定技能 1 号の 5 年など）までの残り、期限が近い順のアラートを返す純粋関数。",
    tags: ["在留", "外国人材", "特定技能", "在留期限", "更新"],
    aliases: [
      "在留期間",
      "在留期限",
      "在留資格",
      "特定技能",
      "外国人材",
      "更新申請",
      "特例期間",
      "通算5年",
      "就労管理",
      "登録支援機関",
    ],
    caution:
      "制度（申請の時期・特例期間・上限の数え方）は在留資格や法改正で変わり、通算の数え方は近似（30 日で 1 か月）。個別の判断は出入国在留管理庁の案内か行政書士に確認すること。この部品は管理の補助で、在留資格の適否の判断はしない。在留カードの番号などの個人情報の保管・アクセス制御は呼び出し側。",
  },
  {
    name: "periodCompare",
    title:
      "期間の比較と集計（前年同曜日・前月同日・増減率・週/月/会計四半期・日報の未提出）",
    group: "data",
    purpose:
      "比較する日の対応づけ（前年同曜日=364 日前・前年同日・前月同日・前週。閏日と月末はそろえる）、増減と増減率（前が 0 なら率は null）、日次の値の週（月曜はじまり）・月・会計年度の四半期への集計、営業日のうち日報が提出されなかった日の検出をする純粋関数。",
    tags: ["日報", "ダッシュボード", "前年比", "集計", "会計年度"],
    aliases: [
      "日報",
      "ダッシュボード",
      "前年同曜日",
      "前年比",
      "前月比",
      "増減率",
      "週次集計",
      "月次集計",
      "会計年度",
      "四半期",
      "未提出",
    ],
    caution:
      "isBusinessDay などの日付判定は、Array#filter / map に関数を直接渡さず (d) => f(d) の形で渡す（第 2 引数に添字が入る）。比べるのは対応づけた日どうし（月の合計を前年と比べるときは、当月の各日の対応日の合計と比べると曜日の構成がそろう）。営業日の判定（祝日・休業日）は isBusinessDay で呼び出し側が渡す。会計年度は開始月から 3 か月ごとの四半期で、年度名は開始年。増減率は前の値の絶対値で割る（赤字の改善も正の率になる）。",
  },
  {
    name: "projectSchedule",
    title:
      "工程表の計算（稼働日の開始・終了・余裕日数・クリティカルパス・遅れの影響。建築現場・プロジェクト）",
    group: "data",
    purpose:
      "作業ごとの稼働日数と先行作業（終了後に開始・lag・着手不可日）から、休工日（雨天・祝日・安全点検）を除いた稼働日カレンダー上の開始日・終了日、余裕日数（フロート）、遅れるとプロジェクト全体が遅れる作業（クリティカルパス）、完了期限に対する超過を求め、ある作業が延びたときの全体への影響を返す純粋関数。",
    tags: ["工程表", "工程管理", "クリティカルパス", "建築", "ガント"],
    aliases: [
      "工程表",
      "工程管理",
      "クリティカルパス",
      "フロート",
      "余裕日数",
      "稼働日",
      "休工日",
      "雨天順延",
      "先行作業",
      "ガントチャート",
      "工期",
      "遅延",
    ],
    caution:
      "先行作業は「終了後に開始」(FS)のみ（開始どうし・終了どうしの関係や、作業の分割・資源の平準化は含めない）。稼働日の判定（土曜稼働・祝日・休工日）は isWorkday で呼び出し側が渡す（jpHolidays.isBusinessDay は (d) => … の形で包む）。期限を指定したとき、クリティカルは「余裕が最小の作業」で、余裕が残っていても印が付く。同じ職種（班）の作業の重なりは検出しない（呼び出し側で日付範囲の重なりを確かめる）。",
  },
  {
    name: "billSplit",
    title:
      "割り勘（人数割り・重みつき・料理ごとに食べた人で割る・端数の配り方・集金額の切り上げ）",
    group: "japan",
    purpose:
      "飲み会・飲食店の会計を、人数で均等に割る・3:2:1 のように重みをつけて割る・品目ごとに食べた人だけで割る。端数の 1 円は最大剰余法で配って合計が必ず一致し、品目ごとに配り先をずらして特定の人に偏らせない。集金額は 100 円単位などに切り上げ、余りは幹事の預かり、または幹事が差額を持って総額と一致させる。",
    tags: ["割り勘", "会計", "飲食店", "端数", "幹事"],
    aliases: [
      "割り勘",
      "飲み会",
      "会計",
      "傾斜",
      "幹事",
      "端数処理",
      "最大剰余法",
      "人数割り",
      "お会計",
      "個別会計",
      "別会計",
    ],
    caution:
      "金額は円の整数（税込の確定額）。税率別の税額の内訳が要るときは先に jpTax で請求の合計を出し、その総額を渡す（人ごとの税額は端数が合わないので出さない）。支払い手段・手数料・チップは含めない。人数は 1000 人まで。",
  },
  {
    name: "copayCap",
    title:
      "利用者負担の月額上限と上限額管理（障害福祉サービスの 1 割負担・世帯区分の上限・複数事業所の割り振り・単位×単価）",
    group: "japan",
    purpose:
      "単位数×地域区分の単価（小数 2 桁）で総費用を出し（端数切り捨て）、利用者負担を負担割合（既定 1 割）と世帯の区分ごとの月額上限の小さいほうにして、給付費（公費）と上限で減らした額を返す。複数の事業所を使う利用者は、事業所ごとの負担額の合計が上限を超える場合に、指定の順に上限の残りまで負担させる上限額管理の結果を返す純粋関数。",
    tags: ["福祉", "障害福祉", "利用者負担", "上限額管理", "国保連"],
    aliases: [
      "利用者負担",
      "上限額",
      "月額上限",
      "上限額管理",
      "障害福祉サービス",
      "給付費",
      "単位数",
      "地域区分",
      "1割負担",
      "受給者証",
      "国保連請求",
    ],
    caution:
      "月額上限の金額（CAP_BY_CATEGORY）は制度改正で変わる例なので、必ず最新の告示で確認する。サービス別の加算・減算、同一世帯の合算、高額障害福祉サービス費、食費などの実費は含めない。上限額管理の割り振りの順序は様式・制度の取り扱いに従い、order で渡す。請求の様式（国保連の CSV）や受給者証番号の保護（fieldCrypto など）は呼び出し側。",
  },
  {
    name: "recallSchedule",
    title:
      "リコール（定期検診）の管理（次回の目安日・案内の時期と状態・連絡の間隔と回数の上限。歯科医院・美容室・整備工場）",
    group: "japan",
    purpose:
      "前回の来院日から n か月後の目安日（月末は月末にそろえ、休診日なら次の診療日へ）、目安日と今日から状態（まだ・案内の時期・猶予内・過ぎた・失効）、案内を送ってよい日（案内の解禁・前回の連絡からの最低間隔・回数の上限・連絡拒否・来院済み・失効）を返す純粋関数。",
    tags: ["リコール", "定期検診", "歯科", "再来院", "予約"],
    aliases: [
      "リコール",
      "定期検診",
      "歯科医院",
      "次回来院",
      "再来店",
      "来院間隔",
      "案内",
      "連絡拒否",
      "休診日",
      "来院促進",
      "定期点検",
    ],
    caution:
      "休診日・祝日の判定は isOpen で呼び出し側が渡す（jpHolidays.isBusinessDay などは (d) => … の形で包む）。連絡の可否は法令・同意（オプトアウト）・患者ごとの希望に従い、ここでは回数と間隔の目安だけ。連絡文面・送信手段（LINE / SMS）・予約枠の確保は含めない。",
  },
  {
    name: "subscriptionCycle",
    title:
      "定期便の配送サイクル（毎週・毎月の出荷日・月末の補正・スキップと一時停止・変更の締切・回数に応じた割引）",
    group: "payment",
    purpose:
      "基準日から数える毎週・隔週・毎月の周期で k 回目の名目の日を決め（月末は月末にそろえつつ以降の日付をずらさない）、出荷できない日は次（または前）の出荷日へずらし、これからの予定をスキップ・一時停止つきで返し、変更（スキップ・内容変更）の締切（出荷の n 出荷日前）と、n 回目の注文の割引率（回数に応じて段階的）を求める純粋関数。",
    tags: ["定期便", "サブスク", "定期購入", "配送", "D2C"],
    aliases: [
      "定期便",
      "定期購入",
      "サブスクリプション",
      "次回出荷日",
      "スキップ",
      "一時停止",
      "変更締切",
      "回数割引",
      "隔週",
      "毎月配送",
      "D2C",
    ],
    caution:
      "出荷できない日（日曜・祝日・年末年始・臨時休業）は isShippable で呼び出し側が渡す（jpHolidays.isBusinessDay などは (d) => … の形で包む。土曜出荷の事業者は土曜を除かない）。課金（決済日・与信）、在庫の引当、請求書の発行は含めない。スキップは名目の日（scheduleDate の戻り値）で指定する。",
  },
  {
    name: "recurrence",
    title:
      "繰り返しの予定の展開（毎日・毎週・隔週・毎月の日付 / 第 n 曜日・終了と除外日・休業日の扱い）",
    group: "data",
    purpose:
      "毎日・毎週（曜日指定・隔週）・毎月（日付指定・第 n 曜日・最終曜日）の規則と、終了（until / count）、除外日、休業日の扱い（そのまま・飛ばす・翌営業日・前営業日）から、指定した期間に入る日付の一覧を返す純粋関数。会議室の定例予約・シフト・定期作業の展開に使う。",
    tags: ["繰り返し", "定例", "予約", "周期", "スケジュール"],
    aliases: [
      "繰り返し予約",
      "定例会議",
      "隔週",
      "毎月第2火曜",
      "最終金曜",
      "除外日",
      "休業日",
      "RRULE",
      "定期予定",
      "毎週",
      "recurrence",
    ],
    caution:
      "iCalendar の RRULE の一部だけ（毎日・毎週・毎月）で、年次・時刻・タイムゾーンは含めない（日付のみ）。count は規則が生む回数で数え、除外日・休業日の処理の前の数（iCalendar と同じ）。休業日の判定は isOff で呼び出し側が渡す。開始日から 3660 日を超える期間は展開しない。時間帯の重なり（二重予約）の判定は呼び出し側。",
  },
  {
    name: "inspectionCycle",
    title:
      "定期点検の周期管理（次回の期限・判定による周期の短縮・期限の状態・1 日あたりの上限での作業の平準化。橋・設備・車両）",
    group: "data",
    purpose:
      "前回の期限と実施日から次回の期限を求め（期限内・前倒しの許容内なら前回の期限から数えて周期をずらさず、遅れや早すぎなら実施日から。月末は月末にそろえる）、点検結果の判定（A・B・C・S）で周期を短縮し（C は半分、S は数日後に再点検）、期限までの日数と状態（余裕・近い・超過）を返し、期限の近い順に 1 日あたりの上限に収まるよう稼働日へ割り当てる（入りきらない分は超過として知らせる）純粋関数。",
    tags: ["点検", "定期点検", "保守", "期限管理", "インフラ"],
    aliases: [
      "車検 点検 期限 リマインド 走行距離",
      "車検 満了日 管理",
      "法定点検 次回 期限",
      "定期点検",
      "点検周期",
      "次回点検日",
      "法定点検",
      "橋梁点検",
      "設備保全",
      "期限超過",
      "平準化",
      "判定区分",
      "保全計画",
      "車検",
    ],
    caution:
      "周期・前倒しの許容・判定ごとの扱いは設備の種類と法令・点検要領で異なる例なので、対象ごとに確認する。稼働日の判定は isWorkday で呼び出し側が渡す（jpHolidays.isBusinessDay などは (d) => … の形で包む）。点検の実施内容・写真・報告書、担当者の割り当て（技能・移動）は含めない。planWork は期限の近い順の貪欲法で、最適化ではない。",
  },
  {
    name: "chargePlan",
    title:
      "EV 充電の計画（時間帯別料金で安い時間に充電・契約電力内での複数台の割り当て・すぐ充電した場合との費用比較）",
    group: "data",
    purpose:
      "夜間割引・ピークなど日本時間の時間帯別の料金表から、差し込みから出発までのスロット（既定 30 分）のうち単価の安い順（同じ単価なら早い順）に必要な電力量（電池への量 ÷ 充電効率 = 系統から買う量）を割り当てて費用を求め、間に合わない分を返し、すぐ最大出力で充電した場合の費用との差（節約額）を比べられる。拠点の契約電力（上限 kW）の中での複数台は出発の早い順に貪欲に割り当てる。",
    tags: ["EV", "充電", "電力料金", "時間帯別", "エネルギーマネジメント"],
    aliases: [
      "EV充電",
      "充電計画",
      "時間帯別料金",
      "夜間電力",
      "スマート充電",
      "契約電力",
      "デマンド",
      "電気料金",
      "V1G",
      "ピークシフト",
      "充電スケジュール",
    ],
    caution:
      "料金表は単純な時間帯別の単価のみ（基本料金・再エネ賦課金・燃料費調整・曜日や季節による違い・デマンド料金は含めない）。充電の出力は一定として扱い、電池の状態（SOC が高いと出力が落ちる）は考慮しない。複数台の割り当ては貪欲法で最適解ではない。実際の充電器の制御（OCPP など）や車両との通信は含めない。",
  },
  {
    name: "retentionPolicy",
    title:
      "個人データの保存期間と削除（種別ごとの保存期限・法定の保存義務・法的な保全・削除請求・請求の対応期限）",
    group: "japan",
    purpose:
      "決済・会員・問い合わせの個人データについて、種別ごとの規則（起点 = 作成日・解約日・最終利用日 + 年/月/日、期限後は削除か匿名化）から保存期限を求め、今日の時点で保存・削除・匿名化・法定保存のため残す、のどれにするかを返す。本人からの削除請求（法定の保存義務のある種別は期限まで残す）、法的な保全（訴訟・調査）中の保全、期限を過ぎた対象の一括処理（古い順・上限件数）、開示・削除の請求の対応期限（暦日または営業日）と状態を扱う純粋関数。",
    tags: ["個人情報", "保存期間", "削除請求", "匿名化", "データ保護"],
    aliases: [
      "退会 データ 削除 猶予",
      "アカウント 削除 猶予 期間",
      "データ エクスポート ダウンロード 申請",
      "保存期間",
      "個人情報の削除",
      "削除請求",
      "開示請求",
      "法定保存",
      "匿名化",
      "保持期間",
      "データ保持",
      "リーガルホールド",
      "GDPR",
      "個人情報保護法",
      "忘れられる権利",
    ],
    caution:
      "保存期間の年数・起点・法定の範囲は法令（会社法・法人税法・個人情報保護法など）と社内規程で決まる例なので、必ず法務に確認する。実際の削除・匿名化の実行（DB・バックアップ・ログ・外部委託先の削除）は呼び出し側で行い、バックアップの扱いも別に決める。本人確認、請求の受付窓口、第三者への提供の停止は含めない。",
  },
  {
    name: "dayPricing",
    title:
      "日別ランクの入場料金（繁忙日ほど高いカレンダー料金・年齢区分・前売割引・年間パスの利用できない日。テーマパーク・スキー場・水族館）",
    group: "japan",
    purpose:
      "来園日のランクを 個別の指定日 > 期間（春休み・年末年始など）> 祝日 > 土日 > 平日 の優先順位で決め、来園日時点の満年齢（誕生日の前日に年をとる）から年齢区分（幼児・小人・大人・シニア）を決め、ランク × 区分の料金表（税込）から前売割引（購入日から来園日までの日数に応じた割引率、割引後は 10 円未満切り捨て）を引いた金額を返し、年間パスが使えない日（指定したランクの日）かどうかを返す純粋関数。",
    tags: ["入場料金", "テーマパーク", "カレンダー料金", "前売", "年間パス"],
    aliases: [
      "カレンダー料金",
      "日別料金",
      "変動料金",
      "ダイナミックプライシング",
      "前売割引",
      "年間パス",
      "年齢区分",
      "繁忙期",
      "閑散期",
      "入園料",
      "大人小人",
    ],
    caution:
      "年齢区分は年齢のみ（小学生以下など学齢で分ける施設は schoolYear と組み合わせる）。2/29 生まれは平年は 3/1 を誕生日として数える。祝日の判定は isHoliday で呼び出し側が渡す。団体割引・クーポン・ポイント・消費税の内訳（総額表示の税込み価格から jpTax で算出）・入場枠の定員管理・返金は含めない。",
  },
  {
    name: "wxrParse",
    title:
      "WordPress の WXR（エクスポート XML）の読み取り（投稿・固定ページ・添付・用語・コメント・PHP のシリアライズ値のカスタムフィールド）",
    group: "integration",
    purpose:
      "WordPress の Tools → Export の XML（WXR）を、サイト情報・投稿者・用語（カテゴリ・タグ・独自タクソノミー）・投稿（投稿タイプ・ステータス・スラッグ・UTC の公開日・本文・添付 URL・用語・コメント）・カスタムフィールドの素のデータにする。PHP の serialize() 値（ACF のリピーターなど）は UTF-8 のバイト数どおりに展開し、壊れた値は文字列のまま警告に残して続ける。本文だけを差し替えた WXR の書き出し（rewriteWxrContent）もできる。移行前の監査・リダイレクトの生成・移行後の突き合わせの入力に使う。",
    tags: ["WordPress", "WXR", "移行", "XML", "PHP"],
    aliases: [
      "WordPress",
      "WXR",
      "エクスポート",
      "wp移行",
      "PHPシリアライズ",
      "ACF",
      "postmeta",
      "投稿の書き出し",
      "wp:post_name",
      "WordPress移行",
    ],
    caution:
      "外部入力として扱うため、DOCTYPE の実体宣言は拒否し、深さ・サイズに上限を設けている（300MB まで。それ以上は分割して書き出す）。XML 全体を文字列で持つので、巨大なファイルはメモリを使う。wp:post_date はサイトのタイムゾーンの文字列のまま（UTC は dateGmt）。CMS への取り込みそのものは行わない。",
  },
  {
    name: "wpRedirects",
    title:
      "WordPress 移行の旧 URL のリダイレクト（投稿・固定ページ・アーカイブ・添付・日本語パスの %エンコード・検査と出力・404 からの救済）",
    group: "integration",
    purpose:
      "WXR の各投稿の link（WordPress の正規 URL）を旧 URL とし、新しい URL へ向ける規則を作る。旧と新が同じなら作らず、日本語など非 ASCII のパスは大文字の %エンコード形とデコード形の両方を source にし、?p=123 などクエリ付きは別に返す。規則の検査（EmDash の制約・重複・自己リダイレクト・連鎖・ループ）、連鎖の整理、seed の redirects / Cloudflare の _redirects / CSV への出力、切り替え後の 404 ログからの追加候補の提案ができる。",
    tags: ["WordPress", "リダイレクト", "移行", "SEO", "EmDash"],
    aliases: [
      "301リダイレクト",
      "旧URL",
      "パーマリンク",
      "URL移行",
      "_redirects",
      "404",
      "リダイレクトマップ",
      "WordPress移行",
      "EmDash",
      "サイト移転",
    ],
    caution:
      "クエリ付きの旧 URL（?p=123、?page_id=45）はパスだけの規則にできないので queryRules として返す。ホスト側（Cloudflare の規則など）で扱う。旧サイトのドメインをそのまま使い続ける切り替えを想定しており、新旧でドメインが違う場合は規則の destination に新ドメインの絶対 URL が必要（EmDash の seed は同じサイト内のパスのみ）。ページ送り・日付アーカイブ・フィードの細部は含めない。",
  },
  {
    name: "wpContent",
    extra: ["wpRedirects"],
    title:
      "WordPress 本文の移行前処理（ショートコードの展開・本文内の旧サイト内部リンクの新パスへの書き換え。HTML / Portable Text）",
    group: "integration",
    purpose:
      '[name attr="v"]本文[/name] 形式のショートコードの検出と展開（caption・gallery・embed・audio・video を Gutenberg のブロックのマークアップにして、後段の変換器が画像・ギャラリー・埋め込みにできるようにする。未登録のものは残して名前と件数を返す。<pre>・<code> の中とエスケープ [[x]] は扱わない）。本文中の旧サイトの投稿へのリンク（パーマリンク・?p=123・?page_id=45・日本語パス）を新しいパスへ書き換える（HTML と Portable Text。メディアは数えるだけ、解決できないものは一覧にする）。',
    tags: [
      "WordPress",
      "ショートコード",
      "移行",
      "Portable Text",
      "内部リンク",
    ],
    aliases: [
      "ショートコード",
      "shortcode",
      "gallery",
      "caption",
      "内部リンク書き換え",
      "リンク切れ",
      "Gutenberg",
      "PortableText",
      "WordPress移行",
      "本文変換",
    ],
    caution:
      "HTML の厳密な解析はしない（a タグの href と <pre>・<code> の区切りだけ）。ショートコードの展開結果は Gutenberg のブロックのマークアップなので、変換先がそれを理解することが前提（EmDash の取り込みは Gutenberg を Portable Text に変換する）。gallery は全画像の URL が分かるときだけ展開する。フォームなどプラグイン由来のものは置き換え先を人が決める。",
  },
  {
    name: "wpSlugs",
    title:
      "WordPress のスラッグの整形（%エンコードされた日本語スラッグのデコード・NFC・不正な文字・空・コレクション内の重複）",
    group: "integration",
    purpose:
      "WXR の post_name（日本語は %e6%97%a5… のようにエンコードされている）をデコードして NFC に正規化し、URL として問題のある文字（空白・/ ? # % & = +）を - にし、ASCII の英大文字は小文字にする。空なら 種類-ID、同じコレクションで重複したら（階層のある固定ページは親のスラッグを先頭に付けて）サフィックスを付ける。変更の理由つきで全件の計画を返す。",
    tags: ["WordPress", "スラッグ", "日本語", "移行", "URL"],
    aliases: [
      "スラッグ",
      "post_name",
      "日本語URL",
      "パーマリンク",
      "%エンコード",
      "デコード",
      "NFC",
      "重複スラッグ",
      "WordPress移行",
      "slugify",
    ],
    caution:
      "移行先が日本語（非 ASCII）のスラッグを受け付けることが前提。長さの上限は 200 文字（コードポイント）。計画を実際の記事に反映する（content_update の slug など）のは呼び出し側。",
  },
  {
    name: "wpMigrationAudit",
    extra: ["wxrParse", "wpContent", "wpRedirects"],
    title:
      "WordPress 移行前の監査（ショートコード・ページビルダー・動的ブロック・カスタムフィールド・スラッグ・メディア・内部リンクと、移行先で落ちる点の一覧）",
    group: "integration",
    purpose:
      "WXR から、投稿タイプ × ステータスの件数、ショートコード（展開できる/できない）、ページビルダー（Elementor・Divi・WPBakery・Beaver・SiteOrigin）、サーバー側で描画する動的ブロックとプラグインのブロック、カスタムフィールド（ACF・SEO プラグイン・その他）、独自タクソノミー、%エンコードや重複や空のスラッグ、日付の問題、取り込めないメディアのホスト、本文内の旧サイトへのリンク、パスワード保護・メニュー・コメントを洗い出し、移行先の取り込みの既知の挙動（公式ドキュメント・ソース）に照らした注意点を重大度・件数つきで返す。Markdown に出力できる。",
    tags: ["WordPress", "移行", "監査", "EmDash", "調査"],
    aliases: [
      "移行調査",
      "WordPress棚卸し",
      "ページビルダー",
      "Elementor",
      "ACF",
      "Yoast",
      "動的ブロック",
      "リスク一覧",
      "WordPress移行",
      "サイト診断",
    ],
    caution:
      "注意点の文言は移行先（EmDash）の取り込みの公開情報に基づく。実環境の挙動は変わりうるので、「可能性」とあるものは試験の取り込みで確認する。Gutenberg のブロックの判定はコメントの区切りのみ。SEO プラグイン・ページビルダーの網羅は主なものだけ。",
  },
  {
    name: "wpEmdashPatch",
    extra: ["wxrParse", "wpSlugs"],
    title:
      "WordPress から EmDash への取り込み後の補完（カスタムフィールド・SEO・公開日・分類・byline を content_update の形で組み立てる）",
    group: "integration",
    purpose:
      "WXR の投稿から、取り込み後の記事へ当てる更新内容（slug・data・publishedAt・seo・taxonomies・bylines）を組み立てる。カスタムフィールドは移行先のフィールドの型に合わせて変換（数値・真偽値・ACF の日付 Ymd・url の安全性・JSON・メディアの ID 解決）し、変換できないものは理由つきで返す。Yoast / Rank Math / All in One SEO のタイトル・説明・canonical・noindex を移行先の SEO に（%%title%% などは解決し、長さの上限に合わせる）。",
    tags: ["WordPress", "EmDash", "移行", "SEO", "カスタムフィールド"],
    aliases: [
      "content_update",
      "Yoast",
      "Rank Math",
      "ACF変換",
      "WXRで落ちる情報",
      "取り込み後の補完",
      "taxonomies",
      "byline",
      "publishedAt",
      "WordPress移行",
    ],
    caution:
      "更新 API は読み取り時の版（_rev）が必要なので、読み取りと呼び出しは呼び出し側。EmDash の実在のフィールドの型は schema から取得して fieldTypes に渡す。リッチテキストの本文はここでは扱わない（本文の変換は取り込み機能）。SEO のタイトル上限 200・説明上限 500 は EmDash の入力の制約。",
  },
  {
    name: "inventoryDiff",
    title:
      "移行元と移行先の突き合わせ（コレクション + スラッグの照合・足りない/余分・状態と日付の違い・重複。WordPress → EmDash のステータス対応）",
    group: "integration",
    purpose:
      "移行元（WXR など）と移行先（CMS の一覧）をコレクション + スラッグ（%エンコードのデコード・NFC・小文字で照合）で突き合わせ、足りない・余分・状態の違い・日付の違い（許容差つき。タイムゾーンの取り違えを検出）・移行先の重複・コレクションごとの件数を返す。WordPress のステータスが移行先で何になるか（publish→published、private・pending→draft、未来の future→scheduled）の対応も持つ。",
    tags: ["移行", "検証", "突き合わせ", "WordPress", "EmDash"],
    aliases: [
      "移行検証",
      "件数照合",
      "カットオーバー前確認",
      "差分",
      "スラッグ照合",
      "取り込み確認",
      "移行チェック",
      "WordPress移行",
    ],
    caution:
      "CMS 固有の取得（移行先の一覧の取得）は呼び出し側で行い、Entry の一覧にして渡す。本文の内容の一致（画像・リンク・書式）は見ない。件数・スラッグ・状態・日付だけ。",
  },
  {
    name: "oee",
    title:
      "設備総合効率（OEE）と停止ロスの分析（時間稼働率×性能稼働率×良品率・停止の区間の統合・ロス時間・パレート）",
    group: "data",
    purpose:
      "稼働計画から計画停止（昼休み・朝礼）を引いた負荷時間、重なる停止の区間を 1 つにまとめた停止時間（稼働計画の外は切り取る）、理想サイクルタイム・総生産数・良品数から、時間稼働率・性能稼働率・良品率・OEE と、停止・性能・不良のロス時間（分）の内訳を返す。性能稼働率が 1 を超えるデータの誤りは cap せず知らせる。停止の理由別のパレート（多い順・累積割合）も返す純粋関数。",
    tags: ["OEE", "製造", "設備稼働", "停止ロス", "パレート"],
    aliases: [
      "設備総合効率",
      "稼働率",
      "時間稼働率",
      "性能稼働率",
      "良品率",
      "段取り替え",
      "チョコ停",
      "パレート図",
      "工場DX",
      "ライン稼働",
    ],
    caution:
      "停止の分類（故障・段取り替え・チョコ停・材料待ち）と、どこまでを計画停止とするかは工場ごとの定義に合わせる。複数設備・複数品種の合算（ライン OEE）は、率を平均せず時間と個数の合計から求める（呼び出し側）。リアルタイムの設備データの取り込み（PLC・MQTT）は含めない。",
  },
  {
    name: "waitFree",
    title:
      "「待てば無料」の時間回復チケットと話ごとの閲覧権（回復・消費・次の回復時刻・先行無料・公開後の無料開放・レンタル期限）",
    group: "payment",
    purpose:
      "一定時間ごとに 1 枚回復して上限で止まるチケット（回復の途中経過・端数は使っても失われない）の回復・消費・次の回復時刻・足りないときの待ち時間と、電子コミックの話ごとの閲覧権（購入済み > チケット/レンタルの有効期間 > 先行無料の最初の N 話 > 公開から一定日数後の無料開放）の判定、読めないときの値段と無料になる時刻を返す純粋関数。",
    tags: ["待てば無料", "チケット", "電子コミック", "課金", "回復"],
    aliases: [
      "待てば無料",
      "時間回復",
      "チケット回復",
      "スタミナ",
      "エネルギー回復",
      "先行無料",
      "無料開放",
      "コイン",
      "レンタル",
      "ウェブトゥーン",
    ],
    caution:
      "時刻はミリ秒（UTC）。コインの残高・購入の記録・決済は含まない（pointLedger などと組み合わせる）。チケットを消費して閲覧権を作る処理は、残高と同様に呼び出し側でトランザクションにして二重消費を防ぐ。サーバーの時刻だけを信用する（端末の時刻は使わない）。",
  },
  {
    name: "trackEvents",
    title:
      "位置情報の軌跡からのイベント抽出（GPS の跳びの除去・停止と移動の区切り・ゾーンへの入出域と滞在・到着の見積り。船舶・車両）",
    group: "data",
    purpose:
      "位置情報（時刻・緯度経度）の列を時刻順に並べて重複と現実的でない速度の跳びを除き（除いた点と理由を返す）、速度が低い状態が一定時間続いたら停止・それ以外を移動に区切り、円のゾーンへの入域・出域・滞在時間を出域半径によるヒステリシス（境界の揺れで出入りを繰り返さない）と途切れ（gap）の扱いつきで求め、直近の平均速度から到着までの分を見積もる純粋関数。2 点間の距離と速度（ノット）も返す。",
    tags: ["位置情報", "GPS", "船舶", "ジオフェンス", "軌跡"],
    aliases: [
      "AIS",
      "入港",
      "出港",
      "滞在時間",
      "ジオフェンス",
      "停泊",
      "ETA",
      "到着予測",
      "GPSノイズ",
      "航跡",
      "車両追跡",
      "dwell",
    ],
    caution:
      "地球を半径 6371 km の球とみなす（短距離の目安）。航路・陸地・潮汐は考えず、距離は直線。円のゾーンのみ（多角形は geoJson などと組み合わせる）。速度が欠けた点は距離と時間から求める。測位の頻度が低いと入域・停止の時刻は最大で測位の間隔だけずれる。",
  },
  {
    name: "harmonicMix",
    title:
      "DJ のハーモニックミキシング（Camelot キー・テンポ合わせ・曲のつなぎの相性・セットの並べ替え）",
    group: "data",
    purpose:
      "曲のキー（Am・F#m・Db・A minor・8A など）を Camelot ホイールへ正規化し、2 曲のキーの関係（同じ・隣・平行調・エナジーブースト・斜め・+7）と相性、曲 B を曲 A のテンポに合わせるのに必要なピッチ変更（倍テンポ・半テンポも考慮）、ピッチを動かしたときのキーの変化、キーとテンポとエナジーの差を合わせた 0〜1 の相性スコア、最初の曲から相性の良い曲を順に並べるセットの作成を行う純粋関数。",
    tags: ["DJ", "音楽", "Camelot", "BPM", "ハーモニックミキシング"],
    aliases: [
      "ハーモニックミキシング",
      "キー相性",
      "Camelot Wheel",
      "BPM合わせ",
      "ピッチ",
      "セット作成",
      "DJアプリ",
      "Open Key",
      "選曲",
      "曲のつなぎ",
    ],
    caution:
      "Camelot のキーの対応は一般的な表記（C=8B, Am=8A）。相性の重み（キー 0.6・テンポ 0.4）や点数は目安で、好みや曲の構成（ブレイク・ボーカル）は考慮しない。並べ替えは貪欲法で最適ではない。音源からのキー・BPM の解析は含まない（解析済みの値を渡す）。",
  },
  {
    name: "emissions",
    title:
      "温室効果ガス（GHG）排出量の算定（Scope 1・2・3・燃料の温対法の算定式・ロケーション/マーケット基準・原単位・削減目標・入力漏れ）",
    group: "japan",
    purpose:
      "活動量×排出係数（単位の換算つき）、燃料の使用量×単位発熱量×炭素排出係数×44/12（温対法の算定式）、購入電力のロケーション基準とマーケット基準（証書などで減らした分）、スコープ・カテゴリ・月・年ごとの集計と割合、原単位（排出量÷売上・床面積など）、基準年からの削減目標に対する進み具合（直線の道筋に追いついているか）、月ごとの入力の漏れの検出を行う純粋関数。",
    tags: ["GHG", "カーボン", "排出量", "Scope", "サステナビリティ"],
    aliases: [
      "CO2排出量",
      "Scope1",
      "Scope2",
      "Scope3",
      "温対法",
      "SHK",
      "排出係数",
      "脱炭素",
      "カーボンニュートラル",
      "非化石証書",
      "GHGプロトコル",
      "環境負荷",
    ],
    caution:
      "排出係数・単位発熱量・炭素排出係数は年度・事業者・燃料で変わるので、必ず出典つきで呼び出し側が渡す（この部品は値を持たない）。Scope 3 のカテゴリごとの算定方法（購入した製品、出張、通勤など）は活動量×係数の形に落とせるものだけ。第三者検証・開示の様式は含めない。",
  },
  {
    name: "channelMix",
    title:
      "広告・採用媒体の予算配分（収穫逓減の曲線の当てはめ・総予算の最適配分・上限下限・限界 CPA・現状との比較）",
    group: "data",
    purpose:
      "媒体ごとの過去の出稿額と成果（応募・コンバージョン）から 成果 = c × 出稿額^β の曲線を対数の最小二乗で当てはめ（点が少ない・幅が狭いときは β を既定値に固定する fallback で知らせる）、決まった総予算を媒体ごとの下限・上限のもとで成果が最大になるように割り振り（凹の曲線なので貪欲法で最適）、配分ごとの限界 CPA と、現状の配分に対する予測の増減（%）を返す純粋関数。",
    tags: ["広告", "採用", "予算配分", "CPA", "マーケティング"],
    aliases: [
      "予算最適化",
      "媒体配分",
      "採用媒体",
      "CPA",
      "限界CPA",
      "収穫逓減",
      "メディアミックス",
      "広告費配分",
      "Indeed",
      "採用広告",
    ],
    caution:
      "曲線は過去の傾向からの目安で、期間・季節・競合・求人の内容で変わる。点が少ない媒体は fallback なので、配分の変更幅を現状の ±数十% に絞るなどの安全策を呼び出し側で入れる（この部品は上限・下限を渡せる）。成果は応募数などの件数で、採用決定までの遅れ・質の違いは考慮しない。",
  },
  {
    name: "couponRules",
    title:
      "クーポンの利用条件・割引額・併用の判定（有効期間・曜日と時間帯・店舗・会員区分・初回のみ・回数上限・最適な組み合わせ。商業施設・小売）",
    group: "payment",
    purpose:
      "クーポンの使える条件（有効期間・日本時間の曜日と時間帯・対象の店舗・会員区分・初回購入のみ・買い上げ金額の下限・対象カテゴリ・1 人あたりと 1 日あたりの回数・全体の枚数）を全部調べて使えない理由をすべて返し、割引額（割合は端数切り捨てと上限額、定額は対象の小計まで）を計算し、使えるクーポンから併用ルール（同じ排他グループは 1 枚・単独専用）のもとで割引の合計が最大になる組み合わせを選ぶ純粋関数。",
    tags: ["クーポン", "割引", "商業施設", "小売", "アプリ"],
    aliases: [
      "クーポン配布",
      "利用条件",
      "併用不可",
      "排他",
      "ランチタイム",
      "初回限定",
      "会員限定",
      "利用回数",
      "割引計算",
      "ショッピングモール",
    ],
    caution:
      "金額は円（税込）の整数。割引の合計はカートの小計を超えないが、複数のクーポンの割引は元の対象の小計に対してそれぞれ計算する（割引後の金額にさらに割合をかけない）。回数・枚数の利用状況（usage）はクーポンごとに違うので、複数のクーポンを扱うときは関数（クーポン ID から取る）で渡す。利用回数・枚数の集計と、同時利用の二重消費を防ぐ排他制御は呼び出し側（DB のトランザクション）で行う。候補が多いときは割引の大きい 12 枚から選ぶ。",
  },
  {
    name: "matchScore",
    title:
      "マッチングの相性スコアと候補の並べ替え（希望条件の適合度・必須条件・双方向の調和平均・活動の新しさ・多様性。婚活・採用・メンター）",
    group: "data",
    purpose:
      "自分の希望（一致・候補のいずれか・複数選択の重なり・範囲＋許容幅・目標値への近さ、重みと必須つき）に対して相手の属性がどれだけ合うかを 0〜1 で返し（合った条件・合わなかった条件つき。必須を満たさなければ候補から外す）、お互いの片方向のスコアの調和平均で双方向の相性を出し、最近活動している人を少し上げ、除外する ID・上位 N 件・同じ値（地域など）が上位に偏らない多様性の上限をかけて候補を並べる純粋関数。",
    tags: ["マッチング", "レコメンド", "相性", "婚活", "候補順位"],
    aliases: [
      "マッチングアプリ",
      "相性スコア",
      "レコメンド",
      "双方向",
      "希望条件",
      "必須条件",
      "多様性",
      "推薦",
      "婚活",
      "メンターマッチング",
    ],
    caution:
      "機械学習ではなく、条件から説明できるスコア。属性の取得・ブロックや既に評価した相手の除外の判断・安全対策（通報・本人確認）は呼び出し側。属性が公開してよい項目かどうか（応答に含めるもの）は呼び出し側で絞る。重みや活動の係数は目安で、運用の結果を見て調整する。",
  },
  {
    name: "taskMerge",
    title:
      "複数ツールのタスクの一元化（状態・優先度の正規化・別ツールの重複検出・期限の状態・優先度スコア。Jira・Asana・GitHub）",
    group: "data",
    purpose:
      "Jira・Asana・GitHub Issues・社内依頼などのタスクを共通の形（状態 open/in_progress/blocked/done、優先度 1〜4、期限、担当者）に正規化し（未知の値は既定にして警告に残す）、全角半角・記号・[ABC-12] のような ID を無視したタイトルの 2-gram の近さで別のツールにある重複を探してまとめる先（最初に作られたもの）を示し、期限の状態（超過・当日・3 日以内・先）と、優先度・期限・ブロックしている数・滞留からの並べ替え用スコアを返す純粋関数。",
    tags: ["タスク管理", "Jira", "Asana", "重複検出", "優先度"],
    aliases: [
      "タスク一元化",
      "課題管理",
      "チケット統合",
      "重複チケット",
      "期限管理",
      "優先度スコア",
      "タスクの正規化",
      "ステータスマッピング",
      "社内タスク",
      "バックログ",
    ],
    caution:
      "重複はタイトルの文字の近さだけで判定するため、機械的な候補の提示まで（まとめるのは人が確認する）。ツールごとの状態・優先度の対応表は呼び出し側が持つ。スコアの重みは目安で運用に合わせて調整する。ツール API からの取得・書き戻し（Webhook・OAuth）は含まない。",
  },
  {
    name: "aclInherit",
    title:
      "フォルダ階層のアクセス権の継承（許可・拒否・継承を切る・グループ・実効の権限と理由・通り道の祖先。文書管理・共有ドライブ）",
    group: "auth",
    purpose:
      "フォルダ・文書の木と各ノードの許可（view < edit < delete < manage）・拒否（その段階以上を禁止）から、利用者（本人とその所属グループ）の実効の権限を求める。子は親の権限を引き継ぎ（継承を切ったノードは自分の設定だけ）、許可は積み上がり、同じノードでは拒否が許可に勝ち、子の許可で親の拒否を上書きできる。どのノードのどの設定で決まったかの理由、権限のあるノードの一覧（権限がなくても権限のある子孫への通り道の祖先は traverseOnly で含める）、木の整合の検査（ループ・存在しない親・深さ）と、移動でループになるかの判定を返す純粋関数。",
    tags: ["アクセス権", "文書管理", "継承", "フォルダ", "権限"],
    aliases: [
      "ACL",
      "権限の継承",
      "フォルダ権限",
      "継承を切る",
      "共有ドライブ",
      "文書管理システム",
      "実効権限",
      "アクセス制御",
      "グループ権限",
      "NTFS",
    ],
    caution:
      "RBAC（ロールと権限）とは別の、ノードごとの許可・拒否の仕組み。principal（user:ID・group:名前）と所属グループの解決、権限の保存、管理者の特権は呼び出し側。見えないノードを 403 でなく 404 で返す（存在を漏らさない）かどうかも呼び出し側で決める。大量のノードは accessibleNodes で一括して求める（1 件ずつ呼ぶと毎回検査する）。",
  },
  {
    name: "invoiceDeduction",
    extra: ["invoiceNumber"],
    title:
      "仕入税額控除の判定（インボイス・少額特例・帳簿のみの特例・経過措置の割合を理由つきで）",
    group: "payment",
    purpose:
      "経費・仕入 1 件ごとに、取引日・税込金額・税率・登録番号・書類の保存・種類（公共交通機関・自動販売機・出張旅費・通勤手当・回収される入場券）から、消費税の控除の根拠（適格請求書・少額特例・帳簿のみ・経過措置・区分記載請求書・非課税・不可）と控除できる割合・税額を理由と必要な記載つきで返す。登録番号は取引日に有効かを registry 関数で確認（登録日・失効日の境界。まだ照会していない番号は undefined を返すと暫定の適格＋unverified になり、未登録の null と区別できる）。経過措置の割合は取引日で 80/70/50/30% の表から引き、集計では同じ割合の税額を合算してから切り捨て、控除対象外の税額（費用に含める分）も返す。",
    tags: [
      "インボイス",
      "消費税",
      "仕入税額控除",
      "経費精算",
      "少額特例",
      "経過措置",
    ],
    aliases: [
      "適格請求書",
      "2割特例",
      "少額特例",
      "80%控除",
      "免税事業者からの仕入れ",
      "3万円未満の公共交通機関",
      "控除対象外消費税",
      "仮払消費税",
      "帳簿のみの特例",
      "経費精算のインボイス",
    ],
    caution:
      "経過措置の割合表（70%・50%・30% への改正）と少額特例の期限は報道・解説に基づく既定値で、取引日・事業者の区分によって変わる。必ず国税庁の最新資料・税理士に確認し、表は ctx.transitional / smallAmountUntil で差し替える。登録の実在確認（国税庁の公表サイト／Web-API）は呼び出し側の registry。税額を書類の記載と合わせたいときは taxShown を渡す。",
  },
  {
    name: "xmlLite",
    title:
      "安全な XML の読み取りと書き出し（DOCTYPE・ENTITY 拒否・サイズと深さの上限・名前空間・ローカル名でたどる）",
    group: "data",
    purpose:
      "外部から受け取る XML を、依存なしの小さなパーサーで要素の木にする。DOCTYPE・ENTITY（XXE・entity 展開爆弾の入口）は拒否し、定義済みの 5 つと数値参照だけ展開。サイズ・深さ・ノード数の上限があり、スタックで読むので深い入れ子でも再帰しない。名前空間は接頭辞と解決した URI を持ち、A/B/C のローカル名のパスでたどれる。書き出し用に escapeXml（XML で使えない制御文字の除去）と tag を備える。",
    tags: ["XML", "XXE", "パーサー", "UBL", "Peppol", "セキュリティ"],
    aliases: [
      "XML parse",
      "DOMParser代替",
      "xml2js",
      "fast-xml-parser",
      "XXE対策",
      "XML bomb",
      "SOAP",
      "UBL",
      "RSS",
    ],
    caution:
      "XSD の検証・XPath・名前空間の厳密な扱い・ストリーミングは対象外。属性の値は正規化せずそのまま（空白の畳み込みなし）。要素が数十万を超える巨大な XML には SAX 型のストリーミングパーサーを使う。",
  },
  {
    name: "jpPintInvoice",
    extra: ["xmlLite", "invoiceNumber"],
    title:
      "日本のデジタルインボイス（Peppol の JP PINT・UBL 2.1）の作成・読み取り・規則の検査",
    group: "payment",
    purpose:
      "請求書のデータから JP PINT の XML を作り（税率ごとに 1 回だけ端数処理、登録番号 T + 13 桁が必須）、受け取った XML を読んで公開の規則で検査する（仕様 ID・プロセス ID・種別 380・売り手の税 ID・期間の必須・税区分と税率・税額が切り捨て〜切り上げの範囲の整数・E/G/O の内訳・合計の整合）。違反は { rule, level, message } の一覧で返る。電子インボイスの送受信ゲートウェイ・請求書の取り込みの中核。",
    tags: [
      "デジタルインボイス",
      "Peppol",
      "JP PINT",
      "UBL",
      "請求書",
      "XML",
      "電子インボイス",
    ],
    aliases: [
      "電子インボイス",
      "Peppol",
      "JP PINT",
      "デジタル庁",
      "UBL Invoice",
      "適格請求書",
      "電子請求書",
      "請求書XML",
      "ALIGNED-IBRP",
    ],
    caution:
      "規則は docs.peppol.eu の JP PINT（2026-05-18 版）の公開内容のうちよく落ちるものの一部で、完全な Schematron の代わりにならない（本番の前に公式の検証ツールで確認する）。個々の規則の flag（fatal / warning）は ALIGNED-IBRP-051-JP 以外は未確認で、すべて fatal として扱い、CHECK- で始まる規則は独自の警告。軽減税率は S + 8% として扱う（要確認）。Peppol での送受信（アクセスポイント）・請求書の署名・訂正請求（381）は対象外。",
  },
  // --- 成果物・出力（帳票・資料・図・ページ・ツールを作る部品）
  {
    name: "xlsxWrite",
    title:
      "Excel（.xlsx）の書き出し（ライブラリ不要・複数シート・見出し固定・金額/日付の書式）",
    group: "output",
    purpose:
      "行列やオブジェクトの配列から .xlsx を作る。見出し行の太字と固定、列幅、数値・円・パーセント・日付の書式に対応し、文字列は必ず文字列セルにする（数式として実行されない・先頭の 0 が残る）。一覧や帳票のダウンロードに使う。",
    tags: ["excel", "xlsx", "export", "report", "zip"],
    aliases: [
      "Excel出力",
      "エクセル出力",
      "Excelダウンロード",
      "帳票出力",
      "xlsx書き出し",
      "スプレッドシート出力",
      "一覧のエクスポート",
    ],
    caution:
      "書き出しだけ（読み取りは xlsxRead）。数式・結合セル・罫線・色・画像・グラフは扱わない。無圧縮の ZIP なのでファイルは CSV の数倍になり、全体をメモリ上で作る（数十万行を超える場合は CSV か専用ライブラリを使う）。Date は既定で日本時間の日時として書く（utcOffsetMinutes で変更）。",
    verification:
      "同梱の単体テスト（xlsxWrite.test.ts）で ZIP の構造と CRC・セルの型・日付のシリアル値・不正入力を検証し、tests/biz-deliverables.test.ts で xlsxRead による読み戻しを確認済み。Excel / LibreOffice の実機での表示は利用先で確認する。",
  },
  {
    name: "svgChart",
    title:
      "SVG グラフ（棒・積み上げ・折れ線・円/ドーナツ。ライブラリ・DOM 不要）",
    group: "output",
    purpose:
      "棒グラフ・積み上げ棒・折れ線・円グラフを SVG の文字列で作る。切りのよい目盛り、負の値、欠損、凡例、読み上げ用の説明、色覚に配慮した配色を備える。レポートの HTML・メール・PDF・管理画面への埋め込みに使う。",
    tags: ["chart", "svg", "graph", "report", "dashboard"],
    aliases: [
      "グラフ",
      "チャート",
      "棒グラフ",
      "折れ線グラフ",
      "円グラフ",
      "ドーナツグラフ",
      "ダッシュボード",
      "レポートの図",
      "可視化",
      "データ可視化",
    ],
    caution:
      "静的な図だけ（ホバー・ズーム・アニメーションなし）。対数軸・2 軸・日時の自動目盛り・数千点以上の描画は専用ライブラリを使う。文字幅は概算なので、長い項目名や凡例は実際の表示で確認する。メールへの埋め込みはクライアントの SVG 対応を確認する。",
    verification:
      "同梱の単体テスト（svgChart.test.ts）で目盛り・棒の高さの比例・積み上げ・欠損・円の割合・エスケープ・不正入力を検証済み。ブラウザでの見た目は目視で確認済み（Chromium）。",
  },
  {
    name: "qrCode",
    title:
      "QR コードの生成（型番 1〜40・誤り訂正 L/M/Q/H・SVG 出力。ライブラリ不要）",
    group: "output",
    purpose:
      "文字列やバイト列から QR コードのマス目を作り、SVG や文字表示にする。型番と誤り訂正の自動選択、規格の評価によるマスク選択に対応する。URL・受付票・会員証・決済の案内を画面や帳票に載せるときに使う。",
    tags: ["qr", "qrcode", "barcode", "svg", "2d-code"],
    aliases: [
      "QRコード",
      "QR",
      "二次元コード",
      "2次元バーコード",
      "QR生成",
      "受付票",
      "会員証",
      "チケット",
    ],
    caution:
      "生成だけ（読み取りは扱わない）。文字は UTF-8 のバイトモードで入れる（数字・英数字・漢字モードの圧縮はしないので、型番が少し大きくなる）。マイクロ QR・構造的連接・ECI は非対応。印刷や画面の大きさ・余白（4 マス以上）・色のコントラストは実機の読み取りで確認する。「QR コード」は株式会社デンソーウェーブの登録商標。",
    verification:
      "同梱の単体テスト（qrCode.test.ts）で、型番 1 の符号語の読み戻しとリード・ソロモンの検査（別実装）・形式情報の BCH・容量表を検証済み。全 160 通り（型番 1〜40 × 誤り訂正 4 種）を独立したデコーダー（jsQR / ZXing）で読み取れることを確認済み。スマートフォンの実機での読み取りは利用先で確認する。",
  },
  {
    name: "cliArgs",
    title:
      "コマンドラインツールの引数解析（サブコマンド・型つきオプション・ヘルプ生成・終了コード）",
    group: "output",
    purpose:
      "CLI の引数を、定義から解析する。サブコマンド、文字列・数値・真偽・複数指定・選択肢、位置引数、--no- 形式、-- 以降、ヘルプとバージョンの表示、使い方の誤り（終了コード 2）と実行時の失敗（1）の区別に対応する。運用スクリプト・移行ツール・バッチの入口に使う。",
    tags: ["cli", "command-line", "args", "tool", "script"],
    aliases: [
      "CLI",
      "CLIツール",
      "コマンドライン",
      "コマンドラインツール",
      "引数解析",
      "サブコマンド",
      "ヘルプ",
      "運用スクリプト",
      "バッチの入口",
      "argparse",
      "commander",
    ],
    caution:
      "解析と実行の枠だけ。シェル補完・対話入力・環境変数や設定ファイルの読み込み・色つき出力は扱わない。値を取るオプションの値が - で始まる場合は --name=value の形で渡す。定義の誤り（名前の重複など）は TypeError になるので、起動時のテストで検出する。",
    verification:
      "同梱の単体テスト（cliArgs.test.ts）で各種の書き方・使い方の誤り・ヘルプ・終了コードを検証済み。",
  },
  {
    name: "invoiceHtml",
    title:
      "請求書・見積書・納品書・領収書の HTML（A4 印刷 / PDF 保存・適格請求書の記載事項）",
    group: "output",
    purpose:
      "明細から、印刷と PDF 保存に向いた 1 枚の帳票 HTML を作る。登録番号・取引年月日・税率ごとの対価と消費税額・軽減税率の印を出し、税額は税率ごとに 1 回だけ端数処理する。適格請求書の記載事項の不足も返す。",
    tags: ["invoice", "pdf", "html", "print", "report", "帳票"],
    aliases: [
      "請求書",
      "請求書PDF",
      "見積書",
      "納品書",
      "領収書",
      "帳票",
      "PDF出力",
      "インボイス",
      "適格請求書",
      "印刷用HTML",
      "帳票出力",
    ],
    extra: ["jpTax", "money"],
    caution:
      "HTML を作るだけで、PDF のバイト列は作らない（ブラウザの印刷、または Playwright などの page.pdf() で PDF にする）。フォントは閲覧環境のものを使うので、サーバーで PDF にする場合は日本語フォントを入れる。源泉徴収・複数通貨・押印の画像・複数ページにまたがる小計は扱わない。記載事項の検査は様式の確認であり、税務上の判断ではない。",
    verification:
      "同梱の単体テスト（invoiceHtml.test.ts）で税率別の端数処理・税込/税抜・エスケープ（出力されるタグと属性の一覧）・不正入力を検証済み。Chromium での表示と A4 1 ページの PDF 出力を確認済み。",
  },
  {
    name: "mdSlides",
    title:
      "Markdown からスライド（1 ファイルの HTML・キー操作・1 枚 1 ページの PDF 印刷）",
    group: "output",
    purpose:
      "Markdown を --- で区切ってスライドにし、外部ファイルなしで開ける HTML を作る。安全な一部の Markdown（見出し・箇条書き・表・コード・引用・強調・リンク・画像）を HTML にする関数も単体で使える。提案・報告・勉強会の資料に使う。",
    tags: ["slides", "presentation", "markdown", "html", "pdf"],
    aliases: [
      "スライド",
      "プレゼン",
      "プレゼン資料",
      "発表資料",
      "営業資料",
      "提案資料",
      "Markdown変換",
      "MarkdownをHTMLに変換",
      "markdown to html",
      "PowerPoint代替",
      "勉強会資料",
    ],
    caution:
      "Markdown は一部だけ対応（HTML の直書きは文字として表示、脚注・定義リスト・3 階層以上の細かな入れ子の調整は非対応）。図形の作図・アニメーション・発表者ビュー・PowerPoint 形式の出力はない。1 枚に収まらない内容は切れるので、枚数を分ける。スライドの操作用に小さなスクリプトを 1 つ含む。",
    verification:
      "同梱の単体テスト（mdSlides.test.ts）でブロック/行内の変換・危険な URL と HTML の無害化・スライドの分割・出力の構造を検証済み。Chromium でのキー操作と、1 枚 1 ページの PDF 出力を確認済み。",
  },
  {
    name: "sqlToMermaid",
    title:
      "SQL の CREATE TABLE から ER 図（Mermaid）とテーブル定義書（Markdown）を作る",
    group: "output",
    purpose:
      "スキーマの SQL（PostgreSQL / MySQL / SQLite の一般的な書き方）を解析し、表・列・型・必須・既定値・主キー・一意制約・外部キーを取り出して、Mermaid の erDiagram とテーブル定義書を作る。設計書・引き継ぎ資料を SQL から作り直せるようにする。",
    tags: ["er-diagram", "mermaid", "sql", "schema", "documentation", "設計書"],
    aliases: [
      "ER図",
      "ER 図",
      "テーブル定義書",
      "DB設計書",
      "データベース設計書",
      "設計書",
      "スキーマ図",
      "エンティティ関連図",
      "erDiagram",
      "DDL",
    ],
    caution:
      "データベースには接続せず、SQL の文字列だけを読む（実際のデータベースとの一致は利用先で確認する）。ビュー・インデックス・トリガー・CHECK の中身・パーティション・方言固有の構文は読み飛ばす。ALTER TABLE は主キー・一意制約・外部キーの追加だけを反映する（列の追加・削除は反映しない）。",
    verification:
      "同梱の単体テスト（sqlToMermaid.test.ts）で PostgreSQL / MySQL / SQLite の書き方・外部キー・多重度・定義書の出力を検証済み。Mermaid の描画は利用先のビューアで確認する。",
  },
  {
    name: "landingPage",
    title:
      "ランディングページ（LP）の生成（1 ファイルの静的 HTML・JavaScript なし・OGP・FAQ 構造化データ）",
    group: "output",
    purpose:
      "内容のデータから、ヒーロー・特長・導入の流れ・料金・お客様の声・よくある質問・問い合わせフォーム・フッターを持つ LP を作る。スマートフォン対応、見出しの階層、キーボード操作、OGP、FAQ の構造化データを含み、文章のエスケープとリンク先の検査を行う。",
    tags: ["landing-page", "lp", "html", "static-site", "seo", "ogp"],
    aliases: [
      "ランディングページ",
      "LP",
      "LP制作",
      "サービス紹介ページ",
      "製品ページ",
      "ティザーサイト",
      "静的サイト",
      "ホームページ",
      "コーポレートサイト",
      "問い合わせフォーム",
      "OGP",
      "構造化データ",
    ],
    caution:
      "画像（ロゴ・写真）は扱わず、文字と絵文字だけで構成する。問い合わせフォームは送信するだけなので、受信側で入力検証・自動投稿よけ（website の値が入っていたら捨てる）・CSRF 対策・通知を実装する。アクセス解析・同意バナー・A/B テスト・特定商取引法などの表記の内容は利用先で用意する。強調色は白い文字とのコントラスト 4.5 以上を要求する。",
    verification:
      "同梱の単体テスト（landingPage.test.ts）で構造・見出しの階層・構造化データ・エスケープ・リンク先の検査・不正入力を検証済み。Chromium で PC とスマートフォン幅の表示を確認済み。",
  },
  {
    name: "appRuntime",
    extra: [
      "appSpec",
      "appUi",
      "appFiles",
      "appWorkflow",
      "appAccounts",
      "appMfa",
      "qrCode",
    ],
    runtime: "node",
    title:
      "業務システムの生成実行（仕様から認証・権限・管理画面・ファイル添付・通知・承認フロー・ユーザー管理・多要素認証まで）",
    group: "data",
    purpose:
      "データの種類・項目・役割（権限）・承認フロー・通知・添付を書いた仕様から、ログイン・役割別の権限・データベース（node:sqlite）・JSON API・管理画面（検索・並び替え・ページ送り・登録・編集・削除）・楽観ロック・監査ログ・CSV 出力に加えて、ファイルの添付（拡張子と中身の照合・件数と大きさの上限・安全な配信）、通知（画面の未読 + メール / Slack 向けの送信待ちと再試行）、承認フロー（申請・承認・却下・差し戻し・複数人の承認・作成者本人の禁止・コメント・履歴・確定後の変更禁止）を備えた業務システムをそのまま動かす。さらに、ユーザー管理（管理者の画面で追加・招待メール・役割変更・無効化・一時パスワード）とパスワード再設定（本人の変更・「パスワードを忘れた方」のメールのリンク・初回ログインでの変更の強制）を備える。多要素認証（TOTP。Google Authenticator・Microsoft Authenticator・1Password などの認証アプリ。QR コードで登録・リカバリーコード 10 個・役割ごとの必須化・紛失時の管理者リセット）にも対応する。在庫・顧客・案件・予約・購買申請・稟議・経費・休暇申請・問い合わせ・備品・台帳など、データを登録して検索・更新・承認するシステムを、仕様を書き換えるだけで作り分けられる。Web 標準の Request / Response のハンドラーを返し、Node の http に接続する例を付ける。",
    tags: [
      "app-builder",
      "business-system",
      "crud",
      "admin-panel",
      "rbac",
      "audit-log",
      "spec-driven",
      "internal-tool",
      "workflow",
      "approval",
      "attachments",
      "user-management",
      "password-reset",
      "mfa",
      "totp",
      "2fa",
    ],
    aliases: [
      "業務システム",
      "社内システム",
      "管理システム",
      "管理画面",
      "在庫管理",
      "顧客管理",
      "案件管理",
      "予約管理",
      "台帳",
      "社内ツール",
      "CRUD",
      "承認フロー",
      "ワークフロー",
      "稟議",
      "ユーザー管理",
      "パスワード再設定",
      "多要素認証",
      "2FA",
      "ファイル添付",
      "ログイン付きアプリ",
    ],
    moreUses: [
      "CRM",
      "申請",
      "備品管理",
      "勤怠",
      "問い合わせ管理",
      "管理画面の自動生成",
      "ノーコード",
      "スキャフォールド",
      "アプリ生成",
      "システム開発",
      "Webアプリ",
      "権限管理",
      "役割",
      "監査ログ",
      "購買申請",
      "経費精算",
      "休暇申請",
      "承認",
      "多段承認",
      "差し戻し",
      "添付ファイル",
      "ファイルアップロード",
      "通知",
      "お知らせ",
      "メール通知",
      "Slack通知",
      "未読",
      "送信待ち",
      "アウトボックス",
      "アカウント管理",
      "パスワードを忘れた",
      "パスワード変更",
      "招待メール",
      "ユーザー招待",
      "ログイン管理",
      "ユーザーの追加",
      "無効化",
      "二要素認証",
      "2段階認証",
      "二段階認証",
      "MFA",
      "TOTP",
      "認証アプリ",
      "Google Authenticator",
      "ワンタイムパスワード",
      "リカバリーコード",
      "バックアップコード",
      "QRコードで登録",
    ],
    caution:
      "データベースは 1 台の SQLite（node:sqlite・Node.js 22.13 以上）で、複数台に分けた構成は対象外。スキーマ変更は項目の追加（ADD COLUMN）だけを自動で行い、項目の削除・型の変更・名前の変更は利用先でマイグレーションを書く。添付ファイルは SQLite に保存する（1 ファイル最大 20MB・全体で数 GB まで。大量・大容量はオブジェクトストレージへ移す）。ウイルス検査・画像の縮小・プレビュー・版管理は含まない。受け付ける種類は pdf・画像・txt・csv・Office 文書・zip に限り、html・svg・実行ファイルは許可できない。サーバーの接続部分は app.maxBodyBytes まで読み込む設定にする。通知の実際の送信（メール・Slack）は deliver に自分で書く（本文は平文なので HTML メールにするときは必ずエスケープする）。通知はデータを読める役割にだけ送れる（仕様の検証で強制）。承認フローは 1 つの状態項目を持つ直列の遷移で、並列承認・条件分岐・期限・代理承認・差し戻し先の選択は含まない（承認の途中で内容や添付を変えると、それまでの承認は取り消される）。仕様で表せない業務ルール（計算項目・集計・帳票・外部連携）、SSO・外部の ID 基盤との連携、FIDO2 / パスキー、SMS・メールによる認証コード、「この端末を記憶する」、複数の組織を分ける機能は含まない。多要素認証の秘密は secret から導出した鍵で暗号化して保存するため、secret を変えると登録済みの認証アプリは使えなくなる（管理者が MFA をリセットして登録し直す。リカバリーコードは使える）。secret は 32 文字以上のランダムな値にする。管理者が 1 人だけで端末とリカバリーコードをなくしたときは、サーバー側で resetMfa を実行する。認証コードの失敗のロック（5 回で 15 分）はメモリ上。ユーザーは削除せず無効化する（監査ログの操作者を残すため）。ユーザー管理ができるのは admin の役割だけ。パスワードの再設定と招待メールは baseUrl と deliver の両方があるときだけ有効で、リンクのトークンが deliver に渡るので、ログに出さず、本文に入れて送るだけにする（DB のリンクは送信後に消える）。再設定の依頼の回数制限（同じ相手に 15 分で 3 回）はメモリ上。authenticate / can を使い、handle の外側に独自の処理を足す。ログイン失敗のロックはメモリ上（再起動で消える・複数台で共有されない）。HTTPS の背後で配信し secureCookie を指定する。個人情報を扱う項目・添付の暗号化は別の部品を使う。",
    verification:
      "同梱の単体テスト（appRuntime.test.ts・140 件）で、仕様の検査・値の検査・認証（ロック・セッション・無効化）・CRUD・楽観ロック・参照の整合・検索と並び替えの安全性（SQL 注入・LIKE 記号）・役割別の権限・CSRF と Origin・XSS（画面のエスケープ）・CSV の数式対策・監査ログ・内部エラーの秘匿・スキーマの追加に加えて、承認フロー（状態の改ざん・役割・状態・revision・コメント・複数人の承認・作成者本人の禁止・確定後のロック・同時実行・承認の取り消し）、通知（宛先・本人除外・既読・エスケープ・送信待ち・再試行・上限・二重送信の防止）、添付（拡張子の偽装・許可外の種類・大きさ・件数・ファイル名の無害化・権限・他データの添付の取り出し・配信ヘッダー・監査・確定後の変更禁止）、古い DB の移行に加えて、ユーザー管理（管理者だけ・入力の検査・重複・自分自身と最後の管理者の保護・無効化と役割変更でのログイン解除・一時パスワード・初回変更の強制・監査にパスワードとトークンを残さない）、パスワード再設定（ユーザーの有無にかかわらず同じ応答・回数制限・1 回限りと期限・規則違反でリンクを使い切らない・全セッション解除・ロック解除・トークンは DB にハッシュだけで送信後は送信待ちからも消える・Host ヘッダー偽装・他サイトからの送信）、招待、多要素認証（RFC 4226 / 6238 の公式テストベクター・前後 1 ステップの許容・同じコードの再利用拒否と同時送信・途中のセッションが何も使えないこと・セッションの切り替え・5 分の期限・5 回の失敗と 15 分のロック・リカバリーコードの 1 回限りと作り直し・無効化と作り直しのパスワード + コードの再確認・必須の役割の関所・管理者とサーバーのリセット・秘密が DB に平文で残らないこと・secret を変えたときの扱い・登録途中の 15 分失効・パスワード再設定では外れないこと）を検証済み。Chromium でログイン・登録・マルチパートのアップロードとダウンロード・申請・2 人の承認・確定後のロック・通知の未読表示、管理者のユーザー作成 → 初回ログインでの変更の強制 → 「忘れた方」→ メールのリンクから再設定 → リンクの再利用拒否 → 管理者の一時パスワード設定、多要素認証の必須の役割での強制登録 → 画面に出た QR コードを独立したデコーダー（jsQR）で読み取り、URI と一致することを確認 → コードで登録 → リカバリーコード表示 → 再ログインでコードの再利用を拒否 → リカバリーコードでログイン → 5 回失敗で最初からやり直しを通しで確認済み（PC・スマートフォン幅）。",
  },
  {
    name: "siteBuilder",
    title:
      "サイト一式の生成（多ページの静的サイト・区画の組み合わせ・テーマ・ブログ・sitemap / robots / RSS / 404 / セキュリティヘッダー）",
    group: "output",
    purpose:
      "サイトの内容のデータ（ページ・区画・テーマ・記事）から、公開できる多ページの静的サイト一式を作る。区画は hero・features・steps・pricing・testimonials・faq・stats・gallery・team・timeline・table・text（簡易 Markdown）・cta・access・contact・posts。会社サイト・店舗・クリニック・士業・教室・ポートフォリオ・イベント・採用・サービス紹介・ブログ・ドキュメントの入口などを、区画の組み合わせとテーマの違いだけで作り分ける。h1 は 1 ページ 1 つ、canonical・OGP・構造化データ（WebSite / BreadcrumbList / FAQPage / BlogPosting）、sitemap.xml・robots.txt・feed.xml・404.html・_headers（CSP）を出し、内部リンクの切れとアンカーの不一致は warnings で返す。",
    tags: [
      "site-builder",
      "static-site",
      "website",
      "html",
      "seo",
      "ogp",
      "sitemap",
      "rss",
      "blog",
      "markdown",
    ],
    aliases: [
      "サイト制作",
      "ホームページ制作",
      "Webサイト",
      "ウェブサイト",
      "コーポレートサイト",
      "会社サイト",
      "店舗サイト",
      "クリニックのサイト",
      "士業のサイト",
      "教室のサイト",
      "ポートフォリオ",
      "イベントサイト",
      "採用サイト",
      "サービス紹介サイト",
    ],
    moreUses: [
      "ブログ",
      "お知らせ",
      "サイトマップ",
      "robots.txt",
      "RSS",
      "404ページ",
      "歯医者",
      "歯科医院",
      "病院",
      "整骨院",
      "美容室",
      "サロン",
      "飲食店",
      "レストラン",
      "カフェ",
      "会社案内",
      "事務所のサイト",
      "イベント告知",
      "告知サイト",
      "教室",
      "スクール",
      "個人事業主のサイト",
      "静的サイトジェネレーター",
      "SSG",
      "Cloudflare Pages",
      "Netlify",
      "GitHub Pages",
      "多ページ",
    ],
    caution:
      "画像（写真・ロゴ）は URL かサイト内のパスで渡す。最適化・リサイズ・アップロードは行わない。JavaScript を使わないため、検索・絞り込み・多言語の切り替え・予約カレンダー・決済・会員機能は含まない（必要なら API や別の部品と組み合わせる）。問い合わせフォームは送信するだけなので、受信側で入力検証・自動投稿よけ（website の値が入っていたら捨てる）・CSRF 対策・通知を実装する。アクセス解析・同意バナー・特定商取引法や医療広告などの表記の内容は利用先で用意する。出力の _headers は Cloudflare Pages / Netlify 形式。ほかのホスティングではヘッダーを同じ内容で設定する。accent は白い文字とのコントラスト 4.5 以上を要求する。",
    verification:
      "同梱の単体テスト（siteBuilder.test.ts）で出力の構成・見出しの階層・構造化データ・エスケープ・リンク先と画像の検査・パス／slug／id の検査・リンク切れの検出・Markdown の変換・不正入力を検証済み。Chromium で PC とスマートフォン幅の表示（横スクロールなし・コンソールエラーなし）を確認済み。",
  },
  {
    name: "databricksSql",
    title:
      "Databricks SQL の問い合わせクライアント（Statement Execution API・名前つきパラメーター・完了待ち・分割結果）",
    group: "integration",
    purpose:
      "アプリや API サーバーから Databricks の SQL ウェアハウスへ問い合わせる。値を名前つきパラメーターで渡し、完了まで待ち、分割された結果をすべて読み、列の型に合わせて値を直す。時間切れでは実行を取り消す。gold 層の集計を管理画面や API で返す用途に使う。",
    tags: [
      "Databricks",
      "sql-warehouse",
      "statement-execution",
      "lakehouse",
      "analytics",
    ],
    aliases: [
      "Databricks",
      "Databricks SQL",
      "SQLウェアハウス",
      "SQL Warehouse",
      "データ基盤連携",
      "レイクハウス",
      "集計の取得",
      "Statement Execution API",
      "BI連携",
    ],
    caution:
      "実際の Databricks ワークスペースとの接続は未検証（API の仕様に基づき fetch のモックで検証）。結果は一括（INLINE・最大 25 MiB）で受け取るので、大きな結果は rowLimit で絞るか集計してから読む。表名・列名はパラメーターにできないため、固定の文字列だけを使う。BIGINT が安全な整数の範囲を超える場合と DECIMAL は文字列で返る。ウェアハウスが停止中だと起動を待つので、timeoutMs を余裕をもって決める。",
    verification:
      "同梱の単体テスト（databricksSql.test.ts）で、要求の内容・完了待ち・分割結果・失敗/取り消し/時間切れ・再試行・不正な応答を fetch のモックで検証済み。実際のワークスペースへの接続は未検証。",
  },
  // 2026-11-24 追加: サーバーの共通部品（障害対策・認証まわり・運用）
  {
    name: "circuitBreaker",
    title: "サーキットブレーカー（外部 API・DB の障害時に呼び出しを止める）",
    group: "infra",
    purpose:
      "直近の失敗率で遮断（open）し、一定時間後に少数だけ試して（half-open）復帰を確かめる。入力エラーは数えず、タイムアウトは失敗に数え、遮断中は Retry-After 付きの 503 例外を投げる。",
    tags: ["障害対策", "resilience"],
    aliases: [
      "サーキットブレーカー",
      "circuit breaker",
      "遮断",
      "フェイルファスト",
      "障害の連鎖防止",
      "half-open",
    ],
    caution:
      "状態はプロセス内のメモリにある。複数台で状態を共有する場合は、各台で独立に遮断する前提で設定値を決める。遮断のしきい値は依存先の SLO と流量に合わせて調整する。",
  },
  {
    name: "concurrencyLimiter",
    title: "同時実行数の制限（バルクヘッド・待ち行列・優先度・テナント別）",
    group: "infra",
    purpose:
      "重い処理や外部 API の同時実行を上限内に抑え、あふれた分を優先度順の待ち行列に入れる。満杯は 429、待ちすぎは 503。AbortSignal での取り消しと、テナントごとの上限に対応。",
    tags: ["障害対策", "concurrency"],
    aliases: [
      "バルクヘッド",
      "bulkhead",
      "セマフォ",
      "同時実行制限",
      "並列数の上限",
      "キュー",
      "優先度",
    ],
    caution:
      "プロセス内の上限。複数台の合計を制限するにはジョブキューや分散セマフォを使う。実行が始まった処理は AbortSignal を見て自分で止める必要がある。",
  },
  {
    name: "asyncCache",
    title: "非同期キャッシュ（single-flight・stale-while-revalidate・LRU）",
    group: "data",
    purpose:
      "同じキーの同時取得を 1 回にまとめ、TTL の間は再利用し、期限後もしばらく古い値を返しながら裏で取り直す。失敗はキャッシュせず、invalidate 中に完了した古い取得は書き戻さない。",
    tags: ["キャッシュ", "cache"],
    aliases: [
      "キャッシュ",
      "single-flight",
      "singleflight",
      "stale-while-revalidate",
      "SWR",
      "LRU",
      "メモ化",
      "キャッシュの殺到防止",
      "thundering herd",
    ],
    caution:
      "プロセス内のメモリキャッシュ。複数台で一貫させたい値（権限・残高など）には使わず、更新時は各台で invalidate するか TTL を短くする。",
  },
  {
    name: "sortableId",
    title: "時刻順に並ぶ ID（UUIDv7・ULID・単調増加）",
    group: "data",
    purpose:
      "RFC 9562 の UUIDv7 と ULID を生成し、同じミリ秒内や時計の巻き戻りでも単調増加を保つ。ID から作成時刻を取り出せる。",
    tags: ["ID生成", "uuid"],
    aliases: [
      "UUIDv7",
      "UUID v7",
      "ULID",
      "ソート可能なID",
      "主キー",
      "時系列ID",
      "採番",
    ],
    caution:
      "ID から作成時刻が推測できるので、作成時刻を秘匿したい公開 ID には使わない。単調増加の保証は同じ生成器（同じプロセス）の中だけ。",
  },
  {
    name: "problemDetails",
    title: "API エラー応答の統一（RFC 9457 Problem Details）",
    group: "data",
    purpose:
      "エラー応答を application/problem+json の type / title / status / detail / errors にそろえる。想定外の例外は中身を隠して 500 と traceId だけを返し、429 / 503 には Retry-After を付ける。クライアント側の読み取りも含む。",
    tags: ["エラー応答", "api"],
    aliases: [
      "Problem Details",
      "RFC 9457",
      "RFC 7807",
      "problem+json",
      "エラーレスポンス",
      "エラー形式の統一",
      "422 入力エラー",
    ],
    caution:
      "利用者へ見せてよい例外には expose: true と 4xx の status を持たせる約束に従う。detail に個人情報や内部情報を入れない。",
  },
  {
    name: "csrfProtection",
    title: "CSRF 対策（Fetch Metadata・Origin 検査・署名付きトークン）",
    group: "auth",
    purpose:
      "Cookie 認証の書き込み API で、Sec-Fetch-Site・Origin / Referer・セッションに結び付けた HMAC トークンの 3 段で、ほかのサイトからのリクエストを拒否する。フォームの _csrf にも対応。",
    tags: ["セキュリティ", "csrf"],
    aliases: [
      "CSRF",
      "XSRF",
      "クロスサイトリクエストフォージェリ",
      "Sec-Fetch-Site",
      "Origin 検査",
      "ダブルサブミット",
    ],
    caution:
      "GET など安全なメソッドで状態を変えないことが前提。Cookie には SameSite=Lax 以上を付ける。秘密鍵は 32 文字以上を環境変数から渡し、トークンはセッションごとに発行する。",
  },
  {
    name: "apiKeys",
    title: "API キーの発行・検証・ローテーション（ハッシュ保存・スコープ）",
    group: "auth",
    purpose:
      "接頭辞・環境・チェック付きの API キーを発行し、SHA-256 だけを保存する。定数時間で照合し、失効・期限切れ・スコープ不足を区別する。ローテーションでは古いキーに猶予期限を付ける。",
    tags: ["認証", "api-key"],
    aliases: [
      "APIキー",
      "API キー発行",
      "アクセスキー",
      "シークレットキー",
      "キーのローテーション",
      "スコープ",
      "Bearer",
    ],
    caution:
      "平文は発行時の 1 回だけ表示する。最終利用日時の更新・レート制限・発行操作の監査ログは呼び出し側で行う。",
  },
  {
    name: "featureFlags",
    title: "機能フラグの評価（段階リリース・テナント別公開・緊急停止）",
    group: "data",
    purpose:
      "緊急停止・個別指定・属性ルール・割合配分の順でフラグを評価する。割合はハッシュで固定し、割合を増やしても入っていた人は外れない。定義の検査と評価理由付き。",
    tags: ["機能フラグ", "feature-flag"],
    aliases: [
      "フィーチャーフラグ",
      "機能フラグ",
      "段階リリース",
      "カナリアリリース",
      "A/Bテスト",
      "キルスイッチ",
      "ロールアウト",
    ],
    caution:
      "フラグ定義の保存・配信（DB・Edge Config など）と管理画面は含まない。割合配分はハッシュによる近似で、統計的な実験設計は別途行う。",
  },
  {
    name: "healthChecks",
    title: "ヘルスチェック（liveness / readiness・依存先の並列確認）",
    group: "infra",
    purpose:
      "/healthz はプロセスの生存だけ、/readyz は DB などの依存先をタイムアウト付きで並列に確認し、必須の依存が落ちていれば 503、それ以外は degraded の 200 を返す。結果の短時間キャッシュと停止中の 503 に対応。",
    tags: ["運用", "health-check"],
    aliases: [
      "ヘルスチェック",
      "healthz",
      "readyz",
      "liveness",
      "readiness",
      "死活監視",
      "グレースフルシャットダウン",
    ],
    caution:
      "liveness に依存先の確認を入れない（再起動ループの原因になる）。確認関数の中で重いクエリを実行しない。",
  },
  {
    name: "loginThrottle",
    title: "ログイン試行の制限（待ち時間の倍増・ロック・IP 単位）",
    group: "auth",
    purpose:
      "アカウント単位では失敗が続くほど待ち時間を倍にし（任意でロック）、IP 単位ではパスワードスプレーを止める。成功で消すのはアカウント単位だけ。保存先は差し替え可能。",
    tags: ["認証", "brute-force"],
    aliases: [
      "ログイン制限",
      "アカウントロック",
      "総当たり対策",
      "ブルートフォース",
      "パスワードスプレー",
      "ログイン試行回数",
    ],
    caution:
      "既定はメモリ保存。複数台では Redis / DB の保存先を実装する。IP はプロキシの後ろでは信頼できる X-Forwarded-For から取る。応答はアカウントの有無が分からない文言にする。",
  },
  {
    name: "sessionManager",
    title:
      "サーバー側セッション管理（ID ローテーション・無操作と絶対期限・一括ログアウト）",
    group: "auth",
    purpose:
      "推測できない ID を __Host- Cookie に置き、内容はハッシュをキーにサーバーへ保存する。無操作と絶対期限、ログイン後の ID の作り直し（猶予付き）、他端末の一括ログアウトに対応。",
    tags: ["認証", "session"],
    aliases: [
      "セッション",
      "セッション管理",
      "セッション固定攻撃",
      "Cookie",
      "ログアウト",
      "他の端末からログアウト",
    ],
    caution:
      "既定はメモリ保存。本番では Redis / DB の SessionStore を実装する。__Host- Cookie は HTTPS が必須（ローカル開発では Cookie 名を変える）。",
  },
  {
    name: "structuredLogger",
    title: "構造化ログ（JSON Lines・リクエスト文脈・秘密情報のマスク）",
    group: "infra",
    purpose:
      "1 行 1 JSON のログを出し、AsyncLocalStorage でリクエスト ID などを自動で付ける。password・token などの値を入れ子でも隠し、Error を分解し、循環参照でも落ちない。",
    tags: ["ログ", "logging"],
    aliases: [
      "構造化ログ",
      "JSONログ",
      "ロガー",
      "リクエストID",
      "ログのマスキング",
      "AsyncLocalStorage",
      "logger",
    ],
    runtime: "node",
    caution:
      "Node.js の AsyncLocalStorage を使う（Cloudflare Workers では nodejs_compat が必要）。大量のログはバッファリングする出力先を渡す。個人情報のマスクはキー名による判定なので、本文中の値までは検出しない。",
  },
  {
    name: "sqliteMigrations",
    title:
      "SQLite のマイグレーション実行（チェックサム・同時起動対策・関数での移行）",
    group: "infra",
    purpose:
      "未適用のマイグレーションを version 順に 1 件ずつトランザクションで適用し、適用済みの SQL の書き換えをチェックサムで検出する。BEGIN IMMEDIATE で二重適用を防ぎ、関数でのデータ移行と事前の計画表示に対応。",
    tags: ["データベース", "migration"],
    aliases: [
      "マイグレーション",
      "スキーマ移行",
      "DB マイグレーション",
      "schema_migrations",
      "node:sqlite",
      "データ移行",
    ],
    runtime: "node",
    caution:
      "前進のみ（down は持たない）。失敗時は新しい version で直す。長時間のテーブル書き換えはロックを取り続けるので、大きな表は分割して移行する。",
  },
  {
    name: "transactionalOutbox",
    title:
      "トランザクショナル・アウトボックス（業務データとイベントの同時保存・確実な配送）",
    group: "infra",
    purpose:
      "業務データの更新と送るべきイベントを同じトランザクションで保存し、リレーが期限付きで借りて送る。指数バックオフの再試行・dead と再投入・同じ集約の順序保証に対応。",
    tags: ["メッセージング", "outbox"],
    aliases: [
      "アウトボックス",
      "Outbox パターン",
      "トランザクショナルアウトボックス",
      "イベント配送",
      "少なくとも1回",
      "at-least-once",
      "デュアルライト",
    ],
    runtime: "node",
    caution:
      "少なくとも 1 回の配送なので、受け取り側でイベント ID による重複排除が必要。SQLite 用の実装で、PostgreSQL では SELECT ... FOR UPDATE SKIP LOCKED に置き換える。",
  },
  {
    name: "contentEncoding",
    title: "応答の圧縮（Accept-Encoding の交渉・gzip / deflate / br）",
    group: "infra",
    purpose:
      "Accept-Encoding の q 値を RFC 9110 どおりに解釈して方式を選び、CompressionStream で圧縮する。小さい本文・圧縮済みの形式・Range・no-transform は圧縮せず、Vary と弱い ETag を付ける。",
    tags: ["HTTP", "compression"],
    aliases: [
      "gzip",
      "圧縮",
      "Accept-Encoding",
      "Content-Encoding",
      "brotli",
      "レスポンス圧縮",
      "Vary",
    ],
    caution:
      "br は CompressionStream の標準に無いため、Node.js の zlib などを compressors で渡す。CDN が圧縮する構成ではアプリ側で二重に圧縮しない。",
  },
  // 2026-11-24 追加: AI・LLM（出力の修復と検証・プロンプトの組み立て・費用と流量・評価）
  {
    name: "llmJson",
    title: "LLM の「ほぼ JSON」の修復とストリーミング途中の JSON の読み取り",
    group: "ai",
    purpose:
      "コードフェンス・前後の説明文・末尾のカンマ・シングルクォート・引用符の無いキー・コメント・True/None・閉じ忘れを直して JSON にし、直した内容を返す。生成途中の JSON から確定した部分だけを取り出して逐次表示に使える。",
    tags: ["json", "llm-output", "streaming"],
    aliases: [
      "JSON 修復",
      "JSON 補正",
      "壊れた JSON",
      "LLM 出力のパース",
      "部分 JSON",
      "ストリーミング JSON",
      "partial json",
    ],
    caution:
      "構造化出力（output_config.format・strict のツール）が使えるならそちらを優先する。修復は推測を含むので、取り出した値はスキーマで検証する。",
  },
  {
    name: "promptCachePlan",
    title:
      "Claude のプロンプトキャッシュの設計（cache_control の位置・費用の見積もり・キャッシュを壊す内容の検出）",
    group: "ai",
    purpose:
      "ツール・システム・資料・会話の区間から、最大 4 個の cache_control を置く位置をモデルごとの最小トークン数を考慮して決め、TTL（5 分・1 時間）ごとのキャッシュあり / なしの入力費用と損益分岐の回数を計算し、日時・UUID などキャッシュを壊す値を見つける。",
    tags: ["claude", "prompt-caching", "cost"],
    aliases: [
      "プロンプトキャッシュ",
      "cache_control",
      "キャッシュの設計",
      "Claude の費用削減",
      "キャッシュヒット率",
      "prompt caching",
    ],
    caution:
      "料金・最小トークン数・読み取りの倍率は 2026-11 時点の Anthropic のドキュメントの値で、変わることがある。実際の効果は usage.cache_read_input_tokens で確かめる。API の呼び出しは @anthropic-ai/sdk で行う。",
  },
  {
    name: "sqlGuard",
    title:
      "LLM が作った SQL の検査（SELECT だけ・危険な関数・許可した表・LIMIT の付与）",
    group: "ai",
    purpose:
      "Text-to-SQL で生成された SQL を字句解析し、1 文の SELECT（WITH を含む）だけを通す。書き込みを含む CTE・SELECT INTO・危険な関数・許可していない表を拒否し、外側の LIMIT を付けるか切り詰める。",
    tags: ["text-to-sql", "security", "sql"],
    aliases: [
      "Text-to-SQL",
      "SQL の検査",
      "SQL インジェクション対策",
      "読み取り専用",
      "LLM の SQL",
      "データ分析エージェント",
    ],
    caution:
      "多重防御の 1 段にすぎない。必ず読み取り専用の DB ユーザー・行レベルの権限・ステートメントのタイムアウトと組み合わせる。方言ごとの全構文は解析しない（表関数・LATERAL の一部など）。",
  },
  {
    name: "fewShotSelect",
    title:
      "few-shot の例の選択（類似度・MMR で多様に・ラベルの偏り・トークン予算）",
    group: "ai",
    purpose:
      "質問に近く、互いに似すぎず、ラベルが偏らず、トークン予算に収まる例を、埋め込みのコサイン類似度か文字 2-gram の類似度と MMR で選び、XML タグで区切ったプロンプトの文字列にする。",
    tags: ["few-shot", "prompt", "retrieval"],
    aliases: [
      "few-shot",
      "例の選択",
      "プロンプトの例",
      "動的 few-shot",
      "MMR",
      "類似例の検索",
    ],
    caution:
      "文字 2-gram の類似度は表層的な近さ。意味の近さが必要なら埋め込みを渡す。トークン数の推定は概算。",
  },
  {
    name: "selfConsistency",
    title:
      "自己整合性の多数決（答えの正規化・数値の許容誤差・確信が持てたら打ち切り）",
    group: "ai",
    purpose:
      "同じ質問への複数の回答を正規化（表記ゆれ・同義語・数値の許容誤差）して多数決し、一致率を確信度の目安として返す。1 回ずつ取りに行き、逆転できなくなるか一致率が届いたら打ち切って費用を抑える。",
    tags: ["self-consistency", "voting", "reliability"],
    aliases: [
      "自己整合性",
      "多数決",
      "self-consistency",
      "回答のばらつき",
      "確信度",
      "複数回答",
    ],
    caution:
      "正しさの保証ではなく、ばらつきの指標。同じ誤りに偏るモデル・プロンプトでは多数決でも誤る。回答の取得（API 呼び出し）は呼び出し側で行う。",
  },
  {
    name: "streamingMarkdown",
    title:
      "ストリーミング中の Markdown の安定表示（閉じていない強調・コード・リンク・表の保留）",
    group: "ai",
    purpose:
      "生成途中の Markdown で、閉じていない **・*・~~・インラインコード・コードフェンスを閉じ、書きかけのリンク・画像は文字だけにし、区切り行の届いていない表や記号だけの行を保留して、表示のちらつきを防ぐ。",
    tags: ["markdown", "streaming", "chat-ui"],
    aliases: [
      "ストリーミング表示",
      "Markdown の途中",
      "チャットの逐次表示",
      "表示のちらつき",
      "未完成の Markdown",
    ],
    caution:
      "表示用の整形で、HTML のサニタイズは描画側で行う。入れ子の複雑な構文（引用の中のコードなど）は完全には扱わない。",
  },
  {
    name: "nearDuplicate",
    title:
      "ほぼ同じ文書の検出（MinHash・LSH・SimHash・まとまりと残す文書の選択）",
    group: "ai",
    purpose:
      "文字 n-gram の MinHash と LSH で候補の組だけを比べ、正確な Jaccard 類似度で確かめて重複のまとまりを作り、各まとまりで残す文書を決める。短い文の変更検知用の SimHash つき。",
    tags: ["dedup", "rag", "minhash"],
    aliases: [
      "重複除去",
      "近似重複",
      "MinHash",
      "LSH",
      "SimHash",
      "版違いの文書",
      "RAG の取り込み",
    ],
    caution:
      "表層の文字の重なりで判定する（言い換えた文書は検出しない）。しきい値はデータで確かめて決める。",
  },
  {
    name: "languageDetect",
    title:
      "言語の判定（日本語・中国語・韓国語・英語ほか）と言語ごとの区間への分割",
    group: "ai",
    purpose:
      "文字の種類の割合とよく出る単語で言語を判定し（日本語と中国語はかなと漢字の手がかりで区別、中国語は簡体字・繁体字の手がかりも）、URL・コード・数字は数えない。日英混在の文を言語ごとの区間に分ける。",
    tags: ["language", "i18n", "routing"],
    aliases: [
      "言語判定",
      "言語検出",
      "多言語の振り分け",
      "回答の言語チェック",
      "日本語判定",
    ],
    caution:
      "短い文・固有名詞だけの文は判定できないことがある。かなの無い漢字だけの文（日本語の見出しなど）は中国語と判定されうる。",
  },
  {
    name: "groundingCheck",
    title: "回答の根拠の無い値の検出（数値・日付・固有名詞が資料にあるか）",
    group: "ai",
    purpose:
      "生成された回答から数値（表記ゆれ・万・千を正規化）・日付（和暦を含む）・固有名詞らしい語を取り出し、RAG で渡した資料に同じ値があるかを調べる。資料との語の重なりが少ない文も挙げる。",
    tags: ["hallucination", "rag", "verification"],
    aliases: [
      "ハルシネーション",
      "根拠の確認",
      "事実確認",
      "グラウンディング",
      "数値の検証",
      "幻覚の検出",
    ],
    caution:
      "値が資料にあっても文脈が正しいとは限らない。言い換えた事実は検出しない。最終判断は人か別の検証で行う。",
  },
  {
    name: "llmRateLimiter",
    title:
      "LLM API の流量制御（リクエスト数・入力 / 出力トークン数・応答ヘッダーとの同期）",
    group: "ai",
    purpose:
      "1 分あたりのリクエスト数・入力トークン・出力トークンのトークンバケットで、見積もりを予約してから呼び出し、実際の使用量で精算する。到着順に通し、anthropic-ratelimit-* ヘッダーで残量を合わせ、retry-after の間は全体を止める。",
    tags: ["rate-limit", "claude", "throughput"],
    aliases: [
      "レート制限",
      "流量制御",
      "TPM",
      "RPM",
      "429 対策",
      "トークン数の上限",
    ],
    caution:
      "プロセス内の制御。複数台で共有するには Redis などで同じ考え方を実装する。ヘッダー名は 2026-11 時点のドキュメントによる。SDK の自動再試行（429）と併用する。",
  },
  {
    name: "messageBatches",
    title:
      "Claude の Message Batches の前後処理（依頼の分割・custom_id・結果の突き合わせ・再試行）",
    group: "ai",
    purpose:
      "項目から custom_id 付きの依頼を作り（形式と重複の検査・使えない ID の置き換え・10 万件 / 256 MB での分割・バッチで使えない指定の検出）、順不同の結果を元の項目へ戻して種類ごとに分け、使用量を合計し、再試行する項目と直す必要がある項目を分ける。",
    tags: ["claude", "batch", "cost"],
    aliases: [
      "バッチ API",
      "Message Batches",
      "一括処理",
      "非同期処理",
      "料金半額",
      "custom_id",
    ],
    caution:
      "API の呼び出し（create / retrieve / results）は @anthropic-ai/sdk で行う。上限・使えない指定は 2026-11 時点のドキュメントによる。結果は作成から 29 日で取得できなくなる。",
  },
  {
    name: "classifierMetrics",
    title:
      "LLM の分類の評価（混同行列・適合率 / 再現率 / F1・κ・信頼区間・McNemar 検定）",
    group: "ai",
    purpose:
      "正解ラベルと予測から混同行列・ラベルごとの適合率 / 再現率 / F1・マクロ / 加重平均・判定保留のカバー率・Cohen の κ・正解率の Wilson 信頼区間を出し、2 つのプロンプト・モデルの差を McNemar 検定で比べる。",
    tags: ["evaluation", "classification", "metrics"],
    aliases: [
      "分類の評価",
      "混同行列",
      "F1",
      "適合率",
      "再現率",
      "カッパ係数",
      "McNemar",
      "プロンプトの比較",
    ],
    caution:
      "評価データの偏り（ラベルの比率・難易度）で結果が変わる。小さなデータでの差は信頼区間・検定の結果と合わせて判断する。",
  },
  {
    name: "fakeClock",
    title:
      "テスト用の時計とタイマー（setTimeout / setInterval を時刻順に実行・async の処理も進める・無限ループの検出）",
    group: "data",
    purpose:
      "グローバルを書き換えずに、時計を受け取るコードへ偽の時計を渡して、再試行の間隔・有効期限・定期実行を実時間を待たずに確かめる。tickAsync は各タイマーの間で Promise の続きを流すので await を挟む処理も順に進む。",
    tags: ["テスト", "testing", "fake-timers", "clock"],
    aliases: [
      "偽の時計",
      "フェイクタイマー",
      "時刻固定",
      "fake timers",
      "useFakeTimers",
      "時間を進める",
      "テストの時刻",
    ],
    caution:
      "Date.now や setTimeout を直接呼ぶコードには効かない（時計を引数で受け取る作りにする）。グローバルごと差し替えるなら vitest の vi.useFakeTimers を使う。マイクロタスクは一定回数だけ流すので、深い Promise の連鎖は flushMicrotasks の回数を増やす。",
  },
  {
    name: "billingTerms",
    title:
      "請求の締め日と支払サイトの計算（月末締め翌月末払い・20日締め翌々月10日払い・休日の前倒し/後ろ倒し・請求期間）",
    group: "japan",
    purpose:
      "取引日から、属する請求の締め日・請求期間（前回締めの翌日〜今回締め）・支払期日を出す。月末/31日締めの2月、月に無い支払日の丸め、土日と祝日・休業日の翌営業日/前営業日への補正、「20日締め翌月末払い」の表記の解釈に対応する。",
    tags: ["請求", "締め日", "支払サイト", "経理"],
    aliases: [
      "締め日 計算",
      "月末締め翌月末払い",
      "支払期日",
      "支払条件",
      "請求期間",
      "支払サイト",
      "入金予定日",
      "翌月払い",
      "請求 月末締め 翌月払い",
      "請求 締め日 計算",
    ],
    caution:
      "日付は YYYY-MM-DD の文字列（時刻・タイムゾーンは扱わない）。祝日は isHoliday に渡す（日本の祝日部品と組み合わせる）。契約ごとの特約（支払日が休日のときの扱いなど）は契約書で確認する。",
  },
  {
    name: "leaseLock",
    title:
      "分散ロック（期限つきリース・フェンシングトークン・更新と解放・Redis 用 Lua）",
    group: "infra",
    purpose:
      "定期ジョブの二重実行・リーダー選出・在庫引当の排他に使う、期限つきのロック。持ち主と token が一致するときだけ更新・解放でき、期限切れのあとに古い持ち主が動いても token（単調増加）を下流で比較して書き込みを拒否できる。保存先は LockStore を実装して差し替える（メモリ版と Redis の Lua を同梱）。",
    tags: ["排他制御", "分散ロック", "Redis", "ジョブ"],
    aliases: [
      "分散ロック",
      "Redis 分散ロック",
      "排他ロック",
      "リース",
      "フェンシングトークン",
      "二重実行防止",
      "リーダー選出",
      "distributed lock",
      "Redlock",
      "SETNX",
    ],
    caution:
      "メモリ版は単一プロセス用。複数台では Redis / DB で LockStore を実装する（単一の Redis ノードでの原子性が前提。フェイルオーバーで失われうるので、重要な書き込みは必ず token の比較で守る）。処理が ttl を超えそうなら renew する。",
  },
  {
    name: "abExperiment",
    title:
      "A/B テストの割り付けと判定（ユーザーごとに固定の群分け・2 群の割合の検定と信頼区間・必要人数・割り付けの偏り SRM）",
    group: "data",
    purpose:
      "ユーザー ID と実験キーから常に同じ群へ重みつきで割り付け、終了後に 2 群の成果率の差を検定（両側 z 検定・信頼区間・相対改善率）する。開始前の必要人数の計算と、割り付けの偏り（Sample Ratio Mismatch）の検査も含む。",
    tags: ["ABテスト", "実験", "統計", "分析"],
    aliases: [
      "ABテスト",
      "ABテスト 統計",
      "A/Bテスト",
      "スプリットテスト",
      "有意差",
      "サンプルサイズ",
      "SRM",
      "コンバージョン 検定",
      "実験 割り付け",
    ],
    caution:
      "検定は割合（成果の有無）の 2 群比較のみ。多数の指標・群・途中経過の覗き見（早期終了）は有意水準が崩れるので、事前に人数と期間を決める。p 値の近似は誤差 1e-6 程度。",
  },
  {
    name: "retirementIncome",
    title:
      "退職金の退職所得控除・退職所得・所得税の源泉徴収額（勤続年数の端数切り上げ・勤続 5 年以下の特例・復興特別所得税）",
    group: "japan",
    purpose:
      "入社日・退職日から勤続年数（1 年未満切り上げ）を数え、退職所得控除額（20 年以下は 40 万円 × 年数・最低 80 万円、20 年超は 800 万円 + 70 万円 × 超過年数、障害退職は +100 万円）を引いて退職所得を求める。勤続 5 年以下の役員等は 2 分の 1 なし、一般従業員は 300 万円超の部分に 2 分の 1 を適用しない。所得税の速算表と復興特別所得税 2.1% で源泉徴収額を出す。",
    tags: ["退職金", "退職所得", "源泉徴収", "所得税", "人事・給与"],
    aliases: [
      "退職金 計算",
      "退職所得控除",
      "退職金 税金",
      "勤続年数 計算",
      "退職金 源泉徴収",
      "退職所得の源泉徴収票",
      "退職金 勤続年数 計算",
      "退職手当 所得税",
      "復興特別所得税",
    ],
    caution:
      "税制は改正されるため、適用年分の国税庁の資料（退職所得の源泉徴収税額の速算表・通達）で確認する。「退職所得の受給に関する申告書」の提出がない場合の 20.42% 源泉、過去の退職手当との通算（前年以前 4 年内・19 年内の重複期間の調整）は含まない。",
    verification:
      "退職所得控除・退職所得・速算表の区分の境界を、手計算の値と照合する同梱テストで確認。",
  },
  {
    name: "socialInsurance",
    title:
      "社会保険料の計算（標準報酬月額の等級判定・標準賞与額・健康保険／介護保険／厚生年金の労使折半と端数処理）",
    group: "japan",
    purpose:
      "報酬月額を等級表（引数で渡す）に当てはめて標準報酬月額を決め、健康保険・介護保険（40〜64 歳）・厚生年金（70 歳未満）の保険料を労使で折半する。被保険者負担は 50 銭以下切り捨て・50 銭超切り上げ、事業主負担は総額から差し引く。標準賞与額（1,000 円未満切り捨て・上限）も求める。等級表の連続性の検査つき。",
    tags: ["社会保険料", "標準報酬月額", "健康保険", "厚生年金", "人事・給与"],
    aliases: [
      "社会保険料 計算",
      "標準報酬月額 等級",
      "健康保険料 厚生年金 計算",
      "社会保険料 折半",
      "賞与 社会保険料",
      "標準賞与額",
      "介護保険料 40歳",
      "社保 計算",
      "給与計算 社会保険",
    ],
    caution:
      "等級表・保険料率・賞与の上限は毎年（健康保険は都道府県・保険者ごと）変わるため、固定せず引数で渡す設計。協会けんぽ・日本年金機構の公表値で確認する。随時改定・定時決定・産前産後休業中の免除・月末退職時の資格喪失月の扱いは含まない。",
    verification:
      "等級の境界・折半の端数（50 銭ちょうど・超）・年齢の境界（39/40/64/65/69/70 歳）を手計算と照合する同梱テストで確認。",
  },
  {
    name: "withholdingTax",
    title:
      "給与・賞与の源泉徴収税額の算出（月額表・賞与の算出率表を引く・扶養親族等 7 人超の控除・社会保険料等控除後の金額）",
    group: "japan",
    purpose:
      "総支給額から社会保険料等と非課税の通勤手当を引いた金額で、国税庁の給与所得の源泉徴収税額表（月額表の甲欄）を扶養親族等の数で引く。7 人を超える場合は 1 人ごとの控除額を引く。賞与は前月の給与から算出率を引き、賞与（社会保険料等控除後）× 率を 1 円未満切り捨てで求める。表は引数で渡し、行の連続性を検査する。",
    tags: ["源泉徴収", "給与計算", "所得税", "賞与", "人事・給与"],
    aliases: [
      "源泉徴収税額表",
      "源泉徴収税額 計算",
      "給与 源泉所得税",
      "月額表 甲欄",
      "賞与 源泉徴収",
      "扶養親族等の数 税額",
      "給与計算 源泉",
      "社会保険料控除後の給与",
    ],
    caution:
      "税額表・算出率表は毎年のように改正されるため、このコードには固定せず、国税庁の公表値から作って渡す設計。乙欄・丙欄（日額表）・扶養控除等申告書が無い場合・前月に給与がない場合の賞与（月数で割る方式）・年末調整は含まない。",
    verification:
      "表の行の境界・扶養親族等の数の境界（7 人・8 人）・賞与の端数切り捨てを、手計算と照合する同梱テストで確認。",
  },
  {
    name: "residentTaxSchedule",
    title:
      "住民税（特別徴収）の月割り（年税額を 6 月〜翌 5 月の 12 回に分ける・6 月が端数を負担・年の途中の開始）",
    group: "japan",
    purpose:
      "年税額を 6 月分〜翌年 5 月分の 12 回に分ける。7 月〜翌年 5 月は 年税額 ÷ 12 を 100 円未満切り捨てした額、6 月分は残りの端数をまとめて負担する。年の途中から特別徴収を始める場合は、残りの月数で同じ規則で分ける。",
    tags: ["住民税", "特別徴収", "給与計算", "人事・給与"],
    aliases: [
      "住民税 特別徴収",
      "住民税 月割",
      "住民税 天引き",
      "個人住民税 給与天引き",
      "特別徴収税額 12回",
      "住民税 6月",
      "住民税 計算",
    ],
    caution:
      "年税額は市区町村から届く特別徴収税額の通知書の額を使う（所得・控除からの算出は含まない）。退職・転職時の一括徴収（普通徴収への切り替え）や、通知の変更（月額の再計算）は扱わない。",
    verification:
      "年税額が割り切れない場合・合計が年税額に一致すること・年の途中開始を、手計算と照合する同梱テストで確認。",
  },
  {
    name: "brokerFee",
    title:
      "不動産の仲介手数料の上限（売買: 200万円以下 5%・400万円以下 4%+2万円・超 3%+6万円／賃貸: 賃料 1 か月分・居住用は 0.5 か月分／800万円以下の低廉な空き家等の特例）",
    group: "japan",
    purpose:
      "売買の取引額から、宅地建物取引業法の報酬額の上限（税抜・税込）を出す。800 万円以下の低廉な空き家等は 30 万円（税抜）までの特例を使える。賃貸は賃料 1 か月分を上限に、居住用は承諾がなければ貸主・借主それぞれ 0.5 か月分までとして計算する。",
    tags: ["不動産", "仲介手数料", "宅建業法", "売買", "賃貸"],
    aliases: [
      "仲介手数料 上限",
      "仲介手数料 計算",
      "不動産 手数料",
      "媒介報酬",
      "仲介手数料 3%+6万",
      "賃貸 仲介手数料 0.5か月",
      "空き家 仲介手数料 30万円",
      "不動産 売買 手数料",
    ],
    caution:
      "報酬の上限額を示すもので、実際の額は契約で決まる。国土交通省の告示（報酬額の上限）は改正されるため確認する。広告料・代理の報酬・事業用の賃貸の権利金方式・消費税の課税関係は扱わない。",
    verification:
      "段階の境界・速算式との一致・低廉な空き家等の特例・賃貸の居住用の扱いを、手計算と照合する同梱テストで確認。",
  },
  {
    name: "inheritanceShare",
    title:
      "法定相続分の計算（配偶者と子・直系尊属・兄弟姉妹・代襲相続・半血の兄弟姉妹・相続放棄）",
    group: "japan",
    purpose:
      "家族の構成から、民法の法定相続分を約分した分数で求める。配偶者は常に相続人で、子（子が亡くなっていれば孫などが代襲）がいれば 2 分の 1、いなければ直系尊属と 3 分の 2、いなければ兄弟姉妹（亡くなっていれば甥・姪が一代限り代襲、半血は 2 分の 1）と 4 分の 3。相続放棄した人は初めからいなかったものとして扱い、遺産額に掛けた金額も出せる。",
    tags: ["相続", "法定相続分", "民法", "代襲相続"],
    aliases: [
      "法定相続分",
      "相続分 計算",
      "相続人 割合",
      "代襲相続",
      "相続 配偶者 子 割合",
      "兄弟姉妹 相続 半血",
      "相続放棄 相続分",
      "遺産分割 割合",
    ],
    caution:
      "法定相続分のみ。遺言・遺留分・特別受益・寄与分・相続欠格の判断・相続税の計算は扱わない（欠格や廃除は、亡くなった人と同じく代襲させる入力で表す）。端数の円の配分は遺産分割協議で決める。法律の判断は専門家に確認する。",
    verification:
      "代襲・再代襲・半血・放棄・順位ごとの合計が 1 になることを、手計算と照合する同梱テストで確認。",
  },
  {
    name: "personalTaxDeductions",
    title:
      "医療費控除・セルフメディケーション税制・ふるさと納税の寄附上限額の目安",
    group: "japan",
    purpose:
      "医療費控除（支払 − 補填 − min(10 万円, 所得の 5%)、上限 200 万円）、セルフメディケーション税制（購入額 − 補填 − 1.2 万円、上限 8.8 万円）、ふるさと納税で自己負担 2,000 円に収まる寄附額の上限の目安（住民税所得割額 × 20% ÷ (90% − 所得税の限界税率 × 1.021) + 2,000 円）を計算する。",
    tags: ["医療費控除", "ふるさと納税", "確定申告", "所得税", "住民税"],
    aliases: [
      "医療費控除 計算",
      "医療費控除 領収書 集計",
      "セルフメディケーション税制",
      "ふるさと納税 控除上限額 計算",
      "ふるさと納税 上限",
      "確定申告 控除",
      "寄附金控除 上限",
    ],
    caution:
      "制度は改正されるため、適用年分の国税庁・総務省の資料で確認する。ふるさと納税の上限は目安（住民税の特例控除の上限・所得税の控除の組み合わせの簡略化）で、正確な額は寄附先のシミュレーションで確認する。医療費控除の対象になる費用の判断・保険金の按分は呼び出し側で行う。",
    verification:
      "医療費控除の足切りの境界・上限・セルフメディケーションの上限・ふるさと納税の目安を、手計算と照合する同梱テストで確認。",
  },
  {
    name: "bookingConflicts",
    title:
      "予約の重複（ダブルブッキング）の検出（会議室・教室・座席・機材。後片付けの時間・同時利用数・新規予約の可否）",
    group: "data",
    purpose:
      "資源ごとに予約の時間帯の重なりを検出する。終了と次の開始が同時刻なら重ならない。利用後の清掃や移動の時間（buffer）を占有に含め、同時に使える数（capacity）を超えた期間と関わった予約 ID を返す。新しい予約を入れられるかは、その予約が関わる重複だけで判定する。",
    tags: ["予約", "ダブルブッキング", "スケジュール", "重複"],
    aliases: [
      "ダブルブッキング",
      "予約 重複 チェック",
      "会議室 予約 重複",
      "教室 割り当て 重複",
      "座席 予約 競合",
      "時間帯 重なり",
      "予約 衝突",
      "リソース予約",
      "機材 貸出 重複",
    ],
    caution:
      "計算だけで、同時に 2 人が予約を確定する競合は防げない。確定はデータベースの排他制約（範囲の排他・行ロック）または一意制約と併用する。時刻の単位（ミリ秒・分）と時差は呼び出し側でそろえる。",
    verification:
      "重なり・隣接・buffer・capacity・複数期間・新規予約の判定を、手計算と照合する同梱テストで確認。",
  },
  {
    name: "contractRenewal",
    title:
      "契約の自動更新と解約通知の期限（更新期間・月末の丸め・N 日前までの通知・期限切れの判定）",
    group: "japan",
    purpose:
      "契約の開始日・期間・自動更新・通知日数から、各更新期間の開始日・終了日・解約通知の期限を出す。今日の時点で、通知期限までの日数・状態（余裕あり・期限が近い・期限を過ぎて自動更新される・更新なしで終了）を返す。月末開始でも更新を重ねて日付がずれない。",
    tags: ["契約", "自動更新", "解約", "期限管理", "リマインド"],
    aliases: [
      "契約 自動更新 解約 期限 通知",
      "契約 更新日 管理",
      "解約 通知期限",
      "自動更新 解約期限",
      "契約期間 更新",
      "サブスク 解約予告",
      "賃貸 更新 通知",
      "契約管理",
      "更新通知 リマインド",
    ],
    caution:
      "契約書の定め（通知の到達日か発信日か・営業日の扱い・初回期間の特則）は案件ごとに違うため、通知日数と期限の数え方は契約書に合わせて確認する。暦の日付だけを扱い、時刻と時差は扱わない。",
    verification:
      "月末の丸め・更新を重ねた日付・通知期限の当日と翌日・更新なしの契約・開始前を、手計算と照合する同梱テストで確認。",
  },
  {
    name: "abcAnalysis",
    title:
      "ABC 分析（パレート分析。金額順の累積構成比で A・B・C に分ける・在庫・売上・出荷）",
    group: "data",
    purpose:
      "品目を金額の大きい順に並べ、足す前の累積構成比（A は 80% 未満、B は 95% 未満、それ以降が C）でランクを付ける。品目ごとの構成比・累積構成比と、ランクごとの品目数・金額の集計を返す。1 品目で閾値を超えても先頭は必ず A。",
    tags: ["ABC分析", "パレート", "在庫", "売上分析"],
    aliases: [
      "ABC分析 在庫",
      "パレート分析",
      "ABC分析 売上",
      "重点管理",
      "在庫 ランク付け",
      "商品 ランク A B C",
      "累積構成比",
      "パレート図",
    ],
    caution:
      "ランクの閾値（80/95%）は慣習で、案件に合わせて変える。売上だけでなく利益・出荷頻度など複数の軸（ABC×XYZ）での管理は呼び出し側で組み合わせる。",
    verification:
      "閾値の境界・同額の並び・1 品目が閾値を超える場合・金額がすべて 0 の場合を、手計算と照合する同梱テストで確認。",
  },
  {
    name: "expensePolicy",
    title:
      "経費精算の規程チェック（費目ごとの 1 件・1 日の上限・領収書が必要な金額・承認が必要な金額・日当の計算）",
    group: "japan",
    purpose:
      "経費の明細を、費目ごとの規程（1 件の上限・1 日の上限・領収書が必要になる金額・承認が必要な金額）に照らして、支払える金額（上限で切った額）と、規程に反した理由のコードを返す。1 日の上限は同じ費目・同じ日の明細を日付順に累計して判定する。職位ごとの日額表から日当も出す。",
    tags: ["経費精算", "規程", "出張", "日当", "経理"],
    aliases: [
      "経費精算 立替 上限 規程",
      "出張 日当 宿泊 規程",
      "経費 規程 チェック",
      "交際費 上限",
      "領収書 必要 金額",
      "旅費規程",
      "日当 計算",
      "経費 承認 金額",
      "経費精算 自動チェック",
    ],
    caution:
      "規程の内容（上限・領収書や承認の基準・日当の額）は会社ごとに違うため、引数で渡す設計。税務上の判断（交際費の損金算入限度・インボイスの要否・源泉徴収）は含まない。為替換算・消費税の按分は呼び出し側で行う。",
    verification:
      "1 件・1 日の上限（累計と翌日の分離）・領収書と承認のしきい値の境界・規程にない費目・日当を、手計算と照合する同梱テストで確認。",
  },
  {
    name: "bidEvaluation",
    title:
      "入札・見積比較の総合評価（価格点 + 技術点・最低価格方式／予定価格方式・失格（予定価格超え・最低制限価格未満）・同点処理）",
    group: "japan",
    purpose:
      "応札者ごとの価格と技術点から、価格点（最低価格 ÷ 価格 × 配点、または 1 − 価格 ÷ 予定価格）を求めて総合点を出し、順位を付ける。予定価格を超える応札と最低制限価格を下回る応札は失格にし、価格点の基準の最低価格からも除く。同点は価格の安いほうが上位。",
    tags: ["入札", "総合評価", "見積比較", "調達", "公共"],
    aliases: [
      "入札 落札 最低価格",
      "総合評価方式",
      "見積 比較 3社",
      "相見積もり 評価",
      "最低制限価格 失格",
      "予定価格 超過",
      "価格点 技術点",
      "調達 評価 採点",
      "プロポーザル 採点",
    ],
    caution:
      "価格点の式・配点・加算点の方式は発注者ごとの要綱で決まるため、案件の規程に合わせる。評価項目ごとの技術点の採点（評価者の合議・平均）は呼び出し側で行う。落札の判断は発注者の規程による。",
    verification:
      "価格点の丸め・方式の違い・失格が最低価格の基準に影響しないこと・同点と同順位を、手計算と照合する同梱テストで確認。",
  },
  {
    name: "rfmAnalysis",
    title:
      "RFM 分析（顧客ランク付け。最終購入からの日数・購入回数・金額を 1〜5 点にして、優良・安定・新規・見込み・離反の恐れ・休眠に分ける）",
    group: "data",
    purpose:
      "顧客ごとの最終購入日・購入回数・購入金額を、顧客どうしの順位で 1〜5 点（R は最近買った人ほど高得点）にし、3 桁のスコアとセグメント（優良・安定・新規・見込み・離反の恐れ・休眠・要フォロー）を返す。同値は中央順位で、全員が同じなら 3 点。",
    tags: ["RFM", "顧客分析", "マーケティング", "CRM"],
    aliases: [
      "RFM 分析 顧客 ランク",
      "顧客 ランク付け",
      "優良顧客 抽出",
      "休眠顧客 抽出",
      "デシル分析",
      "顧客セグメント",
      "CRM 分析",
      "リピーター 分析",
      "離反 予兆",
    ],
    caution:
      "点数は顧客どうしの相対順位（5 等分）で、金額の絶対的な基準ではない。セグメントの規則は一般的な目安なので、事業に合わせて調整する。購入履歴からの集計（回数・金額・最終購入日）は呼び出し側で行う。",
    verification:
      "5 分位の割り当て・同値・1 人のとき・セグメントの判定・入力の検査を、手計算と照合する同梱テストで確認。",
  },
  {
    name: "addressee",
    title:
      "宛名の敬称（様・御中・殿・先生の付け分けと重ね付けの防止・会社 → 部署 → 役職 氏名 様の並べ方）",
    group: "japan",
    purpose:
      "会社名・部署名・役職・氏名から、請求書・送付状・封筒の宛名の行を組み立てる。担当者がいれば氏名に「様」、いなければ会社・部署に「御中」を付け、すでに付いている敬称は重ねない。役職には敬称を付けない。名前の末尾の敬称を外す関数もある。",
    tags: ["宛名", "敬称", "ビジネス文書", "請求書"],
    aliases: [
      "敬称 様 御中 付与",
      "宛名 御中 様 使い分け",
      "宛名 作成",
      "御中 様 重複 防止",
      "封筒 宛名",
      "請求書 宛名",
      "送付状 宛先",
      "殿 先生 敬称",
      "ビジネス文書 敬称",
    ],
    caution:
      "氏名の姓名の分割・肩書きの順序の細かい慣習（官公庁・学校・複数名連名）は扱わない。「各位」は宛名の組み立てには使わない。英語の宛名（Mr./Ms./Dear）は対象外。",
    verification:
      "担当者の有無による様・御中の付け分け・重ね付けの除去・役職の扱い・不正な入力を、同梱テストで確認。",
  },
  {
    name: "glossaryTranslation",
    title:
      "翻訳の用語集（訳語の固定。翻訳前に用語を目印へ置き換えて戻す・禁止訳と訳語の抜けの検査）",
    group: "ai",
    purpose:
      "機械翻訳・LLM 翻訳の前後で、決まった訳語を守らせる。翻訳前に原文中の用語（長い語を優先）を目印に置き換え、翻訳後に決まった訳語へ戻し、目印が消えた用語は missing として返す。翻訳後は、原文にある用語の訳語が訳文にあるか・禁止訳が混じっていないかを検査する。",
    tags: ["翻訳", "用語集", "ローカライズ", "品質検査"],
    aliases: [
      "翻訳 用語集 固定 訳語",
      "用語集 翻訳 適用",
      "訳語 統一",
      "訳語 ゆれ 検査",
      "グロッサリー",
      "翻訳 禁止訳",
      "機械翻訳 用語 保護",
      "ローカライズ 用語統一",
    ],
    caution:
      "目印の置き換え方式は、翻訳器が目印を壊したり語順で活用が崩れたりすることがある（missing で検出し、再翻訳や人の確認に回す）。原語の活用形・複数形の自動対応はしない（必要な形を用語集に並べる）。",
    verification:
      "長い用語の優先・同じ用語の複数回・目印の消失・大文字小文字・正規表現の記号・禁止訳の検査を、同梱テストで確認。",
  },
  {
    name: "datasetSplit",
    title:
      "データセットの再現できる分割と層化抽出（IDのハッシュで学習/評価に分ける・グループ単位の漏れ防止・層の比率を保った抽出）",
    group: "ai",
    purpose:
      "項目を ID（またはグループ）のハッシュで比率どおりに分ける。乱数を使わないので、同じ入力・同じ salt なら毎回同じ結果で、データが増えても既存の振り分けは変わらない。同じグループ（同じ顧客・文書）は必ず同じ側に入る。層（ラベル・カテゴリ）の比率を保って n 件を選ぶ層化抽出は、端数を最大剰余法で配り、最低件数も指定できる。",
    tags: ["データセット", "評価", "機械学習", "サンプリング", "再現性"],
    aliases: [
      "評価 データセット 作成 ゴールデン",
      "学習 評価 分割",
      "train test split",
      "層化抽出",
      "サンプリング 層別",
      "データ漏れ 防止 グループ",
      "評価用 見本 選ぶ",
      "ホールドアウト",
      "再現可能 分割",
    ],
    caution:
      "ハッシュ分割は項目数が少ないと比率がずれる（グループが少ないときは特に）。時系列データは、時刻で分ける（未来を学習に入れない）ほうが適切なことが多い。個人情報を含む評価データの取り扱いは別途確認する。",
    verification:
      "ハッシュの偏り（連番の ID）・追加しても既存の振り分けが変わらないこと・グループの一貫性・最大剰余法の配分を、同梱テストで確認。",
  },
  {
    name: "llmRerank",
    title:
      "LLM による検索結果の再ランキング（候補に番号を振って並べ替え・出力の検査・失敗時は元の順序・上限と topK）",
    group: "ai",
    purpose:
      "検索で得た候補を、モデルに関連の高い順へ並べ替えさせる。候補には番号を振り、モデルには番号の並びだけを返させて、範囲外・重複・数値でないものを捨てて適用する。候補の本文は信頼できない入力として区切りの偽装を無効化する。出力が壊れた・呼び出しが失敗したときは元の順序のまま返し、返ってこなかった候補や上限を超えた候補は元の順序で後ろに付ける。",
    tags: ["再ランキング", "RAG", "検索", "LLM"],
    aliases: [
      "再ランキング クロスエンコーダ",
      "リランキング",
      "検索結果 並べ替え LLM",
      "rerank",
      "リランク",
      "関連度 順位付け",
      "RAG 精度 向上 並べ替え",
      "候補 絞り込み 順位",
    ],
    caution:
      "モデルの呼び出し（ask）は引数で渡す。候補が多いと遅く高くなるので、上位の数十件に絞ってから使う。専用の再ランキングモデル（クロスエンコーダ）の API を使う場合は、その応答の並びをそのまま使えばよく、この部品は不要。順位の位置による偏りがあるため、重要な用途では候補の並びを入れ替えた複数回の結果を統合する。",
    verification:
      "番号の検査・区切りの偽装の無効化・出力の読み取り・呼び出し失敗と出力不良の fallback・上限と topK を、同梱テストで確認。",
  },
  {
    name: "clusterPoints",
    title:
      "地図のピンのまとめ表示（ズームごとのクラスタリング・件数つきの丸・Web メルカトルの画面距離）",
    group: "data",
    purpose:
      "地図に出す大量のピンを、ズームレベルごとに画面上で近いものを 1 つの丸（件数・メンバー・平均位置）にまとめる。Web メルカトルの画面座標で、ID 順の起点から radiusPx 以内のピンをまとめるので、格子の境目で近いピンが分かれない。最大ズームではまとめずに返し、入力の順に依らず同じ結果になる。",
    tags: ["地図", "クラスタリング", "ピン", "位置情報", "店舗検索"],
    aliases: [
      "地図 ピン クラスタリング",
      "マーカー まとめ表示",
      "ピン 集約 ズーム",
      "店舗 地図 大量 ピン",
      "マーカークラスタ",
      "地図 件数 丸 表示",
      "位置情報 グルーピング",
    ],
    caution:
      "画面上の距離で判断するため、地図ライブラリのタイルサイズ（256px 前提）と合わない場合は radiusPx で調整する。数万件を超える場合は、事前にサーバー側で範囲を絞るか、空間インデックス（R-tree）を使う。日付変更線をまたぐ範囲は別々に扱う。",
    verification:
      "ズームごとのまとまり・格子の境目・平均位置・最大ズーム・件数の合計・不正な入力を、同梱テストで確認。",
  },
  {
    name: "certExpiry",
    title:
      "TLS 証明書の有効期限の監視（期限までの日数・警告と危険の段階・複数ホストの一括確認・自動更新の停止の検知）",
    group: "infra",
    purpose:
      "ホストへ TLS で接続して証明書の期限・発行者・SAN を読み、期限までの日数と段階（ok・warning・critical・expired）を返す。期限切れや自己署名でも読める。複数のホストをまとめて調べ、接続できないホストは error に入れて全体は止めない。Let's Encrypt の自動更新が止まっていないかの確認に使う。",
    runtime: "node",
    tags: ["証明書", "TLS", "監視", "Let's Encrypt", "運用"],
    aliases: [
      "Let's Encrypt 証明書 自動更新 監視",
      "SSL 証明書 期限 チェック",
      "証明書 有効期限 通知",
      "証明書 期限切れ 防止",
      "TLS 期限 監視 スクリプト",
      "HTTPS 証明書 残り日数",
      "証明書 更新 忘れ",
    ],
    caution:
      "Node.js 標準の node:tls が必要（Workers では使えない）。証明書の検証（信頼できる発行元か・ホスト名が合うか）は authorized と authorizationError で返すだけで、接続は止めない。通知（メール・Slack）は呼び出し側で行う。SNI が必要なホストは servername を指定する。",
    verification:
      "段階の境界・直前の日数・文字列の日時・ローカルの TLS サーバーへの接続（自己署名・SAN・期限）・タイムアウト・接続不能ホストの扱いを、同梱テストで確認。",
  },
  {
    name: "affectedPackages",
    title:
      "モノレポの CI で影響を受けるパッケージだけを選ぶ（変更ファイルから依存先まで・ビルド順・ルート設定の変更は全体）",
    group: "infra",
    purpose:
      "git diff --name-only の変更ファイル一覧から、変更を含むパッケージと、それに依存するパッケージ（推移的）を、依存される側が先の順（ビルド順）で返す。ロックファイル・共通の tsconfig・CI の定義が変わったときは全パッケージを対象にし、ドキュメントなどは無視する。依存の循環・存在しない依存先は拒否する。",
    tags: ["モノレポ", "CI", "ビルド", "変更検知", "GitHub Actions"],
    aliases: [
      "GitHub Actions キャッシュ モノレポ 変更 検知",
      "モノレポ 変更 パッケージ 検知",
      "影響範囲 ビルド",
      "変更 あった パッケージ だけ テスト",
      "turbo affected",
      "nx affected 代わり",
      "CI 高速化 モノレポ",
      "paths-filter 代わり",
    ],
    caution:
      "パッケージの一覧と依存（package.json の dependencies から作る）は呼び出し側で用意する。ファイル単位の細かい依存（ルートの設定ファイルを読むパッケージなど）は globalPatterns で全体扱いにして安全側に倒す。Turborepo・Nx を使っているなら、その affected 機能のほうが精密。",
    verification:
      "依存の推移・ビルド順・ルート設定の全体扱い・無視するファイル・ディレクトリの前方一致の落とし穴・循環の拒否を、同梱テストで確認。",
  },
  {
    name: "ledgerSearch",
    title:
      "電子取引データの検索（電子帳簿保存法の検索要件・取引年月日と金額の範囲指定・取引先・2 項目以上の組み合わせ）",
    group: "japan",
    purpose:
      "請求書・領収書などの電子取引データを、取引年月日（範囲）・取引金額（範囲）・取引先（全角半角・大文字小文字・株式会社の違いを吸収した部分一致）で検索する。複数の条件はすべて満たすものだけを返し、最低いくつの検索項目を必須にするかを指定でき、不正な日付・範囲の逆転・数値でない金額は拒否する。",
    tags: ["電子帳簿保存法", "電子取引", "経理", "検索"],
    aliases: [
      "電子帳簿保存法 タイムスタンプ 検索要件",
      "電子帳簿保存法 検索",
      "電帳法 検索要件",
      "電子取引 データ 保存 検索",
      "取引年月日 取引金額 取引先",
      "請求書 検索 範囲指定",
      "電帳法",
    ],
    caution:
      "電子帳簿保存法の要件のうち検索機能（日付・金額・取引先、範囲指定、2 項目以上の組み合わせ）の部分だけ。タイムスタンプ・訂正削除の履歴・事務処理規程・ディスプレイ等の備え付けは含まない。要件の最終判断は税理士・国税庁の資料で確認する。",
    verification:
      "日付・金額の範囲の境界・取引先の表記ゆれ・AND 条件・項目数の下限・不正入力の拒否を、同梱テストで確認。",
  },
  {
    name: "emailSuppression",
    title:
      "メール配信の停止リスト（ハードバウンス・ソフトバウンスの回数・苦情・配信停止から送ってはいけない宛先を判定）",
    group: "integration",
    purpose:
      "メールのイベント（ハードバウンス・ソフトバウンス・苦情・配信停止・配信成功）を時刻順に処理し、停止すべきアドレスと理由を返す。ハードバウンス・苦情・配信停止は 1 回で、ソフトバウンスは期間内に規定回数で停止し、配信成功で回数は戻る。送信前の宛先一覧から停止対象・重複・形式不正を除く。",
    tags: ["メール", "バウンス", "配信停止", "送信リスト"],
    aliases: [
      "バウンス メール 送信停止 リスト",
      "メール 配信停止 リスト unsubscribe",
      "bounce 処理",
      "苦情 complaint メール",
      "suppression list",
      "配信停止 管理",
      "SES バウンス 処理",
      "宛先 除外",
    ],
    caution:
      "メールサービス（SES・SendGrid など）の通知の受信と署名検証、停止リストの保存は利用先で行う。配信停止リンクの署名付きトークンや、同意の記録は含まない。特定電子メール法などの法令対応は別途確認する。",
    verification:
      "即停止の種類・ソフトバウンスの期間と回数・配信成功での回復・時刻順の処理・宛先の絞り込み・不正入力の拒否を、同梱テストで確認。",
  },
  {
    name: "rateLimitWindow",
    title:
      "レート制限の判定（トークンバケット・スライディングウィンドウ・状態を渡して返す純粋関数・RateLimit と Retry-After ヘッダー）",
    group: "infra",
    purpose:
      "API の呼び出し回数制限の判定を、保存先に依存しない純粋関数で提供する。トークンバケット（バースト許容と毎秒の補充・コスト指定）と、直前の窓の件数を重なり分だけ足すスライディングウィンドウ（窓の境目で倍通さない）を、現在の状態と時刻から「許可か・次の状態・待ち時間・残り」で返す。RateLimit-* と Retry-After のヘッダー値も作る。",
    tags: ["レート制限", "API", "Redis", "スロットリング"],
    aliases: [
      "レート制限 スライディングウィンドウ Redis",
      "API 回数制限",
      "トークンバケット",
      "sliding window",
      "rate limit 判定",
      "リクエスト 制限 1 分 100 回",
      "429 Retry-After",
      "スロットリング",
    ],
    caution:
      "状態の保存と、複数サーバー間での原子的な更新（Redis の Lua スクリプト・トランザクション）は利用先で行う。キー（ユーザー・IP）の決め方、プロキシ越しの IP の取り方は含まない。スライディングウィンドウは近似で、厳密なログ方式ではない。",
    verification:
      "容量・補充・巻き戻し・窓の境目の重み・2 窓以上空いた場合・ヘッダーを、同梱テストで確認。",
  },
  {
    name: "parcelShipping",
    title:
      "宅配便の運賃計算（3 辺合計と重量の大きい方の区分・地域別の料金表・容積重量・クール便などの加算・複数個口）",
    group: "japan",
    purpose:
      "荷物の縦・横・高さと重量から、3 辺合計のサイズ区分と重量区分のうち大きい方を選び、発送先の地域の料金表から運賃を引く。容積重量（軽くて大きい荷物）の係数、クール便などの加算、複数個口の合計に対応し、取り扱えない大きさ・料金表にない地域や区分は拒否する。",
    tags: ["送料", "宅配便", "物流", "EC"],
    aliases: [
      "送料 計算 地域 重量 サイズ 別",
      "宅配便 運賃 サイズ 重量 地域別 料金表",
      "送料 表 サイズ 区分",
      "3辺合計 サイズ 送料",
      "容積重量",
      "配送料 計算",
      "運賃 計算 荷物",
      "ヤマト 佐川 送料",
    ],
    caution:
      "料金表と区分は運送会社・契約ごとに異なり改定もあるため、最新の表を引数で渡す（数値は持たない）。送料無料のしきい値・税の計算はカート側の部品で行う。離島・時間指定・代引き手数料などの加算は surcharge で渡す。",
    verification:
      "区分の境界・重量とサイズのどちらで決まるか・地域差・容積重量・複数個口・不正入力の拒否を、同梱テストで確認。",
  },
  {
    name: "depositSettlement",
    title:
      "賃貸の敷金精算（原状回復の借主負担・経過年数での価値の減少・通常損耗は貸主・未払い家賃・返還額と追加請求）",
    group: "japan",
    purpose:
      "退去時の原状回復の費用を、借主の故意・過失（借主負担）・通常損耗や経年劣化（貸主負担）・按分に分け、耐用年数を指定した内装や設備は入居期間に応じて定額法で価値を減らして（最終 1 円）借主の負担額を出す。敷金から借主負担と未払い家賃を引いた返還額を求め、足りなければ追加の請求額にする。",
    tags: ["賃貸", "敷金", "原状回復", "不動産"],
    aliases: [
      "賃貸 家賃 日割り 更新料 敷金 精算",
      "敷金 返還 計算",
      "原状回復 費用 負担",
      "退去 精算",
      "クロス 張替え 経過年数",
      "ガイドライン 原状回復",
      "敷金 精算 経年劣化",
      "退去 費用 借主 貸主",
    ],
    caution:
      "耐用年数と負担区分（何が借主の過失か）は、国土交通省のガイドラインや契約の特約を見て呼び出し側で決める。特約の有効性・消費者契約法上の判断・少額訴訟などの法的判断は含まない。消費税や、入居期間中の修繕費の扱いは別途確認する。",
    verification:
      "経過年数による減額と下限 1 円・借主負担と貸主負担の区分・按分・敷金不足の追加請求・不正入力の拒否を、同梱テストで確認。",
  },
  {
    name: "gpaCalc",
    title:
      "成績の GPA 計算（点数から秀優良可・グレードポイント・単位数で重み付け・取得単位・学期ごとと通算）",
    group: "japan",
    purpose:
      "科目ごとの点数と単位数から、評定（秀・優・良・可・不可）とグレードポイントを引き、単位数で重み付けした GPA、GPA の分母になる単位数、合格した科目の取得単位数を出す。学期ごとと通算を出し、評価対象外の科目（履修取消など）は除く。評定の境界とポイントは学校の規程の表に差し替えられる。",
    tags: ["学校", "成績", "GPA", "教育"],
    aliases: [
      "学校 成績 評定 平均 GPA 計算",
      "GPA 計算",
      "成績 評定 秀 優 良 可",
      "単位 取得 計算",
      "グレードポイント",
      "学期 成績 平均",
      "評定平均",
      "成績表 集計",
    ],
    caution:
      "評定の境界・ポイント・不可を GPA の分母に含めるかなどは学校ごとの規程で異なる（既定は 100 点満点の一般的な表で、不可は分母に含める）。再履修の扱い（置き換え・最高点採用）、高校の評定平均（5 段階）の表は呼び出し側で表を渡す。進級・卒業の判定は含まない。",
    verification:
      "評定の境界・単位数での重み付け・不可の扱い・評価対象外・学期別と通算・表と桁数の差し替え・不正入力の拒否を、同梱テストで確認。",
  },
  {
    name: "feeWithholding",
    title:
      "報酬・料金等の源泉徴収（原稿料・デザイン料・講演料・士業の報酬・10.21% と 100 万円超の 20.42%・消費税の区分・振込額）",
    group: "japan",
    purpose:
      "フリーランスや士業への報酬の支払いで、源泉徴収税額と振込額を求める。復興特別所得税を含む 10.21%、1 回の支払いが 100 万円を超える部分は 20.42%（円未満切り捨て）。請求書で消費税を区分していれば税抜の金額だけが対象で、司法書士などの特例（1 万円を引いてから 10.21%）にも対応する。税率としきい値は引数で差し替えられる。",
    tags: ["源泉徴収", "報酬", "フリーランス", "経理"],
    aliases: [
      "報酬 源泉徴収 10.21% 士業 デザイナー",
      "源泉 報酬 士業 10.21% 計算",
      "原稿料 源泉",
      "講演料 源泉徴収",
      "外注費 源泉徴収 計算",
      "フリーランス 支払い 源泉",
      "100万円超 20.42%",
      "報酬料金 源泉所得税",
    ],
    caution:
      "源泉徴収の対象になる報酬の種類（業務委託の全てが対象ではない）、同一人への複数回の支払い、2037 年末までの復興特別所得税の期限は、国税庁の資料と税理士に確認する。給与・賞与の源泉徴収は別の部品（withholdingTax）。支払調書の作成は含まない。",
    verification:
      "10.21% と切り捨て・100 万円ちょうどと超過・消費税の区分・士業の特例・税率の差し替え・不正入力の拒否を、同梱テストで確認。",
  },
  {
    name: "overtimeLimits",
    title:
      "時間外労働の上限チェック（36 協定・月 45 時間・年 360 時間・特別条項の年 720 時間・単月 100 時間未満・2〜6 か月平均 80 時間・年 6 回）",
    group: "japan",
    purpose:
      "月ごとの法定時間外労働と法定休日労働の時間（最大 12 か月）から、原則の上限（月 45 時間・年 360 時間）と、特別条項があっても超えられない上限（年 720 時間・時間外＋休日が単月 100 時間未満・2〜6 か月の平均 80 時間以下・45 時間超は年 6 回まで）への違反を一覧にする。特別条項で許される違反と、協定があっても違反になるものを分けて返す。",
    tags: ["労務", "36協定", "残業", "労働時間"],
    aliases: [
      "時間外労働 36協定 上限 チェック",
      "36協定 特別条項",
      "残業 上限 月45時間",
      "時間外 年720時間",
      "休日労働 100時間 未満",
      "複数月 平均 80時間",
      "残業 上限規制",
      "働き方改革 残業",
    ],
    caution:
      "2019 年 4 月（中小企業は 2020 年 4 月）施行の数値（引数で差し替え可）。建設・運送・医師などの猶予・適用除外の業種は上限が異なる（運転者は driverHours を参照）。法定時間外・法定休日労働の時間そのものの集計は別の部品（労働時間の集計）で行う。法的判断は社労士に確認する。",
    verification:
      "月 45 時間の境界・年 360 時間・休日の数え方・100 時間と平均 80 時間・年 6 回と 720 時間・不正入力の拒否を、同梱テストで確認。",
  },
  {
    name: "commissionPlan",
    title:
      "歩合給・インセンティブの計算（売上の段階の率・累進と全額方式・目標達成のボーナス・上限と保証額・返品の戻し）",
    group: "japan",
    purpose:
      "営業の歩合・販売手当を、売上に対する段階の率で計算する。超えた分だけ高い率にする累進方式と、到達した段階の率を売上全額にかける方式を選べ、目標達成率でのボーナス、歩合の上限、保証の最低額、返品・解約による戻し（支払った歩合の実効率で次回から引く額）を含む。円未満は切り捨て。",
    tags: ["歩合", "インセンティブ", "営業", "給与"],
    aliases: [
      "歩合給 インセンティブ 売上 段階 率",
      "営業 報酬 計算",
      "コミッション 計算",
      "販売手当",
      "目標達成 ボーナス",
      "インセンティブ 設計",
      "売上 連動 報酬",
      "クローバック 返品 歩合",
    ],
    caution:
      "歩合給の最低賃金・割増賃金の算定（歩合給の時間外手当は別計算）・社会保険料の対象は含まない。報酬の設計（評価期間・按分・共同成績）は会社の規程に従う。業務委託の報酬なら源泉徴収（feeWithholding）も確認する。",
    verification:
      "累進と全額方式の境界・達成率ボーナス・上限と保証額・返品の戻し・マイナス売上・不正な段階設定の拒否を、同梱テストで確認。",
  },
  {
    name: "allergenLabel",
    title:
      "アレルゲン表示（加工品の中身まで集計・「一部に小麦・乳を含む」の一括表示・混入の可能性・利用者のアレルゲンとメニューの突き合わせ）",
    group: "japan",
    purpose:
      "料理・商品の原材料（加工品の中身を入れ子で含む）から含まれるアレルゲンを集計し、表示義務の品目と推奨などを分けて、「（一部に小麦・乳を含む）」の一括表示と、同じ設備を使う他の品目による混入の可能性の注意書きを作る。利用者のアレルゲンとメニューの各料理を突き合わせ、食べられない・要確認・安全に分ける。品目の一覧は引数で差し替えられる。",
    tags: ["アレルギー", "食品表示", "給食", "飲食"],
    aliases: [
      "給食 アレルゲン 28品目 表示",
      "アレルギー 表示 原材料",
      "アレルゲン 一括表示",
      "給食 アレルギー 対応 メニュー",
      "コンタミ 混入 可能性",
      "特定原材料 表示",
      "食物アレルギー 判定",
      "メニュー アレルギー 絞り込み",
    ],
    caution:
      "表示義務の品目（特定原材料）と推奨品目は食品表示基準の改正で変わるため、最新の告示を確認して引数で渡す（既定の一覧は一例）。加工品の原材料は仕入先の規格書・表示から入力する前提で、この部品は判定の補助。重篤なアレルギーの最終確認は人（栄養士・店舗）が行う。代替表記（卵白・マヨネーズなど）の自動判定は含まない。",
    verification:
      "入れ子の集計・義務と推奨の分類・混入の可能性・利用者との突き合わせ・品目の差し替え・深すぎる入れ子の拒否を、同梱テストで確認。",
  },
  {
    name: "overtimePay",
    title:
      "割増賃金（残業代）の計算（月給から時間単価・月平均所定労働時間・時間外 25%・深夜・休日 35%・月 60 時間超 50%・重なる割増）",
    group: "japan",
    purpose:
      "月給から 1 時間あたりの基礎賃金（月平均所定労働時間 = (365 − 年間休日) × 所定時間 ÷ 12 で割る）を出し、時間外 25%・深夜 25%・法定休日 35%・月 60 時間を超えた時間外 50% の割増賃金を、重なる割増（時間外かつ深夜など）を足して計算する。年俸・月給の時給換算にも使え、割増率は引数で差し替えられる。",
    tags: ["残業代", "割増賃金", "給与", "労務"],
    aliases: [
      "日割り 年俸 月給 残業 単価 換算",
      "残業代 計算",
      "時給 換算 月給",
      "月平均所定労働時間",
      "割増賃金 深夜 休日",
      "月60時間超 50%",
      "年俸 時給 換算",
      "基礎賃金 手当 除外",
    ],
    caution:
      "基礎賃金から除ける手当（家族・通勤・別居・子女教育・住宅・臨時・1 か月を超える期間ごと）は呼び出し側で除いた金額を渡す。固定残業代・変形労働時間制・裁量労働制・管理監督者の扱い、法定内残業（割増なし）は含まない。時間外・深夜・休日の時間の集計は労働時間の集計の部品で行う。法的判断は社労士に確認する。",
    verification:
      "月平均所定労働時間・基礎賃金・重なる割増・月 60 時間の境界と深夜との重なり・率の差し替え・不正入力の拒否を、同梱テストで確認。",
  },
  {
    name: "propertyTaxProration",
    title:
      "不動産売買の固定資産税の日割り精算（引渡日以降を買主が負担・1/1 起算と 4/1 起算・365 日と実日数・円未満の扱い）",
    group: "japan",
    purpose:
      "年税額（固定資産税・都市計画税）と引渡日から、売主と買主の負担日数と、買主が売主に支払う精算金を出す。起算日は 1/1（関東式）と 4/1（関西式）、日割りの分母は実日数と 365 日を選べ、引渡日を買主の初日として数える。買主の分を円未満切り捨てにして、売主と買主の合計が年税額と一致する。",
    tags: ["不動産", "固定資産税", "売買", "精算"],
    aliases: [
      "固定資産税 日割り 精算 売買",
      "固定資産税 清算金",
      "固定資産税 精算 引渡し",
      "都市計画税 日割り",
      "不動産 売買 税 精算",
      "決済 日割り 固定資産税",
      "関東式 関西式 固定資産税",
      "公租公課 精算",
    ],
    caution:
      "精算は法律上の義務ではなく売買契約の取り決め（慣習）で、起算日・分母・引渡日を負担に含めるかは契約書に従う。年税額は課税明細書の数値を使う（途中の評価替え・減免・新築軽減は反映しない）。消費税は建物の精算金に課税されないので扱わない。",
    verification:
      "1/1 と 4/1 起算・引渡日の数え方・年の境界・うるう年と 365 日・円未満の切り捨てと合計の一致・不正入力の拒否を、同梱テストで確認。",
  },
  {
    name: "quickTaxTable",
    title:
      "速算表による税額計算（相続税・贈与税・税率×金額−控除額・相続税の基礎控除と総額・法定相続分での仮の税額）",
    group: "japan",
    purpose:
      "「税率 × 金額 − 控除額」の速算表から税額を出す（境界は以下の区分・円未満切り捨て）。相続税では、基礎控除（3,000 万円 + 600 万円 × 法定相続人の数）を引いた課税遺産総額を法定相続分で分けて税額を出し、合計して相続税の総額にする。贈与税などほかの超過累進の表にも使え、表は引数で渡す（相続税・贈与税の例の表つき）。",
    tags: ["相続税", "贈与税", "速算表", "税額"],
    aliases: [
      "相続税 基礎控除 税額 速算表",
      "贈与税 暦年課税 速算表",
      "相続税 計算",
      "贈与税 計算",
      "相続税の総額",
      "速算表 税率 控除額",
      "法定相続分 税額",
      "基礎控除 600万円 法定相続人",
    ],
    caution:
      "表（EXAMPLE_）は動作確認用で、改正に備え最新の国税庁の表で差し替える。配偶者の税額軽減・未成年者控除・2 割加算・相続時精算課税・生前贈与の加算・小規模宅地の特例などは含まない（各人の実際の納付額は総額を取得割合で按分して別途計算）。申告・納税の判断は税理士に確認する。",
    verification:
      "速算表の境界と連続性・基礎控除・法定相続分での総額・遺産が基礎控除以下・不正な表と相続分の拒否を、同梱テストで確認。",
  },
  {
    name: "socialBenefits",
    title:
      "社会保険の給付額の目安（傷病手当金・育児休業給付金・失業保険の基本手当・賃金日額の上限と下限・給付率は引数）",
    group: "japan",
    purpose:
      "傷病手当金（標準報酬月額の平均 ÷ 30 × 2/3）、育児休業給付金（休業前 6 か月の賃金 ÷ 180 の賃金日額 × 日数 × 67%、180 日以降は 50%・上限と下限で頭打ち）、失業保険の基本手当（賃金日額の区分ごとの給付率・日額の上限）の金額の目安を出す。上限・下限・給付率の表は毎年改定されるため、すべて引数で渡す。",
    tags: ["社会保険", "給付金", "育児休業", "失業保険"],
    aliases: [
      "育休 産休 給付金 計算 雇用保険",
      "失業保険 基本手当 日額 給付日数",
      "傷病手当金 日額 計算",
      "育児休業給付金 計算",
      "賃金日額 上限 下限",
      "雇用保険 給付",
      "健康保険 傷病手当",
      "基本手当日額",
    ],
    caution:
      "上限・下限・給付率の表は毎年 8 月に改定されるので、ハローワーク・協会けんぽの最新の表を引数で渡す（数値を持たない）。基本手当の給付率は区分内で連続的に変わるため簡易版（その区分の率を一律）で、正確な日額はハローワークの決定による。給付日数・待期・受給資格・給与との調整・産前産後休業の出産手当金は含まない。",
    verification:
      "傷病手当金の平均と四捨五入・育休の 180 日の切り替え・賃金日額の頭打ち・基本手当の区分と上限・不正入力の拒否を、同梱テストで確認。",
  },
  {
    name: "laborInsurance",
    title:
      "労働保険の年度更新（労災保険料・雇用保険料・一般拠出金・賃金総額の千円未満切り捨て・確定保険料と概算保険料の精算）",
    group: "japan",
    purpose:
      "賃金総額（千円未満切り捨て）に保険料率をかけて、労災保険料・雇用保険料（労働者負担分も）・一般拠出金を出し、年度更新として、前年度の確定保険料と納めた概算保険料の差（不足・還付）と今年度の概算保険料を合わせた納付額を求める。還付は今年度に充当し、今年度の賃金の見込みを別に渡せる。料率は毎年改定されるため引数で渡す。",
    tags: ["労働保険", "年度更新", "労災", "雇用保険"],
    aliases: [
      "労災 雇用保険 料率 年度更新 賃金総額",
      "労働保険 年度更新 計算",
      "概算保険料 確定保険料",
      "労災保険料 計算",
      "雇用保険料 労働者負担",
      "一般拠出金",
      "労働保険料 申告",
      "賃金総額 千円未満",
    ],
    caution:
      "料率（業種ごとの労災保険率・雇用保険率）は厚生労働省の最新の告示を渡す（数値を持たない）。一般拠出金は確定の賃金総額に対して算出する。建設業・農林水産業の請負賃金、メリット制、分割納付（延納）、高年齢労働者の免除、役員の扱いは含まない。申告の判断は社労士に確認する。",
    verification:
      "千円未満の切り捨て・保険料の端数・確定と概算の精算と還付の充当・見込み賃金の差し替え・不正な料率の拒否を、同梱テストで確認。",
  },
  {
    name: "sprintForecast",
    title:
      "スプリントの予測（ベロシティの平均と直近・残りポイントの完了スプリント数の幅・キャパシティ・バーンダウンの理想線との差）",
    group: "infra",
    purpose:
      "過去のスプリントの完了ポイントから、平均・中央値・最小・最大・直近の平均を出し、残りのポイントが終わるまでのスプリント数を楽観（最大）・標準（直近の平均）・悲観（最小）で切り上げて返す。次のスプリントに入れられるポイントの目安（人日 × 集中率 × 1 人日あたりのポイント）と、バーンダウンの理想線と実績の差（正なら遅れ）も出す。",
    tags: ["アジャイル", "スクラム", "ベロシティ", "見積り"],
    aliases: [
      "進捗 バーンダウン ベロシティ 予測",
      "ストーリーポイント 見積 キャパシティ スプリント",
      "スプリント 計画 ポイント",
      "ベロシティ 予測 完了",
      "バーンダウンチャート 理想線",
      "リリース 時期 予測 スクラム",
      "キャパシティ 人日 ポイント",
      "スクラム 見積り 予測",
    ],
    caution:
      "確率的な予測（モンテカルロ）や、スコープの増減（バーンアップ）は含まない。ベロシティはチームの慣れで変わるので、直近の値で見直す。ポイントを人日に換算する運用は推奨しない（目安として使う）。見積りは約束ではなく目安として共有する。",
    verification:
      "ベロシティの統計・スプリント数の切り上げと楽観・悲観・ベロシティ 0 の扱い・キャパシティ・バーンダウンの差と未来の日・不正入力の拒否を、同梱テストで確認。",
  },
  {
    name: "bodyMetrics",
    title:
      "体格と栄養の計算（BMI と肥満度の区分・標準体重・基礎代謝 Mifflin-St Jeor・1 日の消費エネルギー・PFC のエネルギー比と目標の g）",
    group: "data",
    purpose:
      "身長と体重から BMI を出して日本肥満学会の区分（低体重・普通・肥満 1〜4 度）に分け、標準体重（BMI 22）、基礎代謝（Mifflin-St Jeor 式・男女）、活動係数をかけた 1 日の消費エネルギーを出す。栄養では、たんぱく質・脂質・炭水化物の g からエネルギー（4・9・4 kcal/g）と PFC 比を出し、目標 kcal と比から g を逆算する。",
    tags: ["健康", "栄養", "BMI", "カロリー"],
    aliases: [
      "BMI 基礎代謝 消費カロリー 計算",
      "栄養 カロリー PFC バランス 計算",
      "PFC バランス",
      "基礎代謝 計算",
      "標準体重 計算",
      "1日 消費 カロリー",
      "マクロ 栄養素 計算",
      "ダイエット 目標 カロリー",
    ],
    caution:
      "目安の計算で、診断・治療・食事療法の指示には使わない（医療機器ではない）。基礎代謝の式はいくつもあり（日本人向けの式は別）、結果は 1 割程度ずれる。子ども・妊娠中・高齢者・アスリートには別の基準がある。個別の栄養指導は専門家に確認する。",
    verification:
      "BMI と区分の境界・標準体重・基礎代謝の男女差・活動係数・PFC のエネルギー比と逆算・範囲外の拒否を、同梱テストで確認。",
  },
  {
    name: "availabilityMath",
    title:
      "稼働率（SLA）の計算（稼働率と許容ダウンタイム・9 の数・直列と並列の合成・障害記録からの実績と SLA 達成の判定）",
    group: "infra",
    purpose:
      "稼働率の目標から期間内に許される停止時間（99.9% で 30 日なら 43.2 分）を出し、停止時間から稼働率を出す。直列構成（積）と並列の冗長構成の合成稼働率、障害の記録（重なりは和集合・期間外は切り取り・計画メンテナンスは除外）からの実績の停止時間と、SLA を達成したか・残りの許容停止時間（超過なら負）を返す。",
    tags: ["SLA", "稼働率", "SRE", "可用性"],
    aliases: [
      "SLA 稼働率 ダウンタイム 計算 許容",
      "稼働率 99.9% 停止 時間",
      "許容 ダウンタイム",
      "スリーナイン フォーナイン",
      "直列 並列 可用性",
      "冗長構成 稼働率",
      "障害 時間 集計 SLA 違反",
      "エラーバジェット 残り",
    ],
    caution:
      "SLA の定義（計測の窓・除外する停止・部分障害の扱い・返金の条件）は契約で決まるので、この部品は計算のみ。部分障害（一部のユーザーだけ）の重み付け、複数サービスの依存の自動展開、SLO のバーンレートのアラートは含まない（アラートは Prometheus の部品を参照）。",
    verification:
      "許容ダウンタイム・9 の数・直列と並列・重なる障害の和集合と期間外・除外の停止・達成判定と残りの許容・不正入力の拒否を、同梱テストで確認。",
  },
  {
    name: "lodgingBill",
    title:
      "宿泊料金の計算（大人・子ども区分の掛け率・サービス料・消費税・入湯税・宿泊税は消費税の対象外・泊数と人数）",
    group: "japan",
    purpose:
      "旅館・ホテルの請求額を、1 人 1 泊の宿泊料（大人・小学生・幼児などの掛け率）× 人数 × 泊数に、サービス料、その合計にかかる消費税、消費税の対象外の入湯税（12 歳未満を非課税にできる）と宿泊税（宿泊料の区分で決まる額の表）を加えて出す。税率・税額は引数で渡し、端数は切り捨て。",
    tags: ["宿泊", "旅館", "ホテル", "観光"],
    aliases: [
      "ホテル 宿泊料金 サービス料 入湯税 計算",
      "宿泊税 計算",
      "入湯税 150円",
      "旅館 料金 子ども 掛け率",
      "宿泊 請求 計算",
      "サービス料 10% 消費税",
      "温泉 宿泊 精算",
      "宿泊料 小学生 幼児",
    ],
    caution:
      "サービス料・入湯税・宿泊税の額と対象は施設・自治体の条例で決まるので引数で渡す（数値を埋め込まない）。宿泊税の課税の有無・免税点・課税標準（宿泊料に含めるもの）、食事や追加料金の内訳、インボイスの記載、キャンセル料は含まない（キャンセル料は別の部品）。",
    verification:
      "掛け率と端数・サービス料と消費税の順・入湯税の非課税・宿泊税の区分・不正入力の拒否を、同梱テストで確認。",
  },
  {
    name: "taxiFare",
    title:
      "タクシー運賃の計算（初乗りと距離の加算・時間距離併用・深夜早朝の 2 割増・10 円単位の切り上げ・迎車料金と高速料金）",
    group: "japan",
    purpose:
      "走行距離から、初乗り運賃（含まれる距離まで）と、超えた分を一定の距離ごとに切り上げて数える加算運賃を出す。低速走行の累計時間を一定の秒数ごとの加算に換算する時間距離併用、深夜早朝の割増（既定 2 割）、10 円未満の切り上げ、割増の対象外の迎車・予約料金と高速料金などの実費を含む。運賃表は事業区域ごとに異なるため引数で渡す。",
    tags: ["タクシー", "運賃", "交通", "配車"],
    aliases: [
      "タクシー 運賃 初乗り 加算 深夜割増",
      "タクシー 料金 計算",
      "初乗り 運賃 加算",
      "時間距離併用 運賃",
      "深夜割増 2割",
      "迎車料金",
      "配車 アプリ 運賃 見積り",
      "タクシー メーター",
    ],
    caution:
      "運賃表（初乗り・加算・時間・割増）は国土交通省の認可を受けた事業区域ごとの値で、改定もあるため引数で渡す（数値を持たない）。割増は運賃全体にかける簡易版（時間帯をまたぐ乗車の按分、距離の割引・定額運賃、障害者割引、アプリの変動料金は含まない）。経路と距離の算出は含まない。",
    verification:
      "初乗りと加算の境界・低速の時間の加算・深夜割増と 10 円切り上げ・迎車料金と実費が割増の対象外・不正入力の拒否を、同梱テストで確認。",
  },
  {
    name: "recipeScale",
    title:
      "レシピの分量換算（人数に合わせた増減・調味料はゆるやかに・分数の表示・大さじ小さじカップとmlの換算・比重で重さ）",
    group: "data",
    purpose:
      "レシピの材料を、元の人数と作る人数の比で増減させる。g・ml は整数、個数などは 1/4・1/3・1/2・2/3・3/4 の分数で読みやすく表示し、「少々」「適量」は増減させず、調味料は指数（0.8 乗など）でゆるやかに増減する選択もできる。日本の計量（大さじ 15ml・小さじ 5ml・カップ 200ml）の相互換算、ml を読みやすい計量の単位に直す処理、比重で体積から重さを出す処理を含む。",
    tags: ["レシピ", "料理", "分量", "計量"],
    aliases: [
      "レシピ 材料 分量 スケール 人数",
      "レシピ 人数 換算",
      "分量 倍 計算",
      "大さじ 小さじ ml 換算",
      "計量 カップ 200ml",
      "材料 分数 表示",
      "調味料 倍量 ゆるやか",
      "料理 レシピ アプリ",
    ],
    caution:
      "調理で増減がそのまま通らないもの（加熱時間・鍋の大きさ・膨らし粉・製菓の配合）は対象外で、調味料の指数は目安。比重は食材ごとに渡す（数値を埋め込まない）。外国の計量（米国のカップは約 240ml など）は ML_PER を差し替える。単位の自動認識（「大さじ1/2」の文字列の解析）は含まない。",
    verification:
      "比例の増減と整数・分数の表示・少々の扱い・調味料の指数・計量の換算・比重・不正入力の拒否を、同梱テストで確認。",
  },
  {
    name: "pickingRoute",
    title:
      "倉庫のピッキング順序（ゾーンごと・通路を蛇行する S 字・同じ間口は段の低い順・歩行距離の目安・同じ場所の行の統合）",
    group: "infra",
    purpose:
      "ピッキングの行（SKU・数量・ゾーン・通路・間口・段）を、ゾーンごとに分け、通路を番号順に奇数番目は手前から奥・偶数番目は奥から手前へ蛇行（S 字）して回る順に並べ替える。通路内の移動と、通路をまたぐときの近い端への移動から歩行距離の目安を出し、同じ場所・同じ SKU の行を数量合算でまとめる。",
    tags: ["倉庫", "ピッキング", "WMS", "物流"],
    aliases: [
      "倉庫 ピッキング 経路 ゾーン",
      "ピッキング 順序 最短",
      "S字 ピッキング",
      "通路 蛇行 ピッキング",
      "倉庫 歩行距離",
      "ピッキングリスト 並べ替え",
      "ロケーション 順 ソート",
      "ゾーン ピッキング",
    ],
    caution:
      "S 字の巡回は単純で、実際の倉庫（一方通行・横通路・複数のカート・混雑・重量物の優先・冷凍の時間制限）の最適解ではない。距離の目安は通路が平行な長方形の倉庫を想定。複数の注文のバッチ分け（ウェーブ）や在庫の引当は別の部品（在庫引当）で行う。",
    verification:
      "蛇行の方向・段の順・ゾーン分け・歩行距離の手計算との一致・同じ場所の統合・不正入力の拒否を、同梱テストで確認。",
  },
  {
    name: "medicalCopay",
    title:
      "医療費の窓口負担（診療報酬の点数 × 10 円・負担割合 1〜3 割・10 円未満の四捨五入・高額療養費の自己負担限度額と払い戻し）",
    group: "japan",
    purpose:
      "診療報酬の点数（1 点 = 10 円）から総医療費を出し、負担割合（1 割・2 割・3 割）をかけて 10 円未満を四捨五入した窓口負担額を求める。高額療養費では、区分ごとの定額に、総医療費が基準を超えた分の 1% などを足した自己負担限度額（多数回該当の低い限度額を含む）で月の自己負担を頭打ちにし、払い戻される額を返す。区分の数値は引数で渡す。",
    tags: ["医療", "診療報酬", "高額療養費", "窓口負担"],
    aliases: [
      "診療報酬 点数 計算 一部負担金 3割",
      "高額療養費 自己負担 上限 計算",
      "窓口負担 計算 3割",
      "医療費 点数 10円",
      "自己負担限度額",
      "多数回該当",
      "医療事務 計算",
      "保険診療 一部負担金",
    ],
    caution:
      "点数の算定（診療報酬点数表・加算・包括）は含まない。負担割合は年齢・所得で決まり、限度額の区分（所得区分・70 歳以上の外来の特例・世帯合算・食事療養の標準負担額）の数値は毎年改定されるため引数で渡す。公費負担医療・自立支援医療の上限額管理は別の部品。医療事務の最終判断は医療機関・保険者に確認する。",
    verification:
      "点数と総医療費・四捨五入の境界・割合・高額療養費の限度額と払い戻し・多数回・不正入力の拒否を、同梱テストで確認。",
  },
  {
    name: "pensionTiming",
    title:
      "年金の繰上げ・繰下げ（受給開始の月齢から増減率・年額と月額・65 歳開始との損益分岐の年齢）",
    group: "japan",
    purpose:
      "老齢年金の受給開始を 60 歳〜75 歳の月単位で指定し、65 歳から受け取る場合の年金額に対する増減率（繰上げは 1 か月 0.4% 減、繰下げは 1 か月 0.7% 増）と、年額・月額を出す。65 歳開始の場合と累計の受取額が等しくなる（逆転する）年齢も求める。率と範囲は制度の改正に備えて引数で差し替えられる。",
    tags: ["年金", "繰下げ", "繰上げ", "老後"],
    aliases: [
      "年金 繰上げ 繰下げ 増減率 計算",
      "年金 繰下げ 70歳 42%",
      "年金 繰上げ 60歳 24%減",
      "年金 損益分岐 何歳",
      "老齢年金 受給開始 年齢",
      "ねんきん定期便 繰下げ",
      "年金 いつから もらう",
      "国民年金 厚生年金 繰下げ",
    ],
    caution:
      "老齢基礎年金・老齢厚生年金の増減率で、繰上げの減額率は生年月日で異なる（昭和 37 年 4 月 1 日以前生まれは 0.5%）。在職老齢年金による支給停止、加給年金・振替加算の扱い、税・社会保険料の控除、65 歳前の特別支給の老齢厚生年金、マクロ経済スライドは含まない。損益分岐は物価・運用を無視した単純計算。受給の判断は年金事務所・社労士に確認する。",
    verification:
      "増減率（繰上げ・繰下げ・境界）・範囲外の拒否・年額と月額・損益分岐の年齢・率の差し替えを、同梱テストで確認。",
  },
  {
    name: "eventQuote",
    title:
      "人数・数量で変わる見積り（結婚式・宴会・葬儀・引越し・イベント・固定費と 1 人あたりと数量×単価・最低保証人数・サービス料・値引き・消費税・内金と残金・人数の幅）",
    group: "japan",
    purpose:
      "固定費・1 人あたり（最低保証人数つき）・数量×単価の明細を積み上げ、サービス料（対象の項目だけ）、値引き（サービス料の対象も按分して減る）、消費税（非課税の実費を除く）、内金と残金を計算する。人数の増減（例: ±10%）での総額の幅も出し、最低保証で請求される分には注記を付ける。",
    tags: ["見積り", "結婚式", "イベント", "宴会"],
    aliases: [
      "結婚式 見積 人数 料理 引出物 計算",
      "葬儀 費用 見積 プラン 人数",
      "宴会 見積 人数",
      "引越し 見積 荷物 量 距離 時期",
      "最低保証人数",
      "内金 残金 計算",
      "イベント 見積書 作成",
      "1人あたり 単価 見積 総額",
    ],
    caution:
      "見積りの内訳（何をいくつ入れるか）と単価は事業者が決める。葬儀の香典返し・僧侶へのお布施のような税の扱いが違う費用、引越しの距離・時期・荷物量からの運賃の算出（宅配便の運賃や積載計画の部品を参照）、キャンセル料（別の部品）は含まない。請求書・見積書の HTML は帳票の部品を使う。",
    verification:
      "明細の積み上げ・最低保証・サービス料の対象と値引きの按分・消費税の非課税・内金と残金・人数の幅・不正入力の拒否を、同梱テストで確認。",
  },
  {
    name: "nurseryFee",
    title:
      "保育料の計算（市町村民税所得割額による階層・年齢区分別の月額・兄弟の軽減（第 2 子半額・第 3 子以降無料）・延長保育・月の途中の入退園の日割り）",
    group: "japan",
    purpose:
      "世帯の市町村民税所得割額から階層を決め、階層ごとの年齢区分（3 歳未満・以上）別の月額保育料を引き、同一世帯の兄弟の順（年長から数える）で軽減率（第 2 子は半額・第 3 子以降は無料など）をかけ、延長保育の利用単位の料金を足す。月の途中の入園・退園は通園日数 / 開所日数で日割りにする。階層・保育料・軽減率は自治体ごとなので引数で渡す。",
    tags: ["保育料", "保育園", "子育て", "自治体"],
    aliases: [
      "保育料 所得 階層 計算 兄弟 軽減",
      "保育園 料金 計算",
      "第2子 半額 第3子 無料",
      "延長保育 料金",
      "市町村民税 所得割 階層",
      "認可保育園 保育料 表",
      "学童 料金 兄弟 軽減",
      "保育料 日割り 入園",
    ],
    caution:
      "階層の境界・保育料・軽減の条件（年齢制限や所得制限、ひとり親世帯の特例、無償化の対象年齢）は自治体の条例・年度で異なり、数値は持たない。幼児教育・保育の無償化（3 歳以上は原則無料）や給食費の副食費の扱いは含まないので、利用先で表に反映する。所得割額の算出（税額控除の扱い）は含まない。",
    verification:
      "階層の境界・年齢区分と兄弟の軽減・order での指定・日割り・不正な表と入力の拒否を、同梱テストで確認。",
  },
  {
    name: "kanbanBoard",
    title:
      "カンバンボードの状態操作（列の間と列の中の移動・仕掛かり数の上限 WIP リミット・追加と削除・元の盤面を変えない）",
    group: "infra",
    purpose:
      "カンバン（タスクボード）の盤面を、列の間・同じ列の中でカードを指定位置へ動かす純粋関数で扱う。仕掛かり数の上限（WIP リミット）を超える移動は拒否し（許可して超過の列を返す選択もできる）、列ごとの件数と ok / full / over の状態、カードの追加（重複 ID と WIP 超過は拒否）と削除を提供する。元の盤面は変更しない（React の状態にそのまま使える）。",
    tags: ["カンバン", "タスク管理", "ボード", "WIP"],
    aliases: [
      "React カンバン ボード 列 移動",
      "カンバン ドラッグ カード 列 移動",
      "タスクボード 状態 管理",
      "WIP リミット",
      "かんばん 仕掛かり 上限",
      "Trello 風 ボード",
    ],
    caution:
      "画面（ドラッグ操作・アニメーション）は含まない（並べ替えリストや dnd-kit などと組み合わせ、ドロップ時に moveCard を呼ぶ）。複数人の同時編集の競合解決、永続化、カードの詳細（担当者・期限）、並べ替えの順序のサーバー側の保存（小数のランク付け）は含まない。",
    verification:
      "列間と列内の移動・元の盤面が不変・WIP リミットの拒否と許可・追加と削除・存在しない対象と不正な index の拒否を、同梱テストで確認。",
  },
  {
    name: "accessReview",
    title:
      "アクセス権の棚卸し（退職者・休職者のアカウント・長期未使用・管理者の MFA なし・共有アカウントの管理者権限・人事の名簿にない社員番号・ロールの過多）",
    group: "infra",
    purpose:
      "アカウントの一覧と人事の名簿から、退職者・休職者のアカウントが有効なまま、人事の名簿にない社員番号、長期間ログインしていない（管理者は重大）、一度もログインしていない、多要素認証が未設定（管理者は重大）、共有アカウントへの管理者権限、ロールの過多を、重大度（high・medium・low）つきで一覧にし、件数を集計する。無効化済みのアカウントは指摘しない。",
    tags: ["セキュリティ", "アクセス権", "棚卸し", "内部統制"],
    aliases: [
      "アクセス権 棚卸し 退職 無効化 チェック",
      "退職者 アカウント 残っている",
      "権限 棚卸し 四半期",
      "休眠 アカウント 検出",
      "MFA 未設定 管理者",
      "共有アカウント 管理者",
      "ユーザー 権限 レビュー",
      "内部統制 アクセス 点検",
    ],
    caution:
      "アカウントと人事の名簿は呼び出し側で取得する（IdP・SaaS の API・人事システムの CSV）。ロールの意味（どの権限が過剰か）の判断、承認と是正の記録、特権の一時付与の期限は含まない。最終的な是正は人が確認して行う。",
    verification:
      "退職・休職・名簿外の検出・無効化済みの除外・未使用と未ログインの境界・管理者の重大度・共有アカウント・ロール過多・並び順と集計・不正入力の拒否を、同梱テストで確認。",
  },
  {
    name: "messageTemplate",
    title:
      "通知・メール文面のテンプレート（{{name}} の差し込み・入れ子の値・既定値・未指定の変数の検出・HTML のエスケープ・言語の選択と複数形）",
    group: "integration",
    purpose:
      "{{user.name}} のような入れ子の値、{{name|お客様}} の既定値で文面を作る。未指定の変数は例外（または空文字）にし、使う変数の一覧と足りない変数を事前に検出する。HTML メールでは差し込む値だけをエスケープし、プロトタイプの値は読まない。言語は ja-JP → ja → 既定の言語の順で選び、_one / _other の複数形を数で選ぶ。",
    tags: ["メール", "通知", "テンプレート", "多言語"],
    aliases: [
      "通知 テンプレート 差し込み 多言語",
      "メール 文面 テンプレート 差し込み",
      "{{name}} 置換",
      "プレースホルダー 置換 安全",
      "メッセージ カタログ ロケール フォールバック",
      "HTML メール エスケープ 差し込み",
      "ステップメール 文面",
      "通知 文言 管理",
    ],
    caution:
      "条件分岐・繰り返し・書式（日付や金額の整形）は含まない（必要なら本格的なテンプレートエンジンや ICU MessageFormat を使う）。複数形は one / other のみ（ロシア語などの区分は非対応）。メールの送信・件名の組み立て・配信停止リンクは別の部品。差し込む値の信頼できない HTML は html:true でエスケープされる前提。",
    verification:
      "入れ子と既定値・未指定の変数・プロトタイプ参照の拒否・HTML のエスケープ・変数の一覧・言語の選択と複数形・translate を、同梱テストで確認。",
  },
  {
    name: "maintenanceWindow",
    title:
      "メンテナンス時間帯の管理（単発と毎週の予定・実施中と予告中の判定・お知らせバナーの文面と残り時間・予定の重なり・時差つき）",
    group: "infra",
    purpose:
      "単発と毎週のメンテナンスの予定（毎週は現地時間の曜日と時刻で指定）から、指定期間の実施を展開し、現在が「実施中」「予告中（告知期間内の次の予定）」「なし」のどれかを返す。お知らせバナーの文面（「6/10 02:00 〜 03:00 にメンテナンスを行います。開始まであと 30 分」）、残り時間の表示、予定どうしの重なりの検出を含む。",
    tags: ["メンテナンス", "運用", "お知らせ", "SRE"],
    aliases: [
      "メンテナンス 時間 告知 バナー 予定",
      "メンテナンス 予告 バナー 表示",
      "計画停止 お知らせ",
      "毎週 水曜 メンテ",
      "メンテ 中 画面 判定",
      "メンテナンス モード 自動 切替",
      "ステータスページ 予定 メンテナンス",
      "定期メンテ 時間帯",
    ],
    caution:
      "サマータイムのある地域では、時差（分）の固定ではなくタイムゾーンの扱いが必要（日本は固定の +540）。メンテナンス中のアクセス制限（503 の返却）、通知の配信、繰り返しの例外（祝日を飛ばす）は含まない。ステータスページへの反映は別途。",
    verification:
      "毎週の予定の曜日と時刻（時差）・単発の重なり・実施中と予告中と告知期間・残り時間の表示・バナーの文面・予定の重なり・不正な予定の拒否を、同梱テストで確認。",
  },
  {
    name: "depreciation",
    title:
      "減価償却の計算（定額法・200% 定率法・償却保証額と改定償却率への切り替え・初年度の月割り・備忘価額 1 円）",
    group: "japan",
    purpose:
      "取得価額と耐用年数から、年ごとの償却額と期末の帳簿価額を出す。定額法は取得価額 × 償却率、定率法は調整前償却額が償却保証額を下回る年から改定取得価額 × 改定償却率へ切り替える。初年度の月割りと、最終年に備忘価額 1 円を残す調整に対応する。",
    tags: ["減価償却", "固定資産", "会計", "経理"],
    aliases: [
      "減価償却",
      "定額法",
      "定率法",
      "固定資産台帳",
      "償却保証額",
      "改定償却率",
      "耐用年数",
      "備忘価額",
      "減価償却 計算",
      "定額法 定率法",
    ],
    caution:
      "平成19年4月以降に取得した資産の方式（定額法・200% 定率法）。250% 定率法（平成19〜23年取得）は multiplier に 2.5 を渡し、保証率は国税庁の償却率表の値を渡す。少額減価償却・中古資産の耐用年数・期中の取得月以外の特例は含まない。税務の最終判断は税理士に確認する。",
  },
  {
    name: "driverHours",
    title:
      "運転者の拘束時間・休息期間・運転時間の点検（トラックの改善基準告示・2024 年 4 月施行の数値・連続運転 4 時間）",
    group: "japan",
    purpose:
      "日々の始業・終業・休憩・運転時間から、1 日の拘束時間（13 時間超は注意・15 時間超は違反）、休息期間（11 時間未満は注意・9 時間未満は違反。夜をまたぐ勤務にも対応）、1 か月の拘束時間（284 時間）、運転時間の 2 日平均 9 時間と 2 週平均 44 時間、14 時間超の週の回数を点検し、違反と注意を一覧にする。連続運転 4 時間と休憩（30 分、または 10 分以上を分けて合計 30 分）の判定も含む。",
    tags: ["物流", "運行管理", "労務", "改善基準告示"],
    aliases: [
      "ドライバー 労働時間 改善基準告示",
      "休息 期間 計算",
      "拘束時間",
      "運行 管理 日報",
      "2024年問題",
      "運転者 労働時間",
      "連続運転 4時間",
      "トラック 労務管理",
    ],
    caution:
      "2024 年 4 月施行の告示の数値（LIMITS）。法令の改正や、労使協定による延長（月 310 時間・年 3,300 時間）、例外（長距離・フェリーなど）は反映していないので、運用前に最新の告示と自社の協定を確認する。法的判断は社労士・運行管理者に確認する。",
  },
  {
    name: "progressBilling",
    title:
      "出来高に応じた請求（累計の進捗率から今回の請求額・保留金・前払金の精算・消費税・保留金の解放）",
    group: "japan",
    purpose:
      "建設・長期の請負・システム開発で、契約金額と累計の出来高（進捗率）から、今回の出来高金額、保留金（リテナンス）の留保、前払金の出来高に応じた精算、消費税、今回の請求額を出す。累計で計算して前回との差を取るので、端数が累積してずれず、100% で出来高と前払金が契約どおりに揃う。保留金の解放（完成・検収後の請求）も含む。",
    tags: ["建設", "出来高", "請求", "請負"],
    aliases: [
      "工事 出来高 請求",
      "出来高払い",
      "出来高 請求",
      "進捗 請求",
      "保留金",
      "リテナンス",
      "前払金 精算",
      "中間 請求",
      "マイルストーン 請求",
    ],
    caution:
      "出来高の査定（何％終わったか）は呼び出し側で決める。請負契約の支払条件・印紙・下請法の支払期日は契約と法令を確認する。税率の経過措置は扱わない。",
  },
  {
    name: "lotTraceability",
    title:
      "ロットの追跡（原材料から製品・出荷先までのつながり・前向きの回収範囲・後ろ向きの原因調査）",
    group: "data",
    purpose:
      "製造の記録（出力ロットと使った入力ロット）と出荷の記録から、不具合のあるロットを（直接・間接に）使った製品と出荷先を辿る前向きの追跡、製品の原材料ロットを辿る後ろ向きの追跡、複数の疑わしいロットからの回収範囲（重複なし）を求める。循環を含むデータでも止まる。",
    tags: ["トレーサビリティ", "製造", "食品", "回収"],
    aliases: [
      "製造 ロット 履歴 追跡",
      "不良 品 トレース",
      "ロット 追跡",
      "リコール 範囲",
      "回収 対象 ロット",
      "トレーサビリティ",
      "原材料 ロット 遡及",
      "製造履歴",
    ],
    caution:
      "メモリ上のグラフ（大量なら DB の再帰クエリ・グラフ DB を使う）。数量による按分（ロットの一部だけ使った場合の影響割合）は含まない。",
  },
  {
    name: "referenceRange",
    title:
      "検査値の基準範囲による判定（正常・低値・高値・要注意・年齢や性別での範囲の選択・基準範囲からのずれ）",
    group: "data",
    purpose:
      "値を基準範囲と比べて、正常・低値・高値・要注意（パニック値。境界を含む）に分け、基準範囲からのずれの量と割合を出す。性別・年齢・単位の条件から、より具体的な基準範囲を選ぶ。結果の異常件数と要注意の項目の要約を返す。血液検査・水質・品質検査・センサーに。",
    tags: ["検査", "基準値", "医療", "品質"],
    aliases: [
      "検査 結果 基準値 判定",
      "基準値 判定",
      "異常値 フラグ",
      "パニック値",
      "検査値 低値 高値",
      "基準範囲",
      "reference range",
      "検査 H L 表示",
    ],
    caution:
      "基準範囲の数値は検査機関・施設ごとに異なるため、この部品は数値を持たない。診断・治療の判断には使わない（医療機器ではない）。単位の換算は呼び出し側で行う。",
  },
  {
    name: "facilityFee",
    title:
      "施設の利用料金（時間帯別の単価・利用区分の掛け率や減免・単位時間の切り上げ・1 日の上限・休日加算）",
    group: "japan",
    purpose:
      "貸し会議室・スタジオ・公共施設の利用料金を、時間帯ごとの単位時間と単価で計算する。時間帯をまたぐ利用は時間帯ごとに切り上げ、利用区分（市内・市外・営利・減免）の掛け率、休日加算、1 日の上限、丸め（10 円単位の切り上げ）に対応し、料金表にない時間は拒否する。",
    tags: ["施設予約", "料金", "公共施設", "貸し会議室"],
    aliases: [
      "施設 利用 料金 区分 減免",
      "貸し会議室 料金",
      "スタジオ 料金 計算",
      "公共施設 使用料",
      "時間帯 料金",
      "減免 料金",
      "利用料 計算",
      "市外 割増",
    ],
    caution:
      "料金表・区分の掛け率は条例や規程で決まるので、利用先で定義する。日をまたぐ利用・連続する複数日は 1 日ずつ計算する。消費税の扱い（内税・非課税）は含まない。",
  },
  {
    name: "gachaPity",
    title:
      "ガチャの天井（ソフト天井で確率が上がる・ハード天井で必ず当たる・ピックアップの確定枠・期待回数と累積確率）",
    group: "payment",
    purpose:
      "外れが続くほど当たりやすくなる確率の曲線（基本確率・ソフト天井の開始と上昇幅・ハード天井）と、1 回引く処理（シード付き乱数と組み合わせて再現可能）、当たりのうちピックアップの割合と「外したら次は確定」、当たるまでの期待回数と n 回以内に当たる累積確率を提供する。",
    tags: ["ガチャ", "ゲーム", "確率", "天井"],
    aliases: [
      "ガチャ 天井 保証",
      "ピティ",
      "天井 確率",
      "ソフト天井",
      "ピックアップ 確定",
      "ガチャ 期待値",
      "pity system",
      "排出率",
    ],
    caution:
      "確率の表示は景品表示法・各ストアの規約に従い、実際の確率（ソフト天井を含む）を表示する。乱数はサーバー側で生成する（クライアントの乱数を信用しない）。",
  },
  {
    name: "readReceipts",
    title:
      "既読管理と未読件数（ルームごとの読んだ位置・自分の発言を除く未読・メンション・ミュート・巻き戻し防止）",
    group: "integration",
    purpose:
      "チャットやお知らせで、ユーザー×ルームごとに「どこまで読んだか」の連番だけを持ち、未読件数・メンション数・最初の未読の位置・バッジの種類を出す。自分の発言と削除済みは数えず、位置は進むだけ（古い通知で戻らない）、ミュート中は件数のバッジを出さずメンションだけ出す。",
    tags: ["チャット", "既読", "未読", "通知"],
    aliases: [
      "既読 管理 未読 件数",
      "未読 バッジ",
      "既読 位置",
      "未読 件数 計算",
      "メンション 未読",
      "read receipt",
      "unread count",
    ],
    caution:
      "メッセージの全件を渡す必要はなく、既読位置より新しい分だけで足りる。グループでの「誰が読んだか」（既読者一覧）は含まない。位置の永続化は利用先で行う。",
  },
  {
    name: "rotationSchedule",
    title:
      "当番表・オンコールの自動作成（順番割り当て・休暇の人を飛ばす・連続回避・担当日数の偏りを抑える・交代の重ね合わせ）",
    group: "japan",
    purpose:
      "人の順番で一定日数ずつ当番を割り当てる。休暇などで入れない人は飛ばし、同じ人が連続しないようにして、担当日数が少ない人を優先して偏りを抑える。全員が入れない区間は null で警告できる。個別の交代（オーバーライド）の重ね合わせと、ある日の担当の検索を含む。",
    tags: ["当番", "オンコール", "シフト", "ローテーション"],
    aliases: [
      "オンコール ローテーション 当番",
      "当番表 ローテーション",
      "当番 自動 割り当て",
      "オンコール 表",
      "シフト ローテーション",
      "掃除 当番",
      "pagerduty スケジュール",
    ],
    caution:
      "時刻（交代の時間）・祝日・夜勤の連続制限は扱わない（日単位）。入れない日は呼び出し側で unavailable に渡す。",
  },
  {
    name: "levelCurve",
    title:
      "レベルと経験値の曲線（べき乗・指数・段階表・累計からレベルと進捗・加算でのレベルアップ）",
    group: "data",
    purpose:
      "レベルが上がるのに必要な経験値を式（べき乗・指数）または表で定義し、累計経験値から現在のレベル・そのレベルでの進捗・次までの割合を求める。経験値の加算で上がったレベルの一覧（報酬の付与用）、最大レベルの扱いを含む。",
    tags: ["ゲーム", "経験値", "レベル", "ゲーミフィケーション"],
    aliases: [
      "ゲーム レベル 経験値 計算",
      "経験値 計算",
      "レベルアップ",
      "XP 曲線",
      "習熟度 レベル",
      "ポイント ランク 段階",
      "ゲーミフィケーション",
      "level curve",
    ],
    caution:
      "曲線の数値設計（遊びやすさ）は別途調整する。必要経験値は切り上げた整数。経験値の不正な加算は呼び出し側（サーバー）で防ぐ。",
  },
  {
    name: "categorizeTransactions",
    title:
      "入出金明細の自動分類（キーワード規則・優先度・店名ごとの学習・表記ゆれの吸収・費目ごとの集計）",
    group: "japan",
    purpose:
      "摘要（店名やカード明細の文字）を、全角半角・カナ・店舗番号・株式会社の揺れを吸収して、キーワードの規則（優先度・長い一致を優先）で費目に分ける。利用者が直した分類を店名ごとに覚えて優先し、費目ごとの合計と件数を出す。",
    tags: ["家計簿", "経費", "記帳", "分類"],
    aliases: [
      "家計簿 カテゴリ 自動 分類",
      "明細 自動 分類",
      "カテゴリ 自動 判定",
      "仕訳 候補 キーワード",
      "経費 分類",
      "摘要 分類",
      "レシート 分類",
      "取引 カテゴリ",
    ],
    caution:
      "キーワードの規則は事業・家庭ごとに育てる前提。学習は店名の一致で、金額や日付からの推定はしない。税務上の勘定科目の最終判断は利用者・税理士が行う。",
  },
  {
    name: "timeseriesRollup",
    title:
      "時系列データの集約（時間幅ごとの平均・最小・最大・件数）と間引き（LTTB・形を保って N 点へ）",
    group: "data",
    purpose:
      "センサー・メトリクス・株価・アクセス数を、一定の時間幅ごとの件数・合計・平均・最小・最大・最初・最後にまとめる（日本時間の日境界へのずらし・空の幅の穴埋めに対応）。グラフ用に、山と谷を落とさず threshold 点へ間引く LTTB 法も含む。",
    tags: ["時系列", "集計", "グラフ", "センサー"],
    aliases: [
      "時系列 データ 圧縮 集計 ロールアップ",
      "センサー データ 間引き ダウンサンプリング",
      "ダウンサンプリング",
      "ロールアップ",
      "LTTB",
      "グラフ 点 間引き",
      "メトリクス 集約",
      "1 分足 1 時間足",
    ],
    caution:
      "集約は全件をメモリに載せる前提（大量なら DB 側で集約する）。LTTB は表示用の間引きで、統計の計算には元データか rollup を使う。",
  },
  {
    name: "eloLeaderboard",
    title:
      "対戦レーティング（Elo）とランキング（同点は同順位・先に達成した人が上・自分の周辺の切り出し）",
    group: "data",
    purpose:
      "勝敗から両者のレーティングを更新する Elo（期待勝率・試合数や実力による K 値・引き分け）と、同点を同順位にして次を飛ばす順位表（先に達成した人を上に並べる決定的な並び・昇順/降順）、自分の前後 n 件の切り出しを提供する。",
    tags: ["ゲーム", "ランキング", "レーティング", "対戦"],
    aliases: [
      "ゲーム スコア ランキング 同点",
      "対戦 レーティング Elo",
      "Elo レーティング",
      "ランキング 同順位",
      "リーダーボード",
      "スコアボード",
      "順位表",
      "実力 評価 対戦",
    ],
    caution:
      "複数人の順位戦・チーム戦・不正対策（多重アカウント）は扱わない。レーティングは整数に丸めるので、両者の合計は厳密には保存されない。",
  },
  {
    name: "technicalIndicators",
    title:
      "テクニカル指標（単純・指数移動平均・RSI・MACD・ボリンジャーバンド）",
    group: "data",
    purpose:
      "株価・為替・売上・アクセスなどの時系列から、単純移動平均、指数移動平均（初期値は最初の期間の平均）、RSI（Wilder の平滑化）、MACD とシグナルとヒストグラム、ボリンジャーバンド（母集団の標準偏差）を計算する。値が足りない先頭は null。",
    tags: ["時系列", "金融", "チャート", "指標"],
    aliases: [
      "移動平均線 RSI",
      "移動平均",
      "RSI",
      "MACD",
      "ボリンジャーバンド",
      "テクニカル分析",
      "株価 指標 計算",
      "EMA SMA",
    ],
    caution:
      "計算の部品であり、投資の助言ではない。ツールごとに EMA の初期値や RSI の平滑化の細部が違い、値が少しずれることがある。",
  },
  {
    name: "presenceTracker",
    title:
      "オンライン状態（プレゼンス）とハートビートの死活監視（online / away / offline・状態変化のイベント・明示的な切断）",
    group: "infra",
    purpose:
      "最後の通信時刻と最後の操作時刻から online・away・offline を判定し、状態が変わったときのイベント（誰が何から何へ）を返す。ハートビートの受信、明示的な切断、定期的な掃除（sweep）、状態での一覧、古い記録の破棄を含む。チャット、IoT デバイス、ワーカーの稼働監視に。",
    tags: ["プレゼンス", "死活監視", "ハートビート", "IoT"],
    aliases: [
      "プレゼンス オンライン 状態",
      "デバイス ハートビート 死活監視",
      "オンライン 表示",
      "離席 判定",
      "接続 状態 監視",
      "heartbeat",
      "生存 確認",
      "オフライン 検知",
    ],
    caution:
      "メモリ版は単一プロセス用（複数台では Redis などへ）。時計はサーバー側の時刻で揃える（端末の時刻を信用しない）。",
  },
  {
    name: "alertDedup",
    title:
      "アラートの重複抑制と集約（指紋でまとめる・再通知の間隔・回数と深刻度でエスカレーション・静かになったら解決）",
    group: "infra",
    purpose:
      "同じ原因のアラートを指紋でまとめ、最初の 1 回だけ通知し、続く同じアラートは数だけ数えて抑制する。一定間隔の再通知、一定回数や深刻度の上昇でのエスカレーション、一定時間来なくなったら解決、解決後に再び来たら再開を判定する。指紋の作り方の補助（ID・UUID・ミリ秒を同一視）も含む。",
    tags: ["アラート", "監視", "運用", "オンコール"],
    aliases: [
      "アラート 重複 抑制 集約",
      "アラート疲れ",
      "通知 まとめ 抑制",
      "アラート 集約",
      "障害 通知 重複",
      "エスカレーション 判定",
      "alert deduplication",
      "通知 レート",
    ],
    caution:
      "メモリ版は単一プロセス用。抑制しすぎると重大な再発を見逃すので、renotify と深刻度の上昇での再通知は有効にしておく。通知先（Slack など）への送信は含まない。",
  },
  {
    name: "routeOptimizer",
    title:
      "巡回ルートの並び替え（最近傍法 + 2-opt・出発地の固定・周回/片道・緯度経度の距離）",
    group: "data",
    purpose:
      "配送・訪問営業・点検の回る順番を、最近傍法で作った初期の順から 2-opt で遠回りと交差を取り除いて短くする。距離は平面かハーバーサイン（緯度経度・m）。出発地の固定、出発地に戻る/戻らないの選択、結果の総距離を返す。",
    tags: ["配送", "ルート最適化", "巡回セールスマン", "物流"],
    aliases: [
      "ルート 最適化 巡回 セールスマン",
      "巡回 ルート",
      "配送 ルート",
      "訪問 順序 最適化",
      "TSP",
      "2-opt",
      "配送順",
      "回る順番",
    ],
    caution:
      "近似解（最短の保証はない）。数百点まで実用的で、時間枠・積載・渋滞を考える配車計画（VRP）は扱わない。実際の道路距離ではなく直線距離で比べる。",
  },
  {
    name: "scoreStats",
    title:
      "成績の統計と合否判定（偏差値・順位・パーセンタイル・配点つきの合計・必須科目の最低点）",
    group: "japan",
    purpose:
      "得点の集合から偏差値（母集団の標準偏差）・同点を考慮した順位・パーセンタイル順位を出す。科目ごとの満点・配点・最低点を指定して、100 点換算の合計がボーダー以上かつ必須科目の最低点を満たすかを理由つきで判定する。得点の欠落は例外にする。",
    tags: ["教育", "成績", "偏差値", "入試"],
    aliases: [
      "成績 評価 偏差値 計算",
      "受験 合否 判定 配点",
      "偏差値",
      "順位 同点",
      "合格 判定",
      "配点 計算",
      "最低点 足切り",
      "成績 順位",
    ],
    caution:
      "偏差値は集団の得点分布が正規分布に近い前提の目安。傾斜配点の大学入試ごとの細かい規則（科目選択・加点）は呼び出し側で合計の計算に反映する。",
  },
  {
    name: "ticketBook",
    title:
      "回数券・チケットの残数管理（購入ごとの有効期限・期限が近い順に消化・まもなく失効・使用の取り消し・振替の期限）",
    group: "japan",
    purpose:
      "ジム・サロン・教室・施設の回数券を、購入ごとの有効期限つきで管理する。使うときは期限が近い分から消化し、残数が足りなければ何も消費しない。まもなく失効する残数の一覧、使用の取り消し、欠席日からの振替の受付期限と月の上限の判定を含む。",
    tags: ["回数券", "チケット", "会員", "スクール"],
    aliases: [
      "フィットネス 会員 回数券 有効期限",
      "レッスン 振替 期限",
      "回数券",
      "チケット 残数",
      "クーポン 有効期限 回数",
      "振替 レッスン",
      "有効期限 管理",
      "プリペイド 回数",
    ],
    caution:
      "日付は YYYY-MM-DD の文字列。有効期限の延長・払い戻し（資金決済法の前払式支払手段の規制）は含まない。メモリ上の管理なので永続化は利用先で行う。",
  },
  {
    name: "temperatureExcursions",
    title:
      "温度の逸脱検出・平均動力学温度（MKT）・積算温度（コールドチェーン・倉庫・農業の生育）",
    group: "data",
    purpose:
      "センサーの記録から、許容範囲（下限・上限）を外れた区間（開始・終了・継続時間・最高/最低）を見つけ、短い揺れは除く。変動する温度を劣化速度が同じ 1 つの温度に換算する平均動力学温度（MKT）と、基準温度・上限つきの積算温度（目標に達した日つき）も計算する。",
    tags: ["温度管理", "コールドチェーン", "IoT", "農業"],
    aliases: [
      "温度 管理 ログ 逸脱 検出",
      "積算 温度 生育",
      "積算温度",
      "MKT",
      "平均動力学温度",
      "温度 逸脱",
      "冷蔵 保管 温度 記録",
      "GDD",
      "有効積算温度",
      "農業 作付 計画 収穫 予測",
    ],
    caution:
      "記録は次の記録まで同じ温度とみなす階段状の近似（補間しない）。医薬品の GDP や食品の HACCP の判定基準は法令・社内規程で決め、この部品は区間の抽出と計算だけを行う。",
  },
  {
    name: "realEstateYield",
    title:
      "不動産投資の利回りと返済余力（表面利回り・実質利回り・NOI・DSCR・自己資金利回り・損益分岐の入居率）",
    group: "japan",
    purpose:
      "物件価格・諸費用・年間賃料・空室率・運営費・借入（元利均等・月払い）から、表面利回り、実質利回り（NOI 利回り）、NOI、年間返済額、返済余力 DSCR、税引前キャッシュフロー、自己資金に対する利回り、損益分岐の入居率を出す。",
    tags: ["不動産", "投資", "利回り", "ローン"],
    aliases: [
      "不動産 利回り 計算",
      "表面利回り",
      "実質利回り",
      "DSCR",
      "NOI",
      "賃貸経営 収支",
      "キャッシュフロー 不動産",
      "アパート 経営 シミュレーション",
    ],
    caution:
      "税金（所得税・減価償却・譲渡）・金利の変動・修繕の大型支出・売却益は含まない。数値は前提の置き方で大きく変わるので、投資判断は専門家にも確認する。",
  },
  {
    name: "sequenceGate",
    title:
      "イベントの順序入れ替わりと重複への対策（連番の順に適用・欠番の待機・重複の破棄・新しい版だけ採用）",
    group: "integration",
    purpose:
      "Webhook・キュー・オフライン同期で届く順番が入れ替わるイベントを、キーごとに連番の順に適用する。飛んだ番号はバッファで待たせ、揃ったらまとめて適用し、重複と古いものは捨てる。バッファの上限（欠番が埋まらない異常）と、欠番を諦めて進む操作、版が新しいものだけ採る判定も含む。",
    tags: ["Webhook", "順序保証", "イベント", "冪等"],
    aliases: [
      "Webhook 受信 順序 入れ替わり 対策",
      "イベント 順序 保証 シーケンス",
      "状態 同期 楽観 バージョン",
      "順序 入れ替わり",
      "out of order",
      "メッセージ 順序",
      "連番 イベント 適用",
      "欠番 待機",
    ],
    caution:
      "メモリ版は単一プロセス用（複数台ではキーごとに同じ担当へ寄せるか、状態を共有ストアへ）。待たせたイベントは再起動で失われるので、overflow や長い欠番は再取得・再同期の手段を用意する。",
  },
  {
    name: "checkpointRunner",
    title:
      "途中から再開できるバッチ処理（並列数の制限・処理済みの記録・失敗の集計・連続失敗での中断・進捗）",
    group: "infra",
    purpose:
      "大量の項目を並列数を制限して処理し、終わった項目を記録する。落ちても同じ入力でもう一度実行すれば、終わっていない項目だけ処理する。失敗は集めて返し、他の項目は止めない。連続失敗や AbortSignal での中断、進捗の通知に対応する。",
    tags: ["バッチ", "再開", "移行", "ジョブ"],
    aliases: [
      "バッチ 処理 チェックポイント 再開",
      "大量 データ 並列 処理 進捗",
      "データ 移行 再実行",
      "途中 再開",
      "処理済み スキップ",
      "一括 更新 ジョブ 進捗",
      "チェックポイント",
    ],
    caution:
      "処理は冪等にする（記録の直前で落ちると再実行される）。メモリ版の記録は再起動で消えるので、本番は DB やファイルに保存する CheckpointStore を実装する。",
  },
  {
    name: "taggedCache",
    title:
      "タグ付きキャッシュ（有効期限・タグでまとめて無効化・同時取得の 1 本化・古い値の先行提供・L1/L2）",
    group: "infra",
    purpose:
      "有効期限つきのキャッシュで、タグ（商品 ID など）によるまとめた無効化、同じキーの同時リクエストを元の取得 1 回に束ねる処理（スタンピード対策）、取得中に無効化された古い結果を保存しない世代管理、期限切れ直後は古い値を返して裏で更新する処理、外部ストアを L2 にする 2 段構成を備える。",
    tags: ["キャッシュ", "無効化", "スタンピード", "パフォーマンス"],
    aliases: [
      "キャッシュ 無効化 タグ",
      "キャッシュ 階層 L1 L2",
      "キャッシュ スタンピード",
      "stale-while-revalidate",
      "キャッシュ パージ",
      "同時 リクエスト まとめる",
      "single flight",
    ],
    caution:
      "L1 はプロセス内なので、複数台の間の無効化は L2 や Pub/Sub で伝える必要がある（この部品の invalidate はその台の L1 と L2 のみ）。値は参照のまま保持するので、取り出した値を書き換えない。",
  },
  {
    name: "dataLoader",
    title:
      "DataLoader（同じ瞬間の複数の取得を 1 回にまとめる・N+1 問題の解消・キャッシュ・部分的な失敗）",
    group: "data",
    purpose:
      "GraphQL のリゾルバやループ内の ID 参照で起きる N+1 を、同じ瞬間（マイクロタスク）の load をまとめた 1 回の一括取得にして防ぐ。同じキーは 1 回だけ取りキャッシュし、一部のキーの失敗はそのキーだけ reject する。最大まとめ件数、キャッシュの無効化、オブジェクトのキーの比較に対応する。",
    tags: ["N+1", "GraphQL", "パフォーマンス", "バッチ"],
    aliases: [
      "GraphQL N+1 dataloader",
      "バッチ ローダー",
      "N+1 問題",
      "N+1 解消",
      "dataloader",
      "まとめ取り",
      "IN 句 一括取得",
    ],
    caution:
      "リクエストごとに新しいインスタンスを作る（キャッシュを共有すると権限の違うユーザー間でデータが漏れる）。batchFn は入力のキーと同じ順序・同じ件数で返す（無いものは Error）。",
  },
  {
    name: "sagaRunner",
    title:
      "サガ（補償つきの複数ステップ処理・失敗時に完了済みを逆順に取り消す・再試行・中断）",
    group: "infra",
    purpose:
      "在庫の確保 → 決済 → 配送の手配のように複数のサービスにまたがる処理を順に実行し、途中で失敗したら完了済みのステップを逆順に補償（取り消し）する。ステップ間で値（決済 ID など）を受け渡し、一時的な失敗の再試行、補償の失敗の記録、中断シグナルに対応する。",
    tags: ["サガ", "分散トランザクション", "補償", "ワークフロー"],
    aliases: [
      "sagas",
      "サガ パターン",
      "補償トランザクション",
      "サガ 補償トランザクション",
      "分散 トランザクション",
      "ロールバック 補償",
      "オーケストレーション 補償",
    ],
    caution:
      "実行状態の永続化・再開は含まない（プロセスが落ちると途中で止まる）。補償は冪等に書く。決済の取り消しなど補償できない処理は、最後のステップに置く。",
  },
  {
    name: "fractionalIndex",
    title:
      "並び順キー（フラクショナルインデックス・ドラッグ＆ドロップの並べ替えを 1 行の更新で保存）",
    group: "data",
    purpose:
      "2 つの行の間に入れる新しい並び順キーを 62 進の文字列で作る。キーは辞書順で並ぶので、一覧の並べ替え・途中への挿入で、動かした行のキーだけ更新すればよい（連番の振り直しで全行を更新しない）。n 個をまとめて作る処理と、移動後の位置からキーを求める処理を含む。",
    tags: ["並べ替え", "ドラッグ", "DB", "順序"],
    aliases: [
      "並び替え 順序 入れ替え DB 保存 fractional index",
      "fractional index",
      "並び順 保存",
      "ドラッグ 並べ替え 保存",
      "順序 キー",
      "rank 文字列",
      "リスト 並べ替え 永続化",
      "LexoRank",
    ],
    caution:
      "同じ隙間へ入れ続けるとキーが伸びる（1,000 回で数十文字）。ときどき keysBetween で振り直す。複数人が同時に同じ隙間へ入れるとキーが衝突しうるので、一意制約か ID との複合キーで並べる。",
  },
  {
    name: "consentLedger",
    title:
      "同意の履歴台帳（利用規約・プライバシーポリシー・Cookie の版ごとの同意と撤回・再同意が必要な文書の判定）",
    group: "auth",
    purpose:
      "誰が・どの文書の・どの版に・いつ・どう同意したかを追記だけで残す。現行の版に対して再同意が必要な文書、必須の同意が揃っているか、過去の時点での同意状態を返す。撤回も履歴に残り、時刻が戻る記録は拒否する。",
    tags: ["同意管理", "規約", "個人情報", "Cookie"],
    aliases: [
      "利用 規約 同意 バージョン 管理",
      "同意 履歴 cookie",
      "同意管理",
      "再同意",
      "プライバシーポリシー 同意",
      "オプトイン 履歴",
      "consent management",
      "規約 改定 同意",
    ],
    caution:
      "メモリ版は単一プロセス用。本番は追記専用の表（更新・削除を許さない）に保存する。同意の有効性（任意性・明確さ）は文言と画面の設計で決まり、この部品では保証されない。",
  },
  {
    name: "ngWordFilter",
    title:
      "NG ワードの判定とマスク（ひらがな/カタカナ/全角半角の揺れ・記号や空白を挟んだ回避・英単語の境界・連投の制限）",
    group: "integration",
    purpose:
      "投稿・コメント・ニックネームの自動チェック。表記ゆれと記号・ゼロ幅文字を挟んだ回避を吸収して NG ワードを見つけ、元の文字列での位置でマスクする。英単語は単語境界で判定して無害な語（spamming など）に反応しない。同じ内容の連投・短い間隔の投稿の判定も含む。",
    tags: ["モデレーション", "NGワード", "コミュニティ", "投稿"],
    aliases: [
      "NG ワード 日本語 正規化",
      "荒らし 対策 投稿 間隔",
      "禁止語 フィルタ",
      "不適切 投稿 検知",
      "コメント フィルタ",
      "ワードフィルタ",
      "ニックネーム 禁止 語",
      "ユーザー 名 禁止 語",
      "通報 モデレーション",
    ],
    caution:
      "語の一覧は利用先で管理する。文脈を読む判定（皮肉・画像・新しい隠語）はできないので、通報導線と目視の確認を併用する。誤検知（地名・人名）への救済を用意する。",
  },
  {
    name: "inviteLinks",
    title:
      "招待リンク（有効期限・使用回数・メールやドメインの限定・失効・トークンはハッシュで保存）",
    group: "auth",
    runtime: "node",
    purpose:
      "推測できないトークンの招待リンクを発行し、有効期限・使える回数・本人のメールや会社のドメインへの限定・失効を検査して使用する。保存するのはハッシュだけで、画面表示前の確認（peek）と使用の確定（redeem）を分けている。",
    tags: ["招待", "ユーザー登録", "認証", "セキュリティ"],
    aliases: [
      "招待 リンク 期限 回数",
      "招待リンク",
      "招待コード",
      "紹介 コード 特典",
      "ワンタイム リンク",
      "チーム 招待",
      "サインアップ 招待",
      "メンバー 招待",
    ],
    caution:
      "Node.js 専用。メモリ版は単一プロセス用で、本番は DB の更新（UPDATE ... WHERE uses < max_uses）で使用回数を原子的に増やす。リンクはメール等で漏れうるので、権限の高いロールの招待は本人のメール限定にする。",
  },
  {
    name: "temporaryGrant",
    title:
      "期限つきの一時権限（理由つき申請・別の人の承認・最長時間・緊急付与の事後確認・失効・監査の記録）",
    group: "auth",
    purpose:
      "本番データの閲覧や管理者操作を、理由つきで申請し、別の人が承認したときだけ決めた時間だけ付与する（Just-In-Time アクセス）。自己承認の禁止、最長時間、承認者の限定、緊急時（ブレークグラス）の 1 時間付与と事後確認、失効、期限切れの掃除、すべての操作の監査記録を含む。",
    tags: ["権限", "特権アクセス", "承認", "監査"],
    aliases: [
      "一時 権限 昇格",
      "権限 申請 承認 期限付き",
      "JIT アクセス",
      "特権 昇格",
      "ブレークグラス",
      "緊急 権限",
      "期限付き 権限",
      "just in time access",
    ],
    caution:
      "メモリ版は単一プロセス用。本番は永続化し、isActive を認可の判定に組み込む。付与を実際の IAM に反映・取り消す処理（クラウドの一時ロールなど）は含まない。",
  },
  {
    name: "jaNumber",
    title:
      "日本語の数値表記（万・億・兆の区切り・漢数字・大字・「1.5万」「3億2千万」の数値化）",
    group: "japan",
    purpose:
      "123456789 を「1億2,345万6,789」や短い「1.23億」に、「百二十三」の漢数字や契約書・領収書向けの大字「壱千弐百参拾四」にする。逆に「3億2千万」「1.5万」「３，０００円」「壱千弐百」などを数値へ戻し、解釈できなければ NaN を返す。",
    tags: ["数値", "日本語", "漢数字", "金額"],
    aliases: [
      "数値 桁区切り 日本語 万 億",
      "金額 漢数字 変換",
      "漢数字",
      "大字",
      "壱弐参",
      "万 億 表記",
      "金額 日本語 表記",
      "数字 日本語 読み",
    ],
    caution:
      "約 9,007 兆（Number の安全な整数の上限）までの整数。小数の漢数字（三割五分など）・読み仮名（いっせんにひゃく）は扱わない。",
  },
  {
    name: "jaSort",
    title:
      "日本語の並び替え（五十音順・自然順・ひらがな/カタカナ/半角の吸収・読みによる漢字の並び・索引の見出し）",
    group: "japan",
    purpose:
      "「file2 < file10」の自然順と五十音順で並べる。ひらがな・カタカナ・半角カナ・全角英数の揺れを鍵の正規化で吸収し、漢字の氏名などは読み（ふりがな）を渡して五十音で並べる。あ行・か行…・A〜Z・0-9 の索引見出しも返す。",
    tags: ["並び替え", "五十音", "日本語", "索引"],
    aliases: [
      "日本語 並び替え 五十音 ソート",
      "自然順 ソート ファイル名",
      "五十音順",
      "あいうえお順",
      "名簿 並び替え",
      "ふりがな ソート",
      "自然順ソート",
      "索引 見出し",
    ],
    caution:
      "漢字そのものの順序は ICU の既定（部首・画数）で、読み順にはならない。読みを渡すこと。Node.js は full-icu（既定）が前提で、ブラウザの照合順は環境で微妙に違う。",
  },
  {
    name: "fiscalCalendar",
    title:
      "年度・四半期・ISO 週の計算（4 月始まり/10 月始まりなど・年度と四半期の期間・週番号と週の月曜日）",
    group: "japan",
    purpose:
      "日付から年度（始まる年）・四半期・年度内の月番号を求め、年度・四半期の開始日と終了日（うるう年の 2 月末も）を出す。ISO 8601 の週番号（年またぎの第 1 週・第 53 週）と週の月曜日の日付、「2026年度 第1四半期」の表記も返す。",
    tags: ["年度", "四半期", "会計", "週番号"],
    aliases: [
      "年度 判定 会計 4月始まり",
      "四半期 計算",
      "週番号 ISO",
      "週次 レポート 期間",
      "会計年度",
      "決算期",
      "年度 開始日 終了日",
      "第1四半期",
      "月次 週次 集計 期間",
    ],
    caution:
      "日付は YYYY-MM-DD の文字列でタイムゾーンを扱わない（日本時間の日付を渡す）。会計年度が暦の月と一致しない 52/53 週決算は含まない。",
  },
  {
    name: "cancellationPolicy",
    title:
      "予約のキャンセル料と返金額（利用日までの日数で段階的な率）と定員つきのキャンセル待ち（繰り上げ・承諾期限）",
    group: "japan",
    purpose:
      "利用日の何日前にキャンセルしたかで率が変わる手数料（7 日前まで無料・3 日前 30% など）を暦日で計算し、手数料と返金額を返す。定員つきの参加者管理では、満員なら待ちに入り、キャンセルで先頭から繰り上げ、承諾期限が切れたら次の人へ回す。",
    tags: ["予約", "キャンセル", "宿泊", "イベント"],
    aliases: [
      "予約 キャンセル ポリシー 返金率",
      "キャンセル料 計算",
      "キャンセル待ち 繰り上げ",
      "イベント 参加 登録 定員 キャンセル待ち",
      "ウェイティングリスト",
      "キャンセルポリシー",
      "定員 管理",
    ],
    caution:
      "日数は暦日（時刻は見ない）。返金の実行・決済会社への取り消しは含まない。キャンセル料の率は消費者契約法などの上限に注意し、約款で定める。",
  },
  {
    name: "saasMetrics",
    title:
      "SaaS の指標計算（MRR の動き・NRR/GRR・解約率・LTV・回収期間・NPS・CSAT）",
    group: "data",
    purpose:
      "顧客ごとの月次の MRR から、新規・拡大・縮小・解約・再開に分けた増減、NRR・GRR・顧客数ベースの解約率を出す（start + 増減 = end の検算つき）。LTV・CAC 回収期間・NPS・CSAT の計算も含む。",
    tags: ["SaaS", "KPI", "サブスク", "分析"],
    aliases: [
      "解約 率 チャーン 計算",
      "LTV 計算",
      "MRR ARR 計算",
      "NPS 計算",
      "CSAT 集計",
      "チャーンレート",
      "NRR",
      "ネットレベニューリテンション",
      "サブスク KPI",
    ],
    caution:
      "MRR の定義（年額契約の月割り・割引・従量の扱い）は利用先で決めて渡す。コホート分析・予測は含まない。",
  },
  {
    name: "velocityRules",
    title:
      "不正検知のベロシティルール（時間窓での回数・合計金額・異なる値の数・review と block の判定）",
    group: "payment",
    purpose:
      "同じカード・IP・端末・ユーザーからの試行を時間窓で数え、回数・合計金額・異なる値の種類数がしきい値を超えたら review か block を返す。複数ルールの合成（block 優先）と古い記録の掃除に対応する。",
    tags: ["不正検知", "決済", "セキュリティ", "リスク"],
    aliases: [
      "不正 検知 ルール ベロシティ",
      "ベロシティチェック",
      "カード不正",
      "クレジットカード 試行 制限",
      "不正利用 検知",
      "カードテスト 攻撃",
      "リスクルール",
    ],
    caution:
      "メモリ版は単一プロセス用（複数台では Redis などへ）。ルールのしきい値は事業ごとに調整が必要で、機械学習による判定は含まない。誤検知の救済（問い合わせ導線）を用意する。",
  },
  {
    name: "partialRefund",
    title:
      "部分返金の按分（クーポン・ポイント利用・税率別の税・複数回の返品でも全返品と一致）",
    group: "payment",
    purpose:
      "注文全体のクーポン値引きとポイント利用を行へ按分し、返品する行・数量ごとの返金額（現金）と戻すポイント、含まれる消費税を出す。端数は最大剰余法で配り、何回に分けて返品しても合計が全返品と一致する。",
    tags: ["返金", "EC", "ポイント", "決済"],
    aliases: [
      "返金 部分 返金 按分",
      "ポイント 利用 按分 返金",
      "一部返品",
      "返品 返金額 計算",
      "クーポン 按分 返金",
      "部分返品",
    ],
    caution:
      "送料は refundShipping で指定した場合だけ返す。決済会社への返金の実行・返品の可否判断は含まない。税込価格を前提にしている。",
  },
  {
    name: "weightedLottery",
    title:
      "重み付き抽選（シード付き乱数で再現可能・非復元の複数当選・賞品の確率ガチャ）",
    group: "payment",
    purpose:
      "公開できるシードから同じ結果を再現できる抽選。応募者の並び順に依らず、重みに比例して重複なく複数名を選ぶ（Efraimidis–Spirakis 法）。賞品ごとの確率で 1 回引く処理は、確率の合計が 1 でなければ拒否する。",
    tags: ["抽選", "キャンペーン", "ガチャ", "乱数"],
    aliases: [
      "キャンペーン 当選 確率",
      "抽選 重み付き",
      "当選者 抽選",
      "懸賞 抽選",
      "ガチャ 確率",
      "シード 乱数",
      "抽選 再現",
    ],
    caution:
      "乱数は暗号用ではない（シードが推測できると結果が予測される）。賞品表示法・景品規制、ガチャの確率表示は法令を確認する。公平性を示すにはシードの元（締切時刻・公開値）を事前に公開する。",
  },
  {
    name: "consistentHash",
    title:
      "コンシステントハッシュ（ハッシュリング・仮想ノード・重み付け・複製先の取得・増減で移るキーを最小限に）",
    group: "infra",
    purpose:
      "キャッシュ・シャード・ワーカーへの振り分けで、ノードを増減しても移動するキーを約 1/N に抑える。仮想ノードで偏りを減らし、ノードごとの重み、担当ノードから時計回りの複製先 n 個の取得に対応する。",
    tags: ["分散システム", "シャーディング", "キャッシュ", "ハッシュ"],
    aliases: [
      "ハッシュ 一貫性 シャーディング",
      "コンシステントハッシュ",
      "ハッシュリング",
      "consistent hashing",
      "シャード 振り分け",
      "キャッシュ 分散",
      "仮想ノード",
      "負荷分散 ハッシュ",
    ],
    caution:
      "ハッシュは暗号用途ではない。ノード名・仮想ノード数を変えると配置が変わるので、運用中は固定する。データの移行（リバランス）自体は含まない。",
  },
  {
    name: "emailNormalize",
    title:
      "メールアドレスの正規化と重複判定（Gmail のドット・+タグ・googlemail・全角・IDN・使い捨てドメインの拒否）",
    group: "auth",
    purpose:
      "会員登録の重複チェック用に、同じ受信箱に届くアドレスを同じキーにする（uniqueKey）。形式の検査、全角・空白・ドメインの大文字の補正、日本語ドメインの punycode 化、使い捨てアドレスのドメイン判定（サブドメイン対応）を含む。",
    tags: ["メール", "会員登録", "重複判定", "バリデーション"],
    aliases: [
      "メール アドレス 正規化 エイリアス",
      "使い捨て メール ドメイン 判定",
      "メールアドレス 重複",
      "Gmail ドット",
      "プラスアドレス",
      "メール 検証",
      "メールアドレス 形式チェック",
    ],
    caution:
      "到達可能性（実在・受信可否）は検査しない。確認メールで確かめる。+タグを外すのは対象ドメインだけ（独自ドメインでは別人のアドレスになりうる）。使い捨てドメインの一覧は利用先で管理する。",
  },
  {
    name: "recordSurvivorship",
    title:
      "重複レコードの統合（ゴールデンレコード・項目ごとの採用規則・採用元の記録・食い違いの一覧）",
    group: "data",
    purpose:
      "名寄せで同じ人・会社と判定された複数のレコードを、項目ごとの規則（最新・最長・最頻・入力順の最初の非空・ソース優先）で 1 件にまとめる。各項目をどのレコードから採ったか、値が食い違った項目の候補も返し、人の確認に回せる。",
    tags: ["名寄せ", "マスタ統合", "データ品質", "MDM"],
    aliases: [
      "重複 レコード 統合 マスタ",
      "ゴールデンレコード",
      "マスタ 統合",
      "サバイバーシップ",
      "顧客 名寄せ 統合",
      "データ 統合 ルール",
      "マージ 規則",
    ],
    caution:
      "同一かどうかの判定（名寄せ）は含まない（あいまい一致の部品と組み合わせる）。統合後の参照元（外部キー）の付け替えと、元レコードの保管・取り消しは利用先で設計する。",
  },
  {
    name: "refreshRotation",
    title:
      "リフレッシュトークンのローテーション（使い捨て・再利用の検知で系列ごと失効・再送の猶予・ハッシュ保存）",
    group: "auth",
    runtime: "node",
    purpose:
      "リフレッシュトークンを使うたびに新しいものへ交換し、使用済みのトークンが猶予後に再び使われたら盗用とみなして同じ系列をすべて失効させる。通信の再試行による再送は系列を壊さずに失敗させる。保存するのは SHA-256 のハッシュだけ。",
    tags: ["認証", "JWT", "リフレッシュトークン", "セキュリティ"],
    aliases: [
      "JWT リフレッシュ ローテーション",
      "リフレッシュトークン",
      "トークン ローテーション",
      "盗用検知",
      "refresh token rotation",
      "リフレッシュトークン 再利用検知",
      "ログイン 維持",
    ],
    caution:
      "Node.js 専用。メモリ版は単一プロセス用で、本番は DB 用の TokenStore を実装する（交換は原子的に）。Cookie は HttpOnly・Secure・SameSite を付ける。アクセストークンの発行・検証は含まない。",
  },
  {
    name: "paidLeave",
    title:
      "年次有給休暇の付与日数と取得義務（労基法 39 条・比例付与・年 5 日の時季指定・2 年で失効・残日数）",
    group: "japan",
    purpose:
      "入社日から付与日（6 か月後と以降 1 年ごと）・付与日数（通常 10〜20 日、週 4 日以下かつ週 30 時間未満は比例付与）・失効日を出し、年 10 日以上付与された人の年 5 日の取得義務の期限・残り・時季指定が必要な時期を判定する。古い付与分から消化する残日数の計算も含む。",
    tags: ["有給休暇", "人事", "労務", "勤怠"],
    aliases: [
      "有給 休暇 付与 日数 計算",
      "有給 時季指定 5日 取得義務",
      "有給休暇",
      "年休",
      "比例付与",
      "付与日数",
      "年5日 取得義務",
      "有給 残日数",
    ],
    caution:
      "2026 年時点の労基法の定め。出勤率 8 割の判定は呼び出し側（attendedEnough）で行う。会社独自の前倒し付与・時間単位年休・計画的付与は含まない。法的判断は社労士に確認する。",
  },
  {
    name: "inventoryCosting",
    title:
      "棚卸資産の原価計算（先入先出法・移動平均法・総平均法・払出原価と期末棚卸高）",
    group: "japan",
    purpose:
      "受け払いの記録から、先入先出法・移動平均法・総平均法のそれぞれで払出原価と期末棚卸高を出す。端数は払出原価で丸め、期末は総額から引くので、払出原価 + 期末 = 受入総額が必ず成り立つ。期首残高・在庫不足の検出に対応する。",
    tags: ["在庫", "原価計算", "棚卸資産", "経理"],
    aliases: [
      "棚卸資産 評価 移動平均 先入先出",
      "先入先出法",
      "移動平均法",
      "総平均法",
      "払出原価",
      "期末棚卸高",
      "在庫評価",
      "FIFO 原価",
      "原価計算 在庫",
    ],
    caution:
      "税務上の評価方法の届出（最終仕入原価法など）や、低価法・評価損は含まない。受入・払出は時系列に並べて渡す（総平均法は順序を問わない）。",
  },
  {
    name: "simplifiedTax",
    title:
      "消費税の簡易課税と 2 割特例の納付額（みなし仕入率・75% 特例・国税と地方消費税・端数処理）",
    group: "japan",
    purpose:
      "課税売上（税抜・税率別）から、簡易課税のみなし仕入率（第 1〜6 種）による控除と納付税額を出す。複数事業は原則と 75% 特例を比べて有利な方を採り、国税（課税標準 1,000 円未満切り捨て・納付 100 円未満切り捨て）と地方消費税を分けて返す。2 割特例の概算と適用期間の判定も含む。",
    tags: ["消費税", "簡易課税", "税務", "経理"],
    aliases: [
      "消費税 簡易課税 計算",
      "簡易課税",
      "みなし仕入率",
      "インボイス 2割特例",
      "2割特例",
      "消費税 納付額",
      "地方消費税",
      "消費税 申告",
    ],
    caution:
      "概算用で、申告書の作成・税務判断は税理士に確認する。2 割特例は 2026-09-30 までに始まる課税期間まで。事業区分の判定・兼営の細かい特例（2 業種で 75% など）は含まない。",
  },
  {
    name: "cartTotals",
    title:
      "ショッピングカートの合計計算（クーポンの按分・送料無料のしきい値・税率別の消費税・内税/外税・端数処理）",
    group: "payment",
    purpose:
      "商品・数量・税率からカートの合計を出す。クーポン（割合・定額・上限額）は最大剰余法で行へ按分し、送料は割引後の金額で無料判定、消費税は税率ごとに 1 回だけ端数処理する（適格請求書の方式）。あといくらで送料無料かも返す。",
    tags: ["EC", "カート", "消費税", "クーポン"],
    aliases: [
      "カート 合計 計算 送料無料 閾値",
      "カート 合計",
      "送料無料",
      "クーポン 按分",
      "税率別 内訳",
      "内税 外税",
      "割引 按分",
      "ECサイト 計算",
      "税込 税抜 表示 切り替え",
    ],
    caution:
      "金額は円の整数。クーポンの併用・対象商品の限定・ポイント利用は含まない（呼び出し側で割引額を決めて渡す）。送料は税込で指定する。",
  },
  {
    name: "releaseNotes",
    title:
      "Conventional Commits から次のバージョンと変更履歴を作る（セマンティックバージョニング・CHANGELOG の Markdown）",
    group: "infra",
    purpose:
      "git log の件名・本文を解釈し、破壊的変更 > feat > fix/perf の順で次のバージョン（x.y.z）を決め、新機能・不具合の修正などに分けた日本語の変更履歴を作る。0.x の間の扱い（pre1）も選べる。",
    tags: ["リリース", "CHANGELOG", "バージョニング", "Git"],
    aliases: [
      "変更履歴 CHANGELOG 生成",
      "リリース 自動化 セマンティック バージョニング",
      "セマンティックバージョニング",
      "semver",
      "conventional commits",
      "コミット メッセージ 規約",
      "リリースノート",
      "CHANGELOG",
    ],
    caution:
      "git の実行（タグ・ログ取得）は含まない。件名の形式（type(scope)!: 説明）が守られていないコミットは無視される。",
  },
  {
    name: "jsonLd",
    title:
      "構造化データ JSON-LD の生成（パンくず・FAQ・商品・記事・組織）と script への安全な埋め込み",
    group: "output",
    purpose:
      "schema.org の JSON-LD（BreadcrumbList・FAQPage・Product・Article・Organization）を、必須項目・絶対 URL・日付・評価の範囲を検査して作る。script に埋め込むときの </script> での脱出と行区切り文字を防ぐシリアライズ付き。",
    tags: ["SEO", "構造化データ", "JSON-LD", "schema.org"],
    aliases: [
      "構造化データ JSON-LD",
      "リッチリザルト",
      "パンくずリスト 構造化",
      "FAQ 構造化データ",
      "商品 構造化データ",
      "schema.org",
      "SEO メタ OGP",
    ],
    caution:
      "Google のリッチリザルトの要件は変わるので、公開前にリッチリザルトテストで確認する。ページに表示していない内容を構造化データに入れない。",
  },
  {
    name: "syncMerge",
    title:
      "オフライン同期のマージ（HLC 時計・項目ごとの Last-Write-Wins・削除の墓石・3 点マージと競合の検出）",
    group: "data",
    purpose:
      "複数の端末がオフラインで編集したレコードを統合する。端末の時計がずれても因果の順序を保つハイブリッド論理時計、項目ごとに新しい方を採る可換・冪等なマージ、削除を伝える墓石、共通の祖先からの 3 点マージで競合を検出して返す。",
    tags: ["同期", "オフライン", "競合解決", "CRDT"],
    aliases: [
      "オフライン 同期 競合 解決",
      "競合解決",
      "Last Write Wins",
      "LWW",
      "ハイブリッド論理時計",
      "3way マージ",
      "差分 マージ 3way",
      "モバイル 同期",
      "リアルタイム 共同編集",
    ],
    caution:
      "テキストの文字単位の共同編集（CRDT / OT）は扱わない。項目単位の LWW は同じ項目の同時編集で一方が失われるので、重要な項目は threeWayMerge で競合を利用者に見せる。",
  },
  {
    name: "ogpCard",
    title:
      "OGP 画像の SVG 生成（1200×630・日本語の折り返しと禁則・行数の上限・エスケープ）",
    group: "output",
    purpose:
      "記事タイトル・サイト名・著者から、SNS 共有用の OGP カード（SVG）を動的に作る。全角 2・半角 1 の表示幅で折り返し、句読点の行頭禁則、行数の上限と省略記号、XML と色の属性のエスケープに対応する。",
    tags: ["OGP", "SVG", "SNS", "画像生成"],
    aliases: [
      "OGP 画像 動的 生成",
      "OGP 画像",
      "ソーシャルカード",
      "シェア画像",
      "サムネイル 自動生成",
      "og:image",
      "SNS 共有 画像",
    ],
    caution:
      "出力は SVG。X や Facebook は SVG の og:image を表示しないので、PNG に変換して配信する（resvg・sharp・ブラウザ）。フォントは変換側に日本語フォントを用意する。",
  },
  {
    name: "budgetVariance",
    title:
      "予算と実績の差異分析と損益分岐点（科目ごとの差額・差異率・有利不利・重要な差異・営業利益の差異・CVP 分析）",
    group: "japan",
    purpose:
      "科目ごとに実績 - 予算の差額・差異率・有利/不利（収益と費用で向きが逆）を出し、率や金額のしきい値で重要な差異を抜き出す。固定費・単価・変動費から損益分岐点の数量と売上、目標利益に必要な数量、安全余裕率も計算する。",
    tags: ["予算管理", "差異分析", "損益分岐点", "経理"],
    aliases: [
      "予算 実績 差異",
      "損益分岐点",
      "予実管理",
      "差異率",
      "CVP 分析",
      "限界利益",
      "安全余裕率",
      "見積 原価 計算 粗利",
      "予算実績対比",
    ],
    caution:
      "金額は円の整数を想定する。差異の原因分解（数量差異・価格差異）は含まない。損益分岐点は固定費・変動費の区分が前提で、区分の妥当性は利用先で確認する。",
  },
  {
    name: "cashflowForecast",
    title:
      "キャッシュフロー予測（入金・支払の予定から日ごとの残高・最低残高・資金ショートの日と不足額）",
    group: "japan",
    purpose:
      "期首残高と入金・支払の予定から、期間の日ごとの残高、最低残高の日、下限残高を下回る最初の日と最大の不足額を出す。入金予定は請求の支払サイト（billingTerms）から作れる。",
    tags: ["資金繰り", "キャッシュフロー", "予測", "経理"],
    aliases: [
      "キャッシュフロー 予測",
      "資金繰り表",
      "資金ショート",
      "残高 予測",
      "入金予定 支払予定",
      "資金繰り",
    ],
    caution:
      "予定が確定している入出金だけの単純な積み上げ（確率・季節変動は扱わない）。期間前の予定は期首残高に含まれている前提で無視する。",
  },
  {
    name: "controlChart",
    title:
      "管理図（X̄-R・個別値 I-MR・不良率 p 管理図の管理限界とウェスタン・エレクトリック則の異常判定）",
    group: "data",
    purpose:
      "製造・検査・運用の測定値から管理限界線を作り、1 点の逸脱・2σ/1σ の偏り・8 点連続の片寄りなどの異常を見つける。サブグループ n=2〜10 の係数表、検査数が変わる不良率の限界、異常の種類と位置の一覧を返す。",
    tags: ["品質管理", "SPC", "管理図", "製造"],
    aliases: [
      "不良率 管理図",
      "管理図",
      "Xbar-R",
      "工程能力",
      "ウェスタンエレクトリック",
      "統計的品質管理",
      "不良率",
      "異常検知 工場",
    ],
    caution:
      "管理限界は工程が安定している期間のデータから作る（異常な点を除いて再計算する）。測定値が正規分布に近い前提。工程能力指数（Cp/Cpk）は含まない。",
  },
  {
    name: "memberTier",
    title:
      "会員ランクの判定（期間内の累計でランクを決める・昇格は即時で降格は 1 段ずつ・次のランクまでの進捗）",
    group: "japan",
    purpose:
      "期間内の利用額・ポイントの累計から会員ランクを決め、あといくらで次のランクかを返す。期間の切り替えでは昇格は一気に、降格は 1 段ずつ（即時降格にも切り替え可）にして、急に特典を失わないようにする。",
    tags: ["会員", "ランク", "ロイヤルティ", "EC"],
    aliases: [
      "会員ランク 判定",
      "会員ランク",
      "ステータス ランク",
      "ゴールド会員",
      "昇格 降格",
      "ロイヤルティ プログラム",
      "ティア",
    ],
    caution:
      "ランクの期間集計（何を累計に含めるか・返品の戻し）は呼び出し側で決める。ランクの特典・通知は含まない。",
  },
  {
    name: "captchaVerify",
    title:
      "CAPTCHA のサーバー側検証（Cloudflare Turnstile・reCAPTCHA・hCaptcha の siteverify・ホスト名・アクション・スコアの確認）",
    group: "auth",
    purpose:
      "フォーム送信時にブラウザが付けた CAPTCHA トークンをサーバーで検証する。ホスト名・アクション名・reCAPTCHA v3 のスコアを確かめ、通信障害・壊れた応答では閉じる（理由を返すので、障害時に通すかは呼び出し側で決める）。",
    tags: ["CAPTCHA", "bot対策", "フォーム", "スパム"],
    aliases: [
      "reCAPTCHA",
      "Turnstile",
      "hCaptcha",
      "bot 検知",
      "スパム対策",
      "問い合わせ フォーム スパム対策",
      "siteverify",
      "ボット対策",
      "reCAPTCHA Turnstile",
    ],
    caution:
      "トークンは 1 回しか使えず、数分で失効する。secret はサーバーだけに置く。IP はプロキシ越しなら信頼できるヘッダーから取る。CAPTCHA だけで十分とせず、レート制限と併用する。",
  },
  {
    name: "idempotentConsumer",
    title:
      "冪等なメッセージ消費（受信箱パターン・重複配信の排除・処理中のリース・失敗時の再処理）",
    group: "infra",
    purpose:
      "Kafka・RabbitMQ・SQS・Pub/Sub など少なくとも 1 回届く配信で、同じメッセージ ID の二重処理を防ぐ。処理中・完了を記録し、失敗したら記録を消して再配信でやり直せる。保存先は InboxStore を実装して差し替える。",
    tags: ["メッセージキュー", "冪等", "Kafka", "RabbitMQ"],
    aliases: [
      "Kafka コンシューマ 冪等 リトライ DLQ",
      "デッドレターキュー 重複 再処理",
      "メッセージ 二重 処理 防止 キュー",
      "Kafka コンシューマ",
      "RabbitMQ キュー",
      "メッセージ 重複排除 コンシューマ",
      "受信箱パターン",
      "inbox pattern",
      "二重処理防止",
      "at-least-once",
      "冪等コンシューマ",
      "メッセージブローカー",
    ],
    caution:
      "メモリ版は単一プロセス用。複数台では DB の一意制約や Redis で InboxStore を実装する。副作用と完了記録を同じトランザクションに入れられない場合、handler 自身も冪等にする（完了記録の直前で落ちると再実行される）。",
  },
  {
    name: "modelFallback",
    title:
      "生成 AI のモデル切り替え（429・5xx・タイムアウトで次のモデルへ・続けて失敗したモデルのクールダウン）",
    group: "ai",
    purpose:
      "主モデルが過負荷・障害のとき、優先順に次のモデルへ回す。入力の誤り（400・401 など）は打ち切り、続けて失敗したモデルは一定時間後回しにする。呼び出しは関数で渡すので SDK に依存しない。",
    tags: ["LLM", "フォールバック", "可用性", "生成AI"],
    aliases: [
      "LLM モデル フォールバック 障害 切替",
      "LLM 障害 別モデル 切替",
      "429 レート制限 モデル 切り替え",
      "LLM フォールバック モデル切り替え",
      "モデル フォールバック",
      "LLM 冗長化",
      "429 リトライ モデル",
      "プロバイダ切り替え",
      "クールダウン",
    ],
    caution:
      "モデルごとに出力の癖・上限トークン・ツール対応が違うので、切り替え先でも同じ出力検証を通す。課金・データ送信先が変わるプロバイダ間の切り替えは、契約と個人情報の扱いを確認してから。",
  },
  {
    name: "notificationPrefs",
    title:
      "通知設定の解決（イベント×チャネル・利用者→組織→既定の優先・必須通知・夜間の静音時間）",
    group: "integration",
    purpose:
      "この人に、このイベントを、どのチャネル（メール・プッシュ・SMS・アプリ内・Slack）で送るかを決める。セキュリティ通知など切れない通知、利用者・組織・システムの優先順、タイムゾーンつきの静音時間（push / sms を朝まで保留）、保存前の設定の整形を含む。",
    tags: ["通知", "設定", "プッシュ通知", "メール"],
    aliases: [
      "通知 設定 ユーザー別",
      "通知設定",
      "通知 オプトアウト",
      "静音時間",
      "おやすみモード",
      "通知チャネル",
      "notification preferences",
      "配信停止 設定",
    ],
    caution:
      "保留した通知を朝に送る処理（キューとスケジューラ）は含まない。マーケティング通知は法令（特定電子メール法など）の同意・配信停止の要件を別途満たす。",
  },
  {
    name: "propertyCheck",
    title:
      "性質ベースのテスト（ランダムな入力・seed で再現・反例を最小まで縮める）",
    group: "data",
    purpose:
      "整数・文字列・配列・オブジェクトなどの入力を種つきの乱数で何百回も作り、常に成り立つはずの性質（往復で元に戻る・並べ替えで件数が変わらない等）を確かめる。破れたら入力を縮めて最小に近い反例と seed を報告する。",
    tags: ["テスト", "testing", "property-based-testing", "fuzz"],
    aliases: [
      "プロパティベーステスト",
      "PBT",
      "fast-check",
      "QuickCheck",
      "Hypothesis",
      "ランダムテスト",
      "反例の縮小",
      "shrinking",
    ],
    caution:
      "filter で作った値は条件を満たさない候補を飛ばすため、最小の手前で縮めるのが止まることがある（map で作れるなら map にする）。chain で作った値は後段だけを縮める。本格的な用途は fast-check を検討する。",
  },
  {
    name: "testFactory",
    title:
      "テストデータのファクトリー（既定値・連番・トレイト・深い上書き・関連データ・保存）",
    group: "data",
    purpose:
      "モデルごとに既定値と連番を定義し、テストでは意味のある項目だけを上書きして作る。admin・停止中などの状態はトレイトとしてまとめ、関連データは呼ばれたときに別のファクトリーで作る。resetSequences でテストごとに連番を戻せる。",
    tags: ["テスト", "testing", "factory", "fixture", "test-data"],
    aliases: [
      "ファクトリー",
      "factory_bot",
      "fishery",
      "テストデータ生成",
      "フィクスチャ",
      "ビルダー",
      "トレイト",
    ],
    caution:
      "既定値に関数を書くと連番から値を作る関数として呼ばれる（関数そのものを値にしたい項目は onBuild で入れる）。上書きで undefined を渡した項目は無視される。連番はプロセス内だけで、並列のテストファイル間では独立。",
  },
  {
    name: "snapshotNormalize",
    title:
      "スナップショット用の正規化（UUID・日時・JWT・ポートを名前へ・キーの並べ替え・循環参照）",
    group: "data",
    purpose:
      "毎回変わる UUID / ULID / ISO 日時 / ミリ秒時刻 / JWT / 長い 16 進トークン / localhost のポートを <UUID-1> のような名前へ置き換え、同じ値には同じ名前をつける。キーを並べ替え、Map / Set / Date / bigint / 循環参照も文字にして、安定したスナップショットにする。",
    tags: ["テスト", "testing", "snapshot", "golden"],
    aliases: [
      "スナップショットテスト",
      "toMatchSnapshot",
      "シリアライザー",
      "揮発する値のマスク",
      "ID の置き換え",
      "安定した出力",
    ],
    caution:
      "日付だけ（2026-04-01）や短い ID は置き換えない（maskKeys で指定する）。置き換えの規則は正規表現なので、業務上意味のある 32 桁以上の 16 進文字列も HEX に置き換わる（rules で調整する）。",
  },
  {
    name: "goldenFile",
    title:
      "ゴールデンファイルのテスト（期待ファイルとの比較・UPDATE_GOLDEN で更新・行単位の差分）",
    group: "data",
    runtime: "node",
    purpose:
      "帳票の HTML・CSV・生成したコード・CLI の出力を、リポジトリに置いた期待ファイルと比べる。無ければ作り（CI では作らずに失敗）、UPDATE_GOLDEN=1 で更新する。改行コードと末尾の改行の違いは無視し、違いは前後の行つきの差分で示す。",
    tags: ["テスト", "testing", "golden-file", "snapshot", "diff"],
    aliases: [
      "ゴールデンテスト",
      "承認テスト",
      "approval testing",
      "期待値ファイル",
      "出力の比較",
      "回帰テスト",
    ],
    caution:
      "期待ファイルは目で確かめてからコミットする（間違った出力を正解として固定しない）。日時など毎回変わる値は normalize で置き換えてから比べる。非常に大きなファイル同士の差分は中央をまとめて置き換えとして出す。",
  },
  {
    name: "contractMatch",
    title:
      "API の契約テスト（型で照合する matcher・例の値の生成・提供側での再生）",
    group: "data",
    purpose:
      "利用者側が必要とする応答の形を like / eachLike / regex / integer / iso8601 / uuid / nullable / optional で書き、実際の応答と照合して違いを JSON のパスつきで返す。契約から例の値を組み立ててモック応答に使い、同じ契約を提供側のテストで再生して両者のずれを防ぐ。",
    tags: ["テスト", "testing", "contract-testing", "api", "consumer-driven"],
    aliases: [
      "契約テスト",
      "コントラクトテスト",
      "Pact",
      "consumer-driven contract",
      "API の互換性",
      "応答の形の検証",
      "スキーマ照合",
    ],
    caution:
      "Pact Broker との連携・契約ファイルの共有は含まない（契約は TypeScript のモジュールとして両者で共有する前提）。追加の項目は互換として合格にする（禁じるなら strict で囲む）。日時の照合は形と暦の妥当性だけで、時差の解釈はしない。",
  },
  {
    name: "pairwise",
    title:
      "ペアワイズ法のテストケース生成（2 因子の組の網羅・制約・必須ケース・抜けの確認）",
    group: "data",
    purpose:
      "ブラウザ・OS・会員区分・支払い方法などの因子から、どの 2 因子の値の組も少なくとも 1 回出る少ないケースを貪欲法で作る。制約（Safari は Apple の OS だけ等）を関数で渡し、作れない組を報告する。手で作ったテスト項目書の抜けも調べられる。",
    tags: ["テスト", "testing", "pairwise", "combinatorial", "test-design"],
    aliases: [
      "オールペア法",
      "all-pairs",
      "直交表",
      "組み合わせテスト",
      "PICT",
      "テストケースの削減",
      "テスト設計",
    ],
    caution:
      "2 因子の組の網羅であり、3 因子以上の組み合わせで起きる不具合は見つからないことがある（重要な経路は seeds で必ず入れる）。最小のケース数は保証しない（貪欲法）。制約関数は一部の因子だけが決まった状態でも呼ばれるので、判断できないときは true を返す。",
  },
  {
    name: "diffCoverage",
    title:
      "変更した行のカバレッジ（LCOV と git diff の突き合わせ・基準での判定・PR 向けの表）",
    group: "infra",
    purpose:
      "LCOV（vitest / jest / c8 / pytest-cov）と git diff -U0 の差分から、プルリクエストで足した・変えた行のうちテストで実行された割合を出し、基準を下回れば CI を失敗させる。実行されていない行の範囲を Markdown の表で示す。",
    tags: ["テスト", "testing", "coverage", "ci", "lcov"],
    aliases: [
      "差分カバレッジ",
      "diff coverage",
      "変更行カバレッジ",
      "patch coverage",
      "カバレッジの基準",
      "Codecov の代わり",
    ],
    caution:
      "LCOV の DA 行（行カバレッジ）だけを見る。分岐カバレッジは見ない。LCOV のパスは差分側のパスと末尾一致で対応づけるので、同じ名前のファイルが複数のフォルダにあると取り違える可能性がある（include で絞る）。",
  },
  {
    name: "testShard",
    title:
      "CI のテストの分割（過去の実行時間で台ごとの時間をそろえる・JUnit XML から時間を集計）",
    group: "infra",
    purpose:
      "テストファイルを N 台へ、過去の実行時間を使って合計時間がそろうように配る（長いものから一番空いている台へ）。記録の無いファイルは中央値とみなし、同じ入力なら各台が別々に計算しても同じ分け方になる。JUnit XML からファイルごとの時間を集計し、前回の記録と混ぜて保存できる。",
    tags: ["テスト", "testing", "ci", "sharding", "parallel"],
    aliases: [
      "テストの並列化",
      "シャーディング",
      "shard",
      "matrix",
      "CI の高速化",
      "split tests",
      "実行時間の均等化",
    ],
    caution:
      "台の起動時間・テスト環境の準備時間は含まない。記録はファイル単位で、1 つのファイルが長すぎる場合はそのファイルの時間より短くはできない（ファイルを分ける）。各台で同じファイル一覧・同じ記録を使うこと。",
  },
  {
    name: "waitUntil",
    title:
      "非同期の結果を待つ（条件を満たすまで再確認・間隔の延長・最後の失敗理由・起きないことの確認）",
    group: "data",
    purpose:
      "E2E・結合テストで、キューの処理・メールの到着・行の増加などを固定の sleep ではなく条件で待つ。条件関数が値を返せばその値で終わり、タイムアウトには最後の値・例外と確認回数を入れる。一定時間成り立ち続けること（二重送信が起きない）や、値が落ち着くまでも待てる。",
    tags: ["テスト", "testing", "async", "polling", "e2e"],
    aliases: [
      "待機",
      "eventually",
      "waitFor",
      "ポーリング",
      "リトライ待ち",
      "非同期テスト",
      "flaky 対策",
    ],
    caution:
      "条件関数の中で副作用のある操作（送信・削除）をしない（何度も呼ばれる）。0 や空文字は「まだ」ではなく成功として扱う（false / null / undefined / 例外だけが「まだ」）。待つ時間の上限は CI の遅さに合わせて決める。",
  },
  {
    name: "fakeFetch",
    title:
      "テスト用の fetch（経路ごとの応答・順番に積む・呼び出しの記録・未登録の呼び出しの検出）",
    group: "data",
    purpose:
      "サーバーを立てずに、外部 API を呼ぶコードの成功・失敗・再試行を確かめる。メソッドと URL（/users/:id・正規表現・関数）で応答を決め、同じ経路に複数の応答を順番に積める。呼ばれた内容を記録し、未登録の呼び出しは本物へ出さずに例外にし、使われなかった応答も見つける。",
    tags: ["テスト", "testing", "mock", "fetch", "http"],
    aliases: [
      "fetch のモック",
      "HTTP モック",
      "msw",
      "nock",
      "API のスタブ",
      "外部 API のテスト",
      "テストダブル",
    ],
    caution:
      "fetch を引数・依存として受け取るコード向け（globalThis.fetch を差し替える場合はテストの後で戻す）。ストリーミングの応答・Cookie の保持・リダイレクトの追跡は模さない（応答関数で自分で作る）。",
  },
  {
    name: "approxEqual",
    title:
      "テストの深い比較（数値の許容誤差・順不同の配列・比べないパス・違いを全部パスつきで）",
    group: "data",
    purpose:
      "集計・金額計算・機械学習の出力・順序が決まらない API 応答を、意味のある違いだけで比べる。数値は絶対・相対の許容誤差（パスごとにも指定可）、順不同の配列は要素を対応づけてから比べ、updatedAt などのパスは比べない。違いは最初の 1 件で止めずに全部パスつきで返す。",
    tags: ["テスト", "testing", "assertion", "deep-equal", "tolerance"],
    aliases: [
      "近似比較",
      "toBeCloseTo",
      "浮動小数の比較",
      "順不同の比較",
      "深い比較",
      "アサーション",
      "差分の表示",
    ],
    caution:
      "順不同の配列の対応づけは貪欲法なので、要素がどれも少しずつ違う場合は最適な対応にならないことがある（違いの件数は多めに出る可能性）。Map / Set は比べない（配列に直してから渡す）。",
  },
  {
    name: "jwksVerify",
    title:
      "公開鍵（JWKS）での JWT の検証（OIDC の ID トークン・RS256 / ES256 / EdDSA・鍵の入れ替え・iss / aud / nonce）",
    group: "auth",
    purpose:
      "Entra ID・Auth0・Cognito・Google などの IdP が発行した ID トークン・アクセストークンを、Discovery で得た JWKS の公開鍵で検証する。許可するアルゴリズムを指定させて alg の差し替えを防ぎ、知らない kid なら間隔を空けて JWKS を取り直す。iss / aud / azp / exp / nbf / iat / nonce を時計のずれを許して確かめる。",
    tags: ["jwt", "jwks", "oidc", "oauth", "id-token"],
    aliases: [
      "JWT 検証",
      "RS256",
      "ES256",
      "公開鍵",
      "OpenID Connect",
      "IDトークン",
      "アクセストークンの検証",
      "kid",
      "鍵のローテーション",
    ],
    caution:
      "署名を確かめる前の decodeUnverified の中身は信用しない。HS256（共有の秘密）の JWT は別の部品を使う。JWE（暗号化された JWT）・x5c の証明書チェーンの検証には対応しない。",
  },
  {
    name: "htmlSanitize",
    title:
      "HTML の無害化（許可した要素と属性だけ・危険な URL の拒否・閉じ忘れの補正・DOM 不要）",
    group: "auth",
    purpose:
      "利用者が書いたリッチテキスト・メール本文・CMS の入力を、許可した要素と属性だけに絞る。script / style / iframe / svg は中身ごと消し、on* 属性・style・id を落とし、href / src は実体参照と制御文字を解いてから javascript: / data: などを拒否する。閉じ忘れを閉じ、出力はすべてエスケープし直すので、通し直しても変わらない。",
    tags: ["xss", "sanitize", "html", "rich-text"],
    aliases: [
      "サニタイズ",
      "サニタイザー",
      "XSS 対策",
      "DOMPurify",
      "sanitize-html",
      "HTML の無害化",
      "innerHTML",
      "タグの除去",
    ],
    caution:
      "完全な HTML パーサーではない。許可する要素・属性は必要な最小限にし、ブラウザで表示する前にも CSP を併用する。class を許すと CSS による表示の偽装ができるので注意。DOM が使えるならブラウザ側では DOMPurify も検討する。",
  },
  {
    name: "cspPolicy",
    title:
      "Content-Security-Policy の組み立てと点検（nonce と strict-dynamic・弱い指定の検出・違反レポートの集計）",
    group: "auth",
    purpose:
      "リクエストごとの nonce と strict-dynamic を使う CSP を組み立てて文字列にし、unsafe-inline・unsafe-eval・ワイルドカード・誰でもファイルを置ける CDN の許可など弱い指定を理由つきで挙げる。旧形式と Reporting API の違反レポートを読み、拡張機能による雑音を除いて読み込み先ごとに集計する。",
    tags: ["csp", "xss", "security-headers", "nonce"],
    aliases: [
      "コンテンツセキュリティポリシー",
      "CSP ヘッダー",
      "strict CSP",
      "CSP Evaluator",
      "report-uri",
      "report-to",
      "Report-Only",
      "Trusted Types",
    ],
    caution:
      "nonce は 1 リクエストごとに作り直し、キャッシュする HTML に埋めない（CDN でキャッシュするなら hash 方式を検討する）。まず Report-Only で出して違反を確認してから強制する。点検は主な項目だけで、すべての突破手法を判定するものではない。",
  },
  {
    name: "secretScan",
    title:
      "秘密情報の検出と伏せ字（API キー・トークン・秘密鍵・接続文字列・差分の追加行だけの検査）",
    group: "auth",
    purpose:
      "ログ・エラー報告・利用者が貼った設定・LLM へ渡す文章から、AWS / GitHub / Slack / Stripe / Google / Anthropic などのキー、JWT、秘密鍵、接続文字列のパスワード、秘密らしい設定値（エントロピーで判定）を見つけて伏せる。値そのものは返さず指紋だけを返し、CI では差分の追加行だけを調べる。",
    tags: ["secrets", "secret-scanning", "redaction", "dlp", "ci"],
    aliases: [
      "LLM 出力 PII 検出 マスク",
      "個人情報 マスク 出力",
      "ログ 秘密 伏せ字 API キー",
      "秘密情報の検出",
      "シークレットスキャン",
      "gitleaks",
      "trufflehog",
      "API キーの漏洩",
      "伏せ字",
      "マスク",
      "クレデンシャル",
    ],
    caution:
      "形の決まっていない秘密（社内の独自トークン・短いパスワード）は見落とすことがある（規則を足す）。見つかった秘密は、伏せるだけでなく必ず無効化・再発行する（履歴から消しても複製は残る）。",
  },
  {
    name: "httpSignature",
    title:
      "HTTP Message Signatures（RFC 9421）と Content-Digest（RFC 9530）の署名と検証",
    group: "auth",
    purpose:
      "サービス間の API 呼び出し・Webhook で、メソッド・URL・本文のハッシュ・選んだヘッダーに HMAC / Ed25519 / ECDSA / RSA-PSS で署名し、Signature-Input と Signature ヘッダーを作る。受け手は署名に含めるべき項目を自分で決め、created の古さ・期限・nonce の再利用・alg と鍵の一致を確かめる。RFC のテストベクターと一致することを確認済み。",
    tags: ["http-signatures", "rfc9421", "webhook", "hmac", "ed25519"],
    aliases: [
      "HTTP 署名",
      "メッセージ署名",
      "Signature-Input",
      "Content-Digest",
      "リクエスト署名",
      "改ざん検知",
      "リプレイ対策",
      "API 署名",
    ],
    caution:
      "構造化フィールドは署名に必要な範囲だけを読む簡易版で、コンポーネントのパラメーター（;sf・;key・;req など）には対応しない。本文の改ざんを防ぐには content-digest を署名に含め、受け手で本文と照合する。",
  },
  {
    name: "pwnedPassword",
    title:
      "漏洩したパスワードの照合（Have I Been Pwned・k-匿名性・パディング）と手元で分かる弱さの判定",
    group: "auth",
    purpose:
      "パスワードの SHA-1 の先頭 5 文字だけを Pwned Passwords API に送り、返った候補と手元で照合して漏洩済みのものを拒否する（NIST SP 800-63B）。よく使われるパスワード・1337 文字の置き換え・利用者のメールアドレスや名前・繰り返し・連続した文字も判定し、利用者向けの文言を返す。",
    tags: ["password", "hibp", "breach", "nist"],
    aliases: [
      "漏洩パスワード",
      "Have I Been Pwned",
      "Pwned Passwords",
      "パスワードの強度",
      "パスワードチェック",
      "k-anonymity",
      "既知のパスワード",
    ],
    caution:
      "API に届かないときに止めるか通すか（failOpen）を決めておく。照合は登録・変更の時だけ行い、ログイン時には平文を外部に出さない作りを保つ。User-Agent は API の利用規約に従って設定する。",
  },
  {
    name: "loginRisk",
    title:
      "ログインの危険度の判定（不可能な移動・初めての国や端末・失敗の多さ・匿名化の経路・時間帯）",
    group: "auth",
    purpose:
      "直前の成功ログインからの距離と時間で速度を出して不可能な移動を検出し、初めての国・端末、短時間の失敗の多さ、Tor や VPN からの接続、ふだんログインしない時間帯を点数にして、通す・追加の認証を求める・止めるを決める。理由をすべて返し、本人への通知文も作る。",
    tags: [
      "login",
      "anomaly-detection",
      "impossible-travel",
      "risk-based-auth",
      "mfa",
    ],
    aliases: [
      "不正ログイン検知",
      "不可能な移動",
      "impossible travel",
      "リスクベース認証",
      "追加認証",
      "ステップアップ認証",
      "異常なログイン",
      "なりすまし",
    ],
    caution:
      "位置は GeoIP の推定で、モバイル回線・VPN では大きくずれる（近い距離は判定しない・精度を渡す）。止めた理由を攻撃者に返さない。点数の重みとしきい値は利用者層に合わせて調整する。",
  },
  {
    name: "abacPolicy",
    title:
      "属性ベースのアクセス制御（ABAC・JSON の規則・属性どうしの比較・拒否優先・判定の理由）",
    group: "auth",
    purpose:
      "自分の部署の文書・自分の下書き・金額の上限以下の承認・社内ネットワークからだけ、のようにロールだけでは書けない権限を、利用者・対象・操作・環境の属性で書く。規則は JSON で保存でき、読み込み時に形を検査する。拒否の規則が優先し、どれにも当たらなければ拒否。当たった規則と外れた条件を返す。",
    tags: ["abac", "authorization", "policy", "access-control"],
    aliases: [
      "属性ベースアクセス制御",
      "ポリシーエンジン",
      "認可",
      "権限の規則",
      "OPA",
      "Cedar",
      "deny-overrides",
      "細かい権限",
    ],
    caution:
      "一覧の絞り込みで全件を評価すると遅い（件数が多いなら DB の条件に落とす）。属性の値は信頼できる出どころ（DB・認証済みのトークン）から入れ、リクエストの本文から取らない。IPv6 の cidr には対応しない。",
  },
  {
    name: "dependencyAudit",
    title:
      "依存関係の脆弱性検査の判定（npm audit / pip-audit・深刻度の基準・期限つきの例外・PR 向けの表）",
    group: "infra",
    purpose:
      "npm audit --json と pip-audit -f json の結果を読み、深刻度の基準以上のものがあれば CI を失敗させる。すぐ直せないものは理由と期限つきの例外でだけ認め、期限切れ・書き方の誤り・長すぎる期限はかえって失敗にする。使われなくなった例外も知らせ、プルリクエストに貼れる Markdown の表を作る。",
    tags: ["dependencies", "vulnerability", "npm-audit", "pip-audit", "ci"],
    aliases: [
      "脆弱性検査",
      "npm audit",
      "pip-audit",
      "依存関係の脆弱性",
      "SCA",
      "Dependabot",
      "例外の期限",
      "CVE",
    ],
    caution:
      "pip-audit の結果には深刻度が無い（moderate 相当として数える。必要なら OSV で引いて埋める）。到達しないコードかどうかの判定はしない（例外の理由に書く）。npm audit は 0 以外で終わるので CI では || true で続ける。",
  },
  {
    name: "regexSafety",
    title:
      "正規表現の ReDoS の点検（入れ子の繰り返し・重なる選択肢・並んだ繰り返し）と利用者の入力の安全な扱い",
    group: "auth",
    purpose:
      "正規表現を構文解析し、(a+)+ や (a|ab)* のような指数的に遅くなる形と、\\d+\\d+ のように長い入力で遅くなる形を理由つきで挙げる。利用者が登録するパターンは長さ・記法を絞ってから点検してコンパイルし、検索語は記号をエスケープする。照合する入力の長さも制限できる。",
    tags: ["redos", "regex", "dos", "input-validation"],
    aliases: [
      "ReDoS",
      "正規表現 DoS",
      "バックトラック",
      "破滅的バックトラック",
      "正規表現のエスケープ",
      "escapeRegExp",
      "safe-regex",
    ],
    caution:
      "判定は近似で、すべての遅い形を見つけるものではない（通っても入力の長さの上限は必ず設ける）。Node.js の --enable-experimental-regexp-engine や RE2 が使えるなら、利用者のパターンはそちらで実行するのが確実。",
  },
  {
    name: "signedUrl",
    title:
      "期限つきの署名 URL（パス・メソッド・クエリ・利用者への束縛・鍵の入れ替え）",
    group: "auth",
    purpose:
      "ダウンロード・画像の配信・メールのリンクに、パス・メソッド・期限・クエリと任意の束縛（利用者 ID など）を HMAC-SHA256 で署名した URL を発行し、配信側で検証する。束縛した値は URL に載せず、クエリの順番の違いは許すが、追加・書き換えは通さない。鍵 ID つきで鍵を入れ替えられる。",
    tags: ["signed-url", "hmac", "download", "expiring-link"],
    aliases: [
      "署名付き URL",
      "期限付きリンク",
      "presigned URL",
      "ダウンロードリンク",
      "一時的な共有",
      "トークン付き URL",
    ],
    caution:
      "URL はログ・リファラー・ブラウザの履歴に残るので、期限は短くし、配信時は Cache-Control: private, no-store と Referrer-Policy をつける。S3 / GCS / Azure の署名 URL が使えるならそちらを優先する。",
  },
  {
    name: "recoveryCodes",
    title:
      "多要素認証のリカバリーコード（使い捨て・ハッシュで保存・入力の揺れの吸収・残りの警告）",
    group: "auth",
    purpose:
      "認証アプリや端末をなくしたとき用の使い捨てコードを、読み間違えやすい文字を除いた 12 文字（60 ビット）で作り、ソルトつきのハッシュだけを保存する。小文字・空白・ハイフン・O と 0 の揺れを吸収して照合し、使ったコードは二度と使えない。残りが少なければ作り直しを促し、ダウンロード用の文書も作る。",
    tags: ["mfa", "2fa", "recovery-codes", "backup-codes"],
    aliases: [
      "リカバリーコード",
      "バックアップコード",
      "二要素認証の復旧",
      "予備のコード",
      "MFA の復旧",
      "使い捨てコード",
    ],
    caution:
      "試行回数の制限（ログイン試行の制限）を必ずかける。使ったことを本人へ通知する。同時に 2 つの要求で同じコードが使われないよう、保存は revision つきの更新・トランザクションで行う。",
  },
];

const GROUP_LABEL: Record<Spec["group"], string> = {
  auth: "認証・セキュリティ",
  payment: "金額・決済",
  japan: "日本向け",
  data: "データ・API",
  infra: "インフラ",
  integration: "外部連携",
  ai: "生成AI",
  output: "成果物・出力",
};
const dir = join(projectRoot, "scripts/catalog/biz-library");
const store = new CatalogStore();
const existing = await store.list();
const bySource = new Map(
  existing.map((s) => [String(s.source?.path ?? ""), s]),
);
const importDeps = (imports: string[]) =>
  [
    ...new Set(
      imports
        .filter((x) => !x.startsWith("."))
        .map((x) =>
          x.startsWith("node:")
            ? x.slice(5).split("/")[0]!
            : x.startsWith("@")
              ? x.split("/").slice(0, 2).join("/")
              : x.split("/")[0]!,
        ),
    ),
  ].map((name) => ({
    name,
    range: null as string | null,
    kind: "builtin" as const,
    notes: "標準ライブラリ。",
  }));

const now = new Date().toISOString();
let added = 0,
  updated = 0;
for (const s of SPECS) {
  const ext = s.ext ?? "ts";
  const lang = ext === "js" ? "javascript" : "typescript";
  const rel = `scripts/catalog/biz-library/${s.name}.${ext}`;
  const prev = bySource.get(rel);
  const read = async (f: string) =>
    (await readFile(join(dir, f), "utf8")).replace(/\r\n/g, "\n");
  const impl = {
    name: `${s.name}.${ext}`,
    language: lang,
    code: await read(`${s.name}.${ext}`),
    role: "implementation" as const,
  };
  const extras = await Promise.all(
    (s.extra ?? []).map(async (n) => ({
      name: `${n}.ts`,
      language: lang,
      code: await read(`${n}.ts`),
      role: "implementation" as const,
    })),
  );
  const exampleName = `example.${ext}`;
  const example = {
    name: exampleName,
    language: lang,
    code: await read(`${s.name}.example.${ext}`),
    role: "example" as const,
  };
  // 同梱テスト: <name>.snippet-test.ts があれば <name>.test.ts として登録する（実装と同じ階層で vitest が実行できる）
  const testSource = await read(`${s.name}.snippet-test.ts`).catch(() => null);
  const testFiles = testSource
    ? [
        {
          name: `${s.name}.test.ts`,
          language: lang,
          code: testSource,
          role: "test" as const,
        },
      ]
    : [];
  const analyzed = analyzeFiles([impl, ...extras]);
  const usesSqlite = analyzed.imports.includes("node:sqlite");
  const sqliteRequirement =
    "Node.js 22.13 以上（node:sqlite を使用）。@types/node も node:sqlite の型を含む版を使う。";
  const node = s.runtime === "node";
  const isGas = s.tech?.[0] === "Google Apps Script";
  const snippet = normalizeSnippet({
    schemaVersion: 2,
    id: prev?.id ?? randomUUID(),
    title: s.title,
    description: [
      s.purpose,
      `前提・注意: ${s.caution}`,
      usesSqlite
        ? `動作環境: ${sqliteRequirement}`
        : s.env
          ? s.env
          : isGas
            ? "動作環境: Google Apps Script（V8）。外部ライブラリ不要。"
            : node
              ? "動作環境: Node.js 20 以上（node:crypto を使用）。外部ライブラリ不要。"
              : "動作環境: Node.js 20 以上 / Cloudflare Workers / Deno / ブラウザ（Web 標準 API のみ使用）。外部ライブラリ不要。",
      `検証: ${s.verification ?? "単体テスト（tests/biz-*.test.ts）で境界値・異常系・攻撃的入力を検証済み。外部サービスへの実接続は未検証。"}`,
      "出典: 本リポジトリで作成（scripts/catalog/biz-library）。",
    ].join("\n"),
    technologies: s.tech ?? ["TypeScript"],
    category: "Utilities",
    tags: [
      ...(isGas ? ["javascript", "gas"] : ["typescript"]),
      GROUP_LABEL[s.group],
      ...s.tags,
      "authored",
    ],
    files: [impl, ...extras, example, ...testFiles],
    favorite: prev?.favorite ?? false,
    createdAt: prev?.createdAt ?? now,
    updatedAt: now,
    revision: prev ? prev.revision + 1 : 1,
    reuse: {
      status: "ready",
      purpose: s.purpose,
      useCases: [
        `${s.title}が必要な案件の実装で。`,
        s.purpose,
        ...(s.moreUses ?? []),
      ],
      notFor: [
        "実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え",
        "法令・税務・セキュリティの最終判断（利用先で確認する）",
      ],
      aliases: [s.name, GROUP_LABEL[s.group], ...s.aliases, ...s.tags],
      runtime: s.runtime ?? "universal",
      ssr: "compatible",
      dependencies: importDeps(analyzed.imports),
      requirements: [
        usesSqlite
          ? sqliteRequirement
          : isGas
            ? "Google Apps Script プロジェクトへ貼り付ける。"
            : node
              ? "Node.js 20 以上。"
              : "Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。",
      ],
      exports: analyzed.exports,
      exampleFiles: [exampleName],
      steps: [
        "対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。",
        `実装ファイル ${[impl, ...extras].map((f) => f.name).join("、")} を同じフォルダへ配置し、import パスを調整する。`,
        `${exampleName} を参考に呼び出しを組み込む。`,
        "前提・注意に書かれた制約（保存先・上限・外部サービス設定）を満たす。",
      ],
      adaptations: [
        "配置先・import パス・エラー型を対象プロジェクトの規約に合わせる。",
        "ログ出力・環境変数の取得方法を対象環境に合わせる。",
      ],
      invariants: [
        "セキュリティ上の検証（署名・有効期限・許可リスト・エスケープ）を弱めない。",
        "入力が不正な場合は黙って成功させず、例外または明示的な失敗を返す。",
      ],
      limitations: [
        s.caution,
        "外部サービスとの実接続・負荷条件は利用先で確認する。",
      ],
      checks: [
        "対象プロジェクトの型チェック・ビルドを実行する。",
        ...(testFiles.length
          ? [
              `同梱のテスト（${testFiles[0]!.name}）を利用先のvitestで実行する。`,
            ]
          : []),
        "使用例（" + exampleName + "）の入出力を確認する。",
        "本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。",
      ],
    },
    source: {
      path: rel,
      commit: null,
      sha256: createHash("sha256")
        .update([impl, ...extras].map((f) => f.code).join("\n"))
        .digest("hex"),
      modified: false,
    },
    provenance: [impl, ...extras].map((f) => ({
      file: f.name,
      path: `scripts/catalog/biz-library/${f.name}`,
      commit: null,
      note: "本リポジトリで作成。",
    })),
  });
  if (sameAuthored(prev, snippet)) continue;
  await store.write(keepVerification(prev, snippet));
  if (prev) updated++;
  else added++;
}
console.log(`updated ${updated}, registered ${added} business/AI snippets`);
