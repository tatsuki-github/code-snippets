// Azure App Service（Linux）+ Node.js 22 LTS の Web アプリ（本番 + staging スロット）
// - システム割り当てマネージド ID（Key Vault 参照・Cosmos / Storage へのキーなし接続に使う）
// - HTTPS のみ・TLS 1.2 以上・FTP 無効（FTP / SCM の基本認証も無効）・Always On・正常性チェック
// - 秘密はアプリ設定に直接書かず Key Vault 参照（@Microsoft.KeyVault(...)）。MI に「Key Vault Secrets User」を付与する
// デプロイ: az deployment group create -g <rg> -f azureAppServiceNode22.bicep -p name=<name> keyVaultName=<kv>
// API バージョン・プロパティ名は Microsoft Learn の ARM テンプレート リファレンス（Microsoft.Web/sites）に合わせている。適用前に az bicep build で確認する。

@description('リソース名の基になる名前（英小文字・数字・ハイフン）。Web アプリ名は app-<name>（全世界で一意）')
@minLength(2)
@maxLength(40)
param name string

param location string = resourceGroup().location

@description('App Service プランの SKU。スロットと Always On には Standard（S1）以上が必要。P0v3 / P1v3 を推奨')
@allowed(['S1', 'P0v3', 'P1v3', 'P2v3'])
param skuName string = 'P0v3'

@description('インスタンス数（正常性チェックでの入れ替えには 2 以上が必要）')
@minValue(1)
param instanceCount int = 2

@description('起動コマンド。空なら package.json の start スクリプト')
param appCommandLine string = 'node dist/server.js'

@description('正常性チェックのパス（アプリの /healthz と合わせる）')
param healthCheckPath string = '/healthz'

@description('既存の Key Vault（RBAC モード）の名前。同じリソース グループにあるもの')
param keyVaultName string

@description('Key Vault のシークレット名 → アプリ設定名。例: { "DbPassword": "db-password" }')
param keyVaultSecretSettings object = {}

@description('ほかのアプリ設定（秘密を入れない）')
param appSettings object = {}

@description('Zip を wwwroot に展開せず、パッケージのまま実行する（読み取り専用になり、起動が速く、デプロイが原子的になる）')
param runFromPackage bool = true

@description('スワップしてもスロットに残すアプリ設定の名前（例: スロットごとに違う接続先）')
param stickySettingNames array = []

param tags object = {}

var appName = 'app-${name}'
var allTags = union({ ManagedBy: 'bicep', Stack: name }, tags)
var keyVaultSecretsUserRoleId = '4633458b-17de-408a-b874-0445c86b69e6' // Key Vault Secrets User（組み込みロール）

var baseSettings = union({
  // ビルド済みの成果物（node_modules を含む Zip）をデプロイする前提。Oryx のビルドを止める
  SCM_DO_BUILD_DURING_DEPLOYMENT: 'false'
  NODE_ENV: 'production'
  // 正常性チェックに連続で失敗したインスタンスを外すまでの回数（2〜10）
  WEBSITE_HEALTHCHECK_MAXPINGFAILURES: '5'
}, runFromPackage ? { WEBSITE_RUN_FROM_PACKAGE: '1' } : {}, appSettings)

// Key Vault 参照: 値はアプリが起動時に MI で取り出す（ポータル・ARM に秘密が残らない）
var secretSettings = toObject(items(keyVaultSecretSettings), item => item.key, item => '@Microsoft.KeyVault(VaultName=${keyVaultName};SecretName=${item.value})')
var allSettings = union(baseSettings, secretSettings)
var appSettingsArray = [for s in items(allSettings): { name: s.key, value: string(s.value) }]

var siteConfig = {
  linuxFxVersion: 'NODE|22-lts'
  appCommandLine: appCommandLine
  alwaysOn: true
  healthCheckPath: healthCheckPath
  minTlsVersion: '1.2'
  scmMinTlsVersion: '1.2'
  ftpsState: 'Disabled'
  http20Enabled: true
  use32BitWorkerProcess: false
  appSettings: appSettingsArray
}

resource plan 'Microsoft.Web/serverfarms@2024-04-01' = {
  name: 'asp-${name}'
  location: location
  kind: 'linux'
  sku: {
    name: skuName
    capacity: instanceCount
  }
  properties: {
    reserved: true // Linux プランには必須
  }
  tags: allTags
}

resource app 'Microsoft.Web/sites@2024-04-01' = {
  name: appName
  location: location
  kind: 'app,linux'
  identity: {
    type: 'SystemAssigned'
  }
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    clientAffinityEnabled: false // ステートレスにして ARR アフィニティ Cookie を使わない
    keyVaultReferenceIdentity: 'SystemAssigned'
    siteConfig: siteConfig
  }
  tags: allTags
}

// FTP と SCM（Kudu）の基本認証（発行プロファイルのユーザー名 / パスワード）を無効にする。デプロイは Entra ID（az / GitHub Actions の OIDC）で
resource ftpBasicAuth 'Microsoft.Web/sites/basicPublishingCredentialsPolicies@2024-04-01' = {
  parent: app
  name: 'ftp'
  properties: { allow: false }
}
resource scmBasicAuth 'Microsoft.Web/sites/basicPublishingCredentialsPolicies@2024-04-01' = {
  parent: app
  name: 'scm'
  properties: { allow: false }
}

// staging スロット: ここへデプロイ → 正常性を確認 → スワップ（ダウンタイムなし・すぐ戻せる）
resource staging 'Microsoft.Web/sites/slots@2024-04-01' = {
  parent: app
  name: 'staging'
  location: location
  kind: 'app,linux'
  identity: {
    type: 'SystemAssigned' // スロットは別の ID になる。Key Vault のロールもスロットごとに付ける
  }
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    clientAffinityEnabled: false
    keyVaultReferenceIdentity: 'SystemAssigned'
    siteConfig: siteConfig // 同じプランで動くので Always On にしても追加料金はない（Always On はスワップされずスロットに残る設定）
  }
  tags: allTags
}

// スワップしてもスロットに残す設定（スロット固有の値）
resource stickySettings 'Microsoft.Web/sites/config@2024-04-01' = {
  parent: app
  name: 'slotConfigNames'
  properties: {
    appSettingNames: stickySettingNames
  }
}

resource keyVault 'Microsoft.KeyVault/vaults@2023-07-01' existing = {
  name: keyVaultName
}

resource kvRoleApp 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(keyVault.id, app.id, keyVaultSecretsUserRoleId)
  scope: keyVault
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', keyVaultSecretsUserRoleId)
    principalId: app.identity.principalId
    principalType: 'ServicePrincipal'
  }
}

resource kvRoleStaging 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(keyVault.id, staging.id, keyVaultSecretsUserRoleId)
  scope: keyVault
  properties: {
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', keyVaultSecretsUserRoleId)
    principalId: staging.identity.principalId
    principalType: 'ServicePrincipal'
  }
}

output appName string = app.name
output defaultHostName string = app.properties.defaultHostName
output stagingHostName string = staging.properties.defaultHostName
output principalId string = app.identity.principalId
output stagingPrincipalId string = staging.identity.principalId
