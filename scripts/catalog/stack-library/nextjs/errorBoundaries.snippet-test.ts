// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ErrorView, LoadingView, NotFoundView, describeError } from './errorBoundaries';

// 設定ファイルの setupFiles に頼らず、テストごとに描画を片付ける
afterEach(() => cleanup());

const withDigest = (message: string, digest: string) => Object.assign(new Error(message), { digest });

describe('describeError', () => {
  it('本番では message を伏せ、digest だけ返す', () => {
    expect(describeError(withDigest('DB 接続文字列…', '12345'), false)).toEqual({ message: expect.stringContaining('問題が発生しました'), digest: '12345' });
  });
  it('開発では Error の message・文字列をそのまま、それ以外は一般的な文言', () => {
    expect(describeError(new Error('boom'), true).message).toBe('boom');
    expect(describeError('文字列を投げた', true).message).toBe('文字列を投げた');
    expect(describeError({ foo: 1 }, true)).toEqual({ message: expect.stringContaining('問題が発生しました'), digest: undefined });
    expect(describeError(null, true).digest).toBeUndefined();
  });
});

describe('ErrorView', () => {
  it('お問い合わせ番号を出し、retry を押すと呼ぶ。onReport は 1 回だけ', () => {
    const retry = vi.fn();
    const onReport = vi.fn();
    const error = withDigest('x', 'abc123');
    const { rerender } = render(createElement(ErrorView, { error, retry, onReport }));
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText('abc123')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'もう一度試す' }));
    expect(retry).toHaveBeenCalledOnce();
    rerender(createElement(ErrorView, { error, retry, onReport }));
    expect(onReport).toHaveBeenCalledTimes(1);
    expect(onReport).toHaveBeenCalledWith(error);
  });

  it('retry がなければ reset を使い、どちらもなければボタンを出さない', () => {
    const reset = vi.fn();
    const { unmount } = render(createElement(ErrorView, { error: new Error('x'), reset, onReport: () => {} }));
    fireEvent.click(screen.getByRole('button', { name: 'もう一度試す' }));
    expect(reset).toHaveBeenCalledOnce();
    unmount();
    render(createElement(ErrorView, { error: 'x', onReport: () => {} }));
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByRole('link', { name: 'トップへ戻る' }).getAttribute('href')).toBe('/');
  });
});

describe('NotFoundView / LoadingView', () => {
  it('戻り先のリンクと読み上げ用の状態を出す', () => {
    render(createElement(NotFoundView, { homeHref: '/items' }));
    expect(screen.getByRole('link').getAttribute('href')).toBe('/items');
    const { container } = render(createElement(LoadingView, { label: '読み込み中です', rows: 100 }));
    expect(screen.getByRole('status').textContent).toContain('読み込み中です');
    expect(container.querySelectorAll('[aria-hidden="true"]')).toHaveLength(20);
  });
});
