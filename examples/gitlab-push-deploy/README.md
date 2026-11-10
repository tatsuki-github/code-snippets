# gitlab-push-deploy

GitLabのPush通知から、指定プロジェクトとブランチに対応するデプロイ候補SHAを取り出します。 [公開募集](https://www.upwork.com/freelance-jobs/apply/Playwright-E2E-tests-GitLab-job-for-Next-Payload-CMS-site_~022118983876512378628/)

Node.js 22以上。サンプルは架空データを使い、ローカルで完結します。

```bash
npm ci
npm test
npm run build
npm --silent start -- samples/scenario.json
```

mainへの更新は候補にし、別ブランチ・ブランチ削除・認証に失敗したリクエストは区別します。

X-Gitlab-Token 方式のHTTPS配送に限定します。トークンは専用の秘密設定から渡し、候補SHAをデプロイする前に承認・重複排除を行います。 [公式仕様](https://docs.gitlab.com/user/project/integrations/webhook_events/#push-events)

スニペットは `gitlabPushHook` です。リポジトリ直下で `npm run build:mcp` を実行した後、このディレクトリで `npm run fetch:snippets` を実行するとMCPから再取得できます。
