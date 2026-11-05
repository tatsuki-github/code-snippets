# aiplatformから抽出した共通パーツ

元実装を用途別に登録しています。依存条件・利用上の制約は各スニペットの説明を確認してください。型チェックは全件、振る舞いテストは代表的な処理とUIが対象です。

`Documents/t-tsuchiyama` 全体スキャンで追加した自己完結ユーティリティは [スキャン抽出パーツ](scanned-snippets.md) を参照してください。

| パーツ | 元ファイル |
| --- | --- |
| [BOM付きCSVバッファ](../data/snippets/e630ed61-b461-549b-9678-8dcdd7804627.json) | narekomu-ai-admin/backend/src/utils/bomBuffer.ts |
| [CSVセルのエスケープ](../data/snippets/78105ed6-eece-49fc-903f-64038d31ed45.json) | narekomu-ai-admin/frontend/src/utils/invoiceCsv.ts |
| [CSVの数値セル解析](../data/snippets/0581d940-0523-5bc3-84a4-0f46728b40d6.json) | narekomu-ai-admin/backend/src/utils/csvNumeric.ts |
| [ExpressのSSEキープアライブ](../data/snippets/f361eabc-5019-5909-8ea9-201b6891d157.json) | narekomu-ai-chatbot/backend/src/utils/sseKeepAlive.ts |
| [Markdownコードブロックの判定](../data/snippets/d6d7c0c5-c333-5b44-bef2-69bc3ec24dd0.json) | narekomu-ai-chatbot/frontend/src/utils/markdownCodeFence.ts |
| [Markdownフェンスの補完と正規化](../data/snippets/d22e545e-9231-5d6c-b198-bfdeb4a9b753.json) | narekomu-ai-chatbot/frontend/src/utils/markdownFenceSafety.ts |
| [multipart日本語ファイル名の復元](../data/snippets/09d904e2-af1a-57f1-bb16-2362a652d561.json) | narekomu-ai-admin/backend/src/utils/decodeMultipartFilename.ts |
| [Origin許可リストの照合](../data/snippets/e187ee23-1cfc-5e91-bf6b-11768bf8c1d8.json) | narekomu-ai-chatbot/backend/src/utils/allowedOriginMatch.ts |
| [UTF-8 BOM付きCSVの作成](../data/snippets/0a8d5b45-6400-5930-b11b-cc6b45ec9b0f.json) | narekomu-ai-admin/frontend/src/utils/bomUtils.ts |
| [UUID v1〜v5判定](../data/snippets/a6c08443-f70b-5d27-8eac-da69c9fca76d.json) | narekomu-ai-chatbot/backend/src/utils/isUuid.ts |
| [インデックスからチャート色を生成](../data/snippets/94aab562-3feb-4a34-a304-7ff7c7da501c.json) | narekomu-ai-chatbot/frontend/src/utils/chart-utils.ts |
| [キーボード操作対応タブ](../data/snippets/53183e76-f42a-5210-a8a4-637cb558b173.json) | narekomu-ai-admin/frontend/src/components/ui/Tabs.tsx |
| [クライアントIPの正規化](../data/snippets/80fc352a-f720-567f-8256-5584451f0dfb.json) | narekomu-ai-chatbot/backend/src/utils/normalizeClientIp.ts |
| [クライアント切断時のストリーム中断](../data/snippets/2317c3c4-40f7-5499-8429-ee23068eb030.json) | narekomu-ai-chatbot/backend/src/utils/upstreamStreamAbort.ts |
| [クリア付き検索入力](../data/snippets/7745345d-047b-5ae9-bbe1-d343d5a3ba9c.json) | narekomu-ai-admin/frontend/src/components/ui/SearchInput.tsx |
| [グループ対応セレクト](../data/snippets/04d74ba6-7ea4-58ea-ba53-b1ed10ad29b0.json) | narekomu-ai-admin/frontend/src/components/ui/Select.tsx |
| [コードブロックのコピー委譲](../data/snippets/8caac5be-2312-51ca-a449-4653a7e9ce03.json) | narekomu-ai-agent-studio/frontend/src/utils/codeBlockCopy.ts |
| [スケルトン表示](../data/snippets/d1b83d4f-6302-54b2-9b12-cf6dd34e14f5.json) | narekomu-ai-admin/frontend/src/components/ui/Skeleton.tsx |
| [ステータスバッジ](../data/snippets/2d236c8d-c07a-51d5-b914-5bff2df56f45.json) | narekomu-ai-admin/frontend/src/components/ui/Badge.tsx |
| [テキスト・Markdown・HTMLの分類](../data/snippets/62b07893-addc-54c0-b41a-0675e2048751.json) | narekomu-ai-agent-studio/frontend/src/utils/detectDisplayMode.ts |
| [テキストのHTMLエスケープ](../data/snippets/a920c8ac-b224-473d-85cc-0a574b26619f.json) | narekomu-ai-agent-studio/frontend/src/utils/htmlTemplateProcessor.ts |
| [ネスト対応スクロールロック](../data/snippets/9a413373-51ba-5869-8239-d9d077b5e41a.json) | narekomu-ai-chatbot/frontend/src/utils/dialogBodyScrollLock.ts |
| [バリアント付きボタン](../data/snippets/d703ae0c-8ebd-5253-8691-fdb6158d4f95.json) | narekomu-ai-admin/frontend/src/components/ui/Button.tsx |
| [ファイルサイズ表示とテキスト結合](../data/snippets/727b2720-2d28-5df8-9d99-aab8ddb79b39.json) | narekomu-ai-chatbot/frontend/src/utils/file-utils.ts |
| [ファイルとメディアのBase64変換](../data/snippets/89331c6f-73b4-5b4c-85ce-d1c79077b4aa.json) | narekomu-ai-agent-studio/frontend/src/utils/fileUtils.ts |
| [ブラウザCookieの読み書き](../data/snippets/2bfef8b6-2bb8-47d6-806a-22783939b41e.json) | narekomu-ai-chatbot/frontend/src/utils/cookieUtils.ts |
| [ページネーション](../data/snippets/2b71a67a-8f54-5830-a585-1e000edb6be5.json) | narekomu-ai-admin/frontend/src/components/ui/Pagination.tsx |
| [ポータルモーダル](../data/snippets/8ba42c01-6231-5c35-8040-f5d8cc414ff0.json) | narekomu-ai-admin/frontend/src/components/ui/Modal.tsx |
| [ポータル型フローティングメニュー](../data/snippets/96ea639a-8638-5728-a010-6f1c614fcc4d.json) | narekomu-ai-agent-studio/frontend/src/components/common/FloatingSelectMenu.tsx |
| [メールアドレスの簡易形式チェック](../data/snippets/5c989160-0ea8-4af3-befa-7ccef6c44457.json) | narekomu-ai-console/frontend/src/utils/member-filters.ts |
| [モーダルのEscapeスタック](../data/snippets/e6bae444-4972-5a4e-b30d-ac3550fd0c59.json) | narekomu-ai-chatbot/frontend/src/utils/dialogEscapeStack.ts |
| [ラベル・エラー付き入力](../data/snippets/497b90a0-d395-5a43-b128-8ba4e2238ce5.json) | narekomu-ai-admin/frontend/src/components/ui/Input.tsx |
| [ローカル日時のパースと整形](../data/snippets/4121f96a-982e-4c9d-89b8-f70950fa9fea.json) | narekomu-ai-console/frontend/src/utils/logTimeRange.ts |
| [ログ用の機密値マスキング](../data/snippets/fee43cae-2776-5e19-be7c-73b65716b54e.json) | narekomu-ai-chatbot/backend/src/utils/maskSensitiveData.ts |
| [音声プレビューとBlob URL管理](../data/snippets/ac701135-ba5b-5887-947b-37f3c91af143.json) | narekomu-ai-chatbot/frontend/src/utils/audioAttachmentPlaybackRegistry.ts |
| [音声認識テキストの追記](../data/snippets/bbf6465e-21ba-5b37-9388-21353ccf3f7c.json) | narekomu-ai-chatbot/frontend/src/utils/appendSpeechTranscript.ts |
| [拡張子とMIMEからファイル表示情報](../data/snippets/4555a455-2451-50f8-a021-5ff01180bdd5.json) | narekomu-ai-agent-studio/frontend/src/utils/documentFileTypeInfo.ts |
| [空状態の表示](../data/snippets/cf84a016-b5e4-5256-a379-93a1e6c150b9.json) | narekomu-ai-admin/frontend/src/components/ui/EmptyState.tsx |
| [型付きデータテーブル](../data/snippets/c849c123-70d1-5cba-8d0e-d0c867a4d147.json) | narekomu-ai-admin/frontend/src/components/ui/Table.tsx |
| [購読解除できるイベントバス](../data/snippets/b64b5ae9-46ae-5f5d-bcd8-6f15b6cb3b6c.json) | narekomu-ai-agent-studio/frontend/src/utils/eventBus.ts |
| [状態別アラート](../data/snippets/55d72fb7-d85f-5c1f-afb4-4c987255a424.json) | narekomu-ai-admin/frontend/src/components/ui/Alert.tsx |
| [税率と税込金額の計算](../data/snippets/2eaf16c5-a02c-56ba-9f32-06733789f5da.json) | narekomu-ai-admin/frontend/src/utils/taxUtils.ts |
| [折りたたみJSONビューア](../data/snippets/6d69c9b8-c872-5d52-926b-44cdc32b3db9.json) | narekomu-ai-agent-studio/frontend/src/components/common/JSONViewer.tsx |
| [折りたたみパネル](../data/snippets/84f47ce2-f27d-5222-9448-aa668a8fafb2.json) | narekomu-ai-admin/frontend/src/components/ui/Collapsible.tsx |
| [線と矩形の交差・距離判定](../data/snippets/ca6f9663-01b8-4ed7-9361-7237d17a9aca.json) | narekomu-ai-agent-studio/frontend/src/utils/eraserUtils.ts |
| [属性ベースのツールチップ](../data/snippets/306b791e-1284-482e-bff3-05c69a8aaa78.json) | narekomu-ai-agent-studio/frontend/src/components/common/AppTooltipProvider.tsx |
| [遅延ロード失敗時の再読み込み](../data/snippets/46bc1114-4ad7-5611-a0d0-d5ea21a73e5c.json) | narekomu-ai-chatbot/frontend/src/utils/lazyWithRetry.ts |
| [同時実行数を制限したmap](../data/snippets/6d43a80e-edf1-5e29-a543-f2cf1e5eb83b.json) | narekomu-ai-chatbot/backend/src/utils/concurrency.ts |
| [日本語文字コードのデコード](../data/snippets/aab8b4b4-9c6d-5331-abf8-b4f7ef40b0de.json) | narekomu-ai-chatbot/frontend/src/utils/decodeTextBytes.ts |
| [配列並び替えと選択位置の追従](../data/snippets/61042b38-1951-579e-b612-b208a9fb2aad.json) | narekomu-ai-chatbot/frontend/src/utils/mergeFileReorder.ts |
| [非同期処理の重複実行防止](../data/snippets/e2ce64b7-742e-5d5d-97fe-ff5c9a58363a.json) | narekomu-ai-chatbot/frontend/src/utils/dedupeInFlightAsync.ts |
| [表示名とユーザーイニシャル](../data/snippets/126ba84e-4dde-5d6b-95f6-4b16a7ca8b8d.json) | narekomu-ai-agent-studio/frontend/src/utils/userDisplayUtils.ts |
| [複合カード](../data/snippets/d26ddc0d-bb58-57d4-8bb1-22070860174f.json) | narekomu-ai-admin/frontend/src/components/ui/Card.tsx |
| [未保存変更の離脱ロック管理](../data/snippets/24087442-81e3-59cd-b716-2b9f3fce550d.json) | narekomu-ai-chatbot/frontend/src/utils/pendingNavigationRegistry.ts |
| [OData文字列のエスケープ](../data/snippets/6be74854-c9cd-4d32-8d77-5459582bf338.json) | narekomu-ai-chatbot/backend/src/utils/odataEscape.ts |
| [外部URLのSSRF検査](../data/snippets/08f1d095-60ec-4d49-b165-4698305c2bd4.json) | narekomu-ai-chatbot/backend/src/utils/outboundUrlSafety.ts |
| [HTTPヘッダーのログマスキング](../data/snippets/8c8e679d-7b82-46b1-95e6-137883c0f91e.json) | narekomu-ai-chatbot/backend/src/utils/httpLogRedaction.ts |
| [Cosmosシステムプロパティ除去](../data/snippets/852c79b9-ac7b-4711-9eda-06f12755decf.json) | narekomu-ai-chatbot/backend/src/utils/cosmosSystemProperties.ts |
| [JSON内の巨大Base64除去](../data/snippets/28fb08e0-c387-4742-83b8-b99cddd341a0.json) | narekomu-ai-agent-studio/backend/src/utils/jsonTextCleanse.ts |
| [Azure OpenAI URLの安全な組み立て](../data/snippets/99c45333-387f-457d-93c2-33658b2e2b93.json) | narekomu-ai-chatbot/backend/src/utils/azureOpenAiUrl.ts |
| [SAML returnToの安全な解決](../data/snippets/4f05dfdb-a760-4fb2-b19f-96eb139f748b.json) | narekomu-ai-chatbot/backend/src/utils/samlReturnToValidation.ts |
| [メッセージタイムスタンプの正規化](../data/snippets/24ace4f3-a944-4b37-b651-336598f89657.json) | narekomu-ai-chatbot/backend/src/utils/messageTimestamp.ts |
| [Entraパスワードポリシー判定](../data/snippets/66b213b8-7d5d-438d-af1e-e00d0e9bd44a.json) | narekomu-ai-auth/backend/src/utils/passwordPolicy.ts |
| [ログ表示用の値リダクション](../data/snippets/e56d7270-c446-41ed-b866-8ed87982957f.json) | narekomu-ai-agent-studio/frontend/src/utils/redactForLogDisplay.ts |
| [プロンプトテンプレート変数の抽出と置換](../data/snippets/3335f32a-1698-4ae2-8663-7bffd382adae.json) | narekomu-ai-chatbot/frontend/src/utils/promptTemplateRender.ts |
| [multipart合計サイズの早期拒否](../data/snippets/66e0bd84-1d89-41ee-a741-e80dc23c2986.json) | narekomu-ai-chatbot/backend/src/utils/multipartContentLengthGuard.ts |
| [粗利率の正規化と販売価格計算](../data/snippets/f85746e9-1199-4a6e-bd6b-4e9142f23b1c.json) | narekomu-ai-chatbot/backend/src/utils/grossProfitMargin.ts |
| [Claude sampling温度の非推奨判定](../data/snippets/61f18371-cf9a-431f-99ea-6f1d65391d0b.json) | narekomu-ai-chatbot/backend/src/utils/menuTemperatureSupport.ts |
| [同一オリジンreturnToのサニタイズ](../data/snippets/6fb813b6-edc7-4ce6-985d-ffbf5793ab94.json) | narekomu-ai-chatbot/frontend/src/utils/authReturnTo.ts |
