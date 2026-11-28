/**
 * MessageScroller — チャットのスクロール領域（質問を上端にそろえる・回答の追従・履歴の読み込み・指定の発言へ移動）
 *
 * 設計参考: shadcn/ui Message Scroller
 * - scrollAnchor を付けた項目（ふつうは自分の質問）が末尾に増えたら、その項目を上端にそろえる（直前の項目を
 *   scrollPreviousItemPeek px だけ見せる）。回答はその下に伸びる。足りない高さは末尾の余白で補う
 * - 末尾を見ているときだけ新着・ストリーミングの追記に追従し、読む人が上へ戻ったら止める
 * - 先頭に古い履歴を足しても、いま見ている項目の位置を変えない（ブラウザ任せにせず自前で補正）
 * - defaultScrollPosition: start / end / last-anchor（保存した会話を開いたときの位置）
 * - useMessageScroller で scrollToMessage / scrollToEnd / scrollToStart、useMessageScrollerVisibility で
 *   画面に見えている項目と現在の質問、useMessageScrollerScrollable で上下にまだ続きがあるかを取れる
 * - 表示領域は名前付きの region（キーボードでスクロール可）、中身は role="log"（追加分を読み上げ）
 */

import {
  createContext,
  HTMLAttributes,
  ReactNode,
  RefObject,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

export type ScrollPosition = "start" | "end" | "last-anchor";

const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

// ---- 計算（DOM に依存しない） ----

/** 末尾（余白を除く）までの距離 */
export const distanceToEnd = (
  m: { scrollTop: number; scrollHeight: number; clientHeight: number },
  spacer = 0,
) => m.scrollHeight - spacer - m.scrollTop - m.clientHeight;

/** 質問を上端（peek ぶん下）にそろえるのに必要な末尾の余白 */
export const anchorSpacer = (
  anchorTop: number,
  peek: number,
  clientHeight: number,
  contentEnd: number,
) => Math.max(0, Math.round(anchorTop - peek + clientHeight - contentEnd));

/** 表示範囲に一部でも入っている項目 */
export const visibleIds = (
  items: { id: string; top: number; bottom: number }[],
  viewTop: number,
  viewBottom: number,
) =>
  items
    .filter((i) => i.bottom > viewTop && i.top < viewBottom)
    .map((i) => i.id);

/** いま読んでいる質問: 上端（peek を含む）より上にある最後の質問。なければ表示範囲の最初の質問 */
export function currentAnchor(
  items: { id: string; top: number; bottom: number; anchor: boolean }[],
  viewTop: number,
  viewBottom: number,
  peek: number,
) {
  const anchors = items.filter((i) => i.anchor);
  const passed = anchors.filter((i) => i.top <= viewTop + peek + 1);
  if (passed.length) return passed[passed.length - 1].id;
  return anchors.find((i) => i.top < viewBottom)?.id ?? null;
}

/** 末尾に新しく増えた質問（既存のどの項目よりも後ろにあるもの）のうち最後の 1 件 */
export function appendedAnchor(
  prevIds: ReadonlySet<string>,
  ids: string[],
  anchorIds: ReadonlySet<string>,
) {
  let lastKnown = -1;
  ids.forEach((id, i) => prevIds.has(id) && (lastKnown = i));
  for (let i = ids.length - 1; i > lastKnown; i--)
    if (anchorIds.has(ids[i])) return ids[i];
  return null;
}

// ---- 状態の共有 ----

type Mode = "follow" | "free" | "anchored";
type Api = {
  viewportRef: RefObject<HTMLDivElement | null>;
  spacerRef: RefObject<HTMLDivElement | null>;
  sync: () => void;
  onScroll: () => void;
  markUserInput: () => void;
  scrollToMessage: (
    id: string,
    opts?: { behavior?: ScrollBehavior; focus?: boolean },
  ) => boolean;
  scrollToEnd: (opts?: { behavior?: ScrollBehavior }) => void;
  scrollToStart: (opts?: { behavior?: ScrollBehavior }) => void;
};
type View = {
  visibleMessageIds: string[];
  currentAnchorId: string | null;
  start: boolean;
  end: boolean;
};

const ApiContext = createContext<Api | null>(null);
const ViewContext = createContext<View>({
  visibleMessageIds: [],
  currentAnchorId: null,
  start: false,
  end: false,
});
const useApi = () => {
  const a = useContext(ApiContext);
  if (!a)
    throw new Error(
      "MessageScroller の部品は MessageScrollerProvider の中に置く",
    );
  return a;
};

const now = () =>
  typeof performance !== "undefined" ? performance.now() : Date.now();
const sameView = (a: View, b: View) =>
  a.start === b.start &&
  a.end === b.end &&
  a.currentAnchorId === b.currentAnchorId &&
  a.visibleMessageIds.join("\u0000") === b.visibleMessageIds.join("\u0000");

export interface MessageScrollerProviderProps {
  /** 末尾への追従と、新しい質問を上端にそろえる動きを有効にする */
  autoScroll?: boolean;
  /** 質問を上端にそろえるとき、直前の項目を見せる高さ（px） */
  scrollPreviousItemPeek?: number;
  defaultScrollPosition?: ScrollPosition;
  /** 末尾とみなす距離（px） */
  threshold?: number;
  children: ReactNode;
}

export function MessageScrollerProvider({
  autoScroll = true,
  scrollPreviousItemPeek = 48,
  defaultScrollPosition = "end",
  threshold = 24,
  children,
}: MessageScrollerProviderProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const spacerRef = useRef<HTMLDivElement | null>(null);
  const opts = useRef({
    autoScroll,
    peek: scrollPreviousItemPeek,
    defaultScrollPosition,
    threshold,
  });
  opts.current = {
    autoScroll,
    peek: scrollPreviousItemPeek,
    defaultScrollPosition,
    threshold,
  };
  const st = useRef({
    initialized: false,
    mode: "follow" as Mode,
    anchorId: null as string | null,
    known: new Set<string>(),
    ref: null as { id: string; top: number } | null,
    expectedTop: -1,
    programmaticUntil: 0,
    userInputUntil: 0,
    spacer: 0,
  });
  const [view, setView] = useState<View>({
    visibleMessageIds: [],
    currentAnchorId: null,
    start: false,
    end: false,
  });

  const measure = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return [];
    const base = vp.getBoundingClientRect().top - vp.scrollTop;
    return Array.from(
      vp.querySelectorAll<HTMLElement>("[data-message-id]"),
    ).map((el) => {
      const r = el.getBoundingClientRect();
      return {
        id: el.dataset.messageId!,
        el,
        top: r.top - base,
        bottom: r.bottom - base,
        anchor: el.dataset.scrollAnchor === "true",
      };
    });
  }, []);

  const setTop = useCallback(
    (top: number, behavior: ScrollBehavior = "auto") => {
      const vp = viewportRef.current;
      if (!vp) return;
      const max = Math.max(0, vp.scrollHeight - vp.clientHeight);
      const t = Math.max(0, Math.min(Math.round(top), max));
      st.current.expectedTop = t;
      if (behavior === "smooth" && typeof vp.scrollTo === "function") {
        st.current.programmaticUntil = now() + 600;
        vp.scrollTo({ top: t, behavior });
      } else vp.scrollTop = t;
    },
    [],
  );

  /** 見えている項目・上下の続き・位置の基準を記録する */
  const record = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const items = measure();
    const top = vp.scrollTop;
    const bottom = top + vp.clientHeight;
    const first = items.find((i) => i.bottom > top);
    st.current.ref = first ? { id: first.id, top: first.top } : null;
    const next: View = {
      visibleMessageIds: visibleIds(items, top, bottom),
      currentAnchorId: currentAnchor(items, top, bottom, opts.current.peek),
      start: top > 1,
      end: distanceToEnd(vp, st.current.spacer) > 1,
    };
    setView((v) => (sameView(v, next) ? v : next));
  }, [measure]);

  const applySpacer = useCallback(() => {
    const vp = viewportRef.current;
    const sp = spacerRef.current;
    if (!vp || !sp) return;
    const s = st.current;
    const items = measure();
    const anchor = s.anchorId
      ? items.find((i) => i.id === s.anchorId)
      : undefined;
    const contentEnd =
      sp.getBoundingClientRect().top -
      (vp.getBoundingClientRect().top - vp.scrollTop);
    const h = anchor
      ? anchorSpacer(anchor.top, opts.current.peek, vp.clientHeight, contentEnd)
      : 0;
    if (h !== s.spacer) {
      s.spacer = h;
      sp.style.height = `${h}px`;
    }
  }, [measure]);

  /** 中身が変わったあと（描画のたび・大きさの変化）に呼ぶ */
  const sync = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const s = st.current;
    const o = opts.current;
    const items = measure();
    const ids = items.map((i) => i.id);
    if (!s.initialized) {
      if (items.length === 0 && vp.scrollHeight <= vp.clientHeight) {
        s.known = new Set(ids);
        record();
        return;
      }
      s.initialized = true;
      const anchors = items.filter((i) => i.anchor);
      if (o.defaultScrollPosition === "start") {
        s.mode = "free";
        setTop(0);
      } else if (o.defaultScrollPosition === "last-anchor" && anchors.length) {
        s.mode = "anchored";
        s.anchorId = anchors[anchors.length - 1].id;
        applySpacer();
        setTop(anchors[anchors.length - 1].top - o.peek);
      } else {
        s.mode = "follow";
        setTop(vp.scrollHeight);
      }
      s.known = new Set(ids);
      record();
      return;
    }
    const newAnchor = o.autoScroll
      ? appendedAnchor(
          s.known,
          ids,
          new Set(items.filter((i) => i.anchor).map((i) => i.id)),
        )
      : null;
    if (newAnchor) {
      s.mode = "anchored";
      s.anchorId = newAnchor;
      applySpacer();
      const a = measure().find((i) => i.id === newAnchor)!;
      setTop(a.top - o.peek);
    } else {
      applySpacer();
      if (s.mode === "follow" && o.autoScroll) setTop(vp.scrollHeight);
      else if (s.ref) {
        // 上に項目が増えた・大きさが変わったぶんだけ戻して、見ている項目を動かさない
        const same = measure().find((i) => i.id === s.ref!.id);
        if (same && Math.abs(same.top - s.ref.top) >= 1)
          setTop(vp.scrollTop + same.top - s.ref.top);
      }
    }
    s.known = new Set(ids);
    record();
  }, [measure, record, setTop, applySpacer]);

  const onScroll = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const s = st.current;
    const t = now();
    const user = t < s.userInputUntil;
    const programmatic =
      Math.abs(vp.scrollTop - s.expectedTop) < 2 || t < s.programmaticUntil;
    if (user || !programmatic) {
      s.expectedTop = -1;
      const atEnd = distanceToEnd(vp, s.spacer) <= opts.current.threshold;
      s.mode = atEnd
        ? "follow"
        : s.mode === "anchored" && !user
          ? "anchored"
          : "free";
    }
    record();
  }, [record]);

  const markUserInput = useCallback(() => {
    st.current.userInputUntil = now() + 1000;
    st.current.programmaticUntil = 0;
  }, []);

  const scrollToMessage = useCallback(
    (id: string, o: { behavior?: ScrollBehavior; focus?: boolean } = {}) => {
      const item = measure().find((i) => i.id === id);
      if (!item) return false;
      st.current.mode = "free";
      setTop(item.top - opts.current.peek, o.behavior);
      if (o.focus) {
        if (!item.el.hasAttribute("tabindex"))
          item.el.setAttribute("tabindex", "-1");
        item.el.focus({ preventScroll: true });
      }
      record();
      return true;
    },
    [measure, setTop, record],
  );
  const scrollToEnd = useCallback(
    (o: { behavior?: ScrollBehavior } = {}) => {
      const vp = viewportRef.current;
      if (!vp) return;
      st.current.mode = "follow";
      setTop(vp.scrollHeight, o.behavior);
      record();
    },
    [setTop, record],
  );
  const scrollToStart = useCallback(
    (o: { behavior?: ScrollBehavior } = {}) => {
      st.current.mode = "free";
      setTop(0, o.behavior);
      record();
    },
    [setTop, record],
  );

  const api = useMemo<Api>(
    () => ({
      viewportRef,
      spacerRef,
      sync,
      onScroll,
      markUserInput,
      scrollToMessage,
      scrollToEnd,
      scrollToStart,
    }),
    [
      sync,
      onScroll,
      markUserInput,
      scrollToMessage,
      scrollToEnd,
      scrollToStart,
    ],
  );
  return (
    <ApiContext.Provider value={api}>
      <ViewContext.Provider value={view}>{children}</ViewContext.Provider>
    </ApiContext.Provider>
  );
}

/** 指定の発言・先頭・末尾へ移動する */
export function useMessageScroller() {
  const { scrollToMessage, scrollToEnd, scrollToStart } = useApi();
  return { scrollToMessage, scrollToEnd, scrollToStart };
}

/** 画面に見えている項目と、いま読んでいる質問 */
export function useMessageScrollerVisibility() {
  const { visibleMessageIds, currentAnchorId } = useContext(ViewContext);
  return { visibleMessageIds, currentAnchorId };
}

/** 上（start）・下（end）にまだ続きがあるか */
export function useMessageScrollerScrollable() {
  const { start, end } = useContext(ViewContext);
  return { start, end };
}

export function MessageScroller({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx("relative flex min-h-0 flex-col", className)} {...rest}>
      {children}
    </div>
  );
}

export function MessageScrollerViewport({
  className,
  children,
  "aria-label": label = "メッセージ",
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  const { viewportRef, onScroll, markUserInput } = useApi();
  return (
    <div
      ref={viewportRef}
      role="region"
      aria-label={label}
      tabIndex={0}
      onScroll={onScroll}
      onWheel={markUserInput}
      onTouchStart={markUserInput}
      onTouchMove={markUserInput}
      onPointerDown={markUserInput}
      onKeyDown={markUserInput}
      className={cx(
        "min-h-0 flex-1 overflow-y-auto overscroll-contain [overflow-anchor:none] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

export function MessageScrollerContent({
  className,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  const { sync, spacerRef, viewportRef } = useApi();
  const contentRef = useRef<HTMLDivElement>(null);
  // 描画のたびに位置を合わせる（追記・先頭への追加・新しい質問）
  useLayoutEffect(() => sync());
  // 画像の読み込みや表示領域の大きさの変化にも合わせる
  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => sync());
    if (contentRef.current) ro.observe(contentRef.current);
    if (viewportRef.current) ro.observe(viewportRef.current);
    return () => ro.disconnect();
  }, [sync, viewportRef]);
  return (
    <div className={cx("flex flex-col", className)} {...rest}>
      <div
        ref={contentRef}
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        className="flex flex-col gap-4"
      >
        {children}
      </div>
      <div ref={spacerRef} aria-hidden="true" className="shrink-0" />
    </div>
  );
}

export interface MessageScrollerItemProps extends HTMLAttributes<HTMLDivElement> {
  messageId: string;
  /** 増えたときに上端へそろえる項目（自分の質問など） */
  scrollAnchor?: boolean;
}

export function MessageScrollerItem({
  messageId,
  scrollAnchor = false,
  className,
  children,
  ...rest
}: MessageScrollerItemProps) {
  return (
    <div
      data-message-id={messageId}
      data-scroll-anchor={scrollAnchor ? "true" : undefined}
      className={cx("scroll-mt-12 outline-none", className)}
      {...rest}
    >
      {children}
    </div>
  );
}

export interface MessageScrollerButtonProps extends Omit<
  HTMLAttributes<HTMLButtonElement>,
  "onClick"
> {
  /** end: 最新へ（既定）/ start: 先頭へ */
  direction?: "start" | "end";
  behavior?: ScrollBehavior;
}

/** 続きがあるときだけ出る「最新へ」ボタン。続きがないときは押せず、読み上げもしない */
export function MessageScrollerButton({
  direction = "end",
  behavior = "smooth",
  className,
  children,
  ...rest
}: MessageScrollerButtonProps) {
  const { scrollToEnd, scrollToStart } = useApi();
  const can = useContext(ViewContext)[direction];
  return (
    <button
      type="button"
      disabled={!can}
      aria-hidden={!can || undefined}
      tabIndex={can ? undefined : -1}
      onClick={() =>
        direction === "end"
          ? scrollToEnd({ behavior })
          : scrollToStart({ behavior })
      }
      className={cx(
        "absolute left-1/2 z-10 -translate-x-1/2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-md transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500",
        direction === "end" ? "bottom-3" : "top-3",
        can ? "opacity-100" : "pointer-events-none opacity-0",
        className,
      )}
      {...rest}
    >
      {children ?? (direction === "end" ? "↓ 最新へ" : "↑ 先頭へ")}
    </button>
  );
}
