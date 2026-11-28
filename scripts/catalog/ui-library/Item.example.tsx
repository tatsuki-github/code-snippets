import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from "./Item";

export default function Demo() {
  return (
    <div className="max-w-md space-y-4">
      <Item variant="outline">
        <ItemMedia variant="icon">🔐</ItemMedia>
        <ItemContent>
          <ItemTitle>2 段階認証</ItemTitle>
          <ItemDescription>
            ログインのたびに確認コードを入力します。
          </ItemDescription>
        </ItemContent>
        <ItemActions>
          <button
            type="button"
            className="rounded-md border border-slate-300 px-3 py-1.5 text-sm"
          >
            設定する
          </button>
        </ItemActions>
      </Item>
      <ItemGroup
        aria-label="メンバー"
        className="rounded-lg border border-slate-200"
      >
        <Item size="sm">
          <ItemMedia variant="avatar">佐</ItemMedia>
          <ItemContent>
            <ItemTitle>佐藤 美咲</ItemTitle>
            <ItemDescription>管理者</ItemDescription>
          </ItemContent>
        </Item>
        <ItemSeparator />
        <Item size="sm" href="#member-tanaka">
          <ItemMedia variant="avatar">田</ItemMedia>
          <ItemContent>
            <ItemTitle>田中 一郎</ItemTitle>
            <ItemDescription>編集者・プロフィールを開く</ItemDescription>
          </ItemContent>
        </Item>
      </ItemGroup>
      <Item variant="muted" size="xs">
        <ItemContent>
          <ItemTitle>月次レポート.xlsx</ItemTitle>
        </ItemContent>
        <ItemFooter>
          <span>1.2 MB</span>
          <span>11月28日 更新</span>
        </ItemFooter>
      </Item>
    </div>
  );
}
