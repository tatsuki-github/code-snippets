/**
 * navigation-tagged-union — タグ付きユニオンによるナビゲーション型定義パターン
 *
 * Effective TypeScript 項目 29, 34:
 * - タグ付きユニオン（discriminated union）で "無効な状態"を型レベルで排除
 * - `kind` フィールドで型を絞り込み、ランタイムチェックを型安全に行う
 *
 * このパターンのメリット:
 * - children があるかどうかを boolean フラグでなく型で表現
 * - isNavParent() 型ガードで switch/if 分岐時に完全な型推論が得られる
 * - 新しい kind を追加すると、網羅性チェック（exhaustive check）で漏れを検出できる
 *
 * 使用例:
 *   HEADER_NAV.map((item) => {
 *     if (isNavParent(item)) {
 *       // item は NavParentItem として推論される
 *       return <Dropdown label={item.label} children={item.children} />;
 *     }
 *     return <Link href={item.href}>{item.label}</Link>;
 *   });
 */

// ─── 型定義 ─────────────────────────────────────────────────────

/** 子要素のない単純リンク */
export interface NavLeafItem {
  readonly kind: 'leaf';
  readonly href: string;
  readonly label: string;
}

/** ドロップダウン付きリンク */
export interface NavParentItem {
  readonly kind: 'parent';
  readonly href: string;
  readonly label: string;
  readonly children: readonly NavLeafItem[];
}

/** タグ付きユニオン */
export type NavItem = NavLeafItem | NavParentItem;

// ─── 型ガード ────────────────────────────────────────────────────

/** item が NavParentItem かどうかを判定する型ガード */
export function isNavParent(item: NavItem): item is NavParentItem {
  return item.kind === 'parent';
}

// ─── 使用例 ─────────────────────────────────────────────────────

/*
const NAV_ITEMS: readonly NavItem[] = [
  {
    kind: 'parent',
    href: '/products',
    label: '製品',
    children: [
      { kind: 'leaf', href: '/products/a', label: '製品 A' },
      { kind: 'leaf', href: '/products/b', label: '製品 B' },
    ],
  },
  { kind: 'leaf', href: '/about', label: '会社概要' },
  { kind: 'leaf', href: '/contact', label: 'お問い合わせ' },
];

// レンダリング例
NAV_ITEMS.map((item) => {
  if (isNavParent(item)) {
    return (
      <li key={item.href}>
        <button>{item.label}</button>
        <ul>
          {item.children.map((child) => (
            <li key={child.href}>
              <a href={child.href}>{child.label}</a>
            </li>
          ))}
        </ul>
      </li>
    );
  }
  return (
    <li key={item.href}>
      <a href={item.href}>{item.label}</a>
    </li>
  );
});
*/
