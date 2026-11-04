import { useRef, useEffect, useState, useCallback } from 'react';

/**
 * チャットメッセージの自動スクロール機能を提供するカスタムフック
 * 
 * 機能：
 * - メッセージ送信直後は自動スクロール
 * - ユーザーがスクロールすると自動スクロールを解除
 * - 下までスクロールしていない時はスクロールボタンを表示
 * - ボタンクリックで自動スクロールを再開
 * 
 * @param dependencies - メッセージの配列など、変更を検知したい依存配列
 * @returns containerRef, scrollToBottom, isAutoScrollEnabled, showScrollButton
 */
export function useAutoScroll<T>(dependencies: T[]) {
  const internalContainerRef = useRef<HTMLDivElement | null>(null);
  const committedContainerRef = useRef<HTMLDivElement | null>(null);
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [isAutoScrollEnabled, setIsAutoScrollEnabled] = useState(true);
  const [showScrollButton, setShowScrollButton] = useState(false);
  
  // ref callback to track when the container is set
  const refCallback = useCallback((node: HTMLDivElement | null) => {
    internalContainerRef.current = node;
    if (committedContainerRef.current === node) return;
    committedContainerRef.current = node;
    setContainer(node);
  }, []);
  
  // スクロール位置が一番下かどうかをチェック
  const isAtBottom = useCallback((element: HTMLElement) => {
    const threshold = 50; // 50px以内なら「下にいる」と判定
    return element.scrollHeight - element.scrollTop - element.clientHeight <= threshold;
  }, []);

  // 一番下までスクロールする関数
  const scrollToBottom = useCallback(() => {
    const el = internalContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight - el.clientHeight;
      setIsAutoScrollEnabled(true);
      setShowScrollButton(false);
    }
  }, []);

  // スクロールイベントのハンドラー
  useEffect(() => {
    if (!container) return;

    const handleScroll = () => {
      const atBottom = isAtBottom(container);
      
      // 一番下にいるかどうかで状態を更新
      if (atBottom) {
        setIsAutoScrollEnabled(true);
        setShowScrollButton(false);
      } else {
        setIsAutoScrollEnabled(false);
        setShowScrollButton(true);
      }
    };

    container.addEventListener('scroll', handleScroll);
    
    return () => {
      container.removeEventListener('scroll', handleScroll);
    };
  }, [container, isAtBottom]);

  // メッセージが変更されたときの自動スクロール
  useEffect(() => {
    if (isAutoScrollEnabled && internalContainerRef.current) {
      // 少し遅延させてDOMの更新を待つ
      const timeoutId = setTimeout(() => {
        scrollToBottom();
      }, 100);
      
      return () => clearTimeout(timeoutId);
    }
  }, [dependencies, isAutoScrollEnabled, scrollToBottom]);

  return {
    containerRef: refCallback,
    scrollToBottom,
    isAutoScrollEnabled,
    showScrollButton,
  };
}

