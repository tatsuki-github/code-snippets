import { Blockquote, Heading, InlineCode, Mark, Text, TextLink } from "./Typography";

export default function Demo() {
  return (
    <article className="max-w-xl space-y-4">
      <Heading level={1}>ご利用ガイド</Heading>
      <Text tone="muted" size="sm">
        最終更新: 2026年11月25日
      </Text>
      <Heading level={2} size="lg">
        初期設定
      </Heading>
      <Text>
        管理画面の <InlineCode>設定 &gt; 組織</InlineCode> から会社情報を登録します。<Mark>登録した会社名は請求書に印字されます。</Mark>
      </Text>
      <Text lineClamp={2} tone="muted" size="sm">
        長い説明文は 2 行で省略できます。長い説明文は 2 行で省略できます。長い説明文は 2 行で省略できます。長い説明文は 2 行で省略できます。長い説明文は 2 行で省略できます。
      </Text>
      <Blockquote cite="導入企業のご担当者">請求業務にかかる時間が月 20 時間減りました。</Blockquote>
      <Text>
        詳しくは <TextLink href="/docs/setup">設定手順</TextLink> または <TextLink href="https://example.com/help">ヘルプセンター</TextLink> をご覧ください。
      </Text>
    </article>
  );
}
