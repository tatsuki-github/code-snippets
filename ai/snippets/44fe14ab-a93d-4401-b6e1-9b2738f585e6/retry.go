package main

import (
	"context"
	"math/rand"
	"time"
)

// RetryOptions は Retry の動作を指定する。ゼロ値のフィールドには既定値が入る。
type RetryOptions struct {
	Attempts  int           // 最大試行回数（既定 3）
	BaseDelay time.Duration // 初回の待ち時間（既定 200ms）
	MaxDelay  time.Duration // 待ち時間の上限（既定 10s）
	Jitter    float64       // ±の揺らぎ割合 0〜1（既定 0.1）
}

// Retry は fn が nil を返すまで指数バックオフで再試行する。
// ctx がキャンセルされた場合は ctx.Err() を返す。最後の失敗時は fn のエラーを返す。
func Retry(ctx context.Context, opts RetryOptions, fn func(attempt int) error) error {
	if opts.Attempts <= 0 {
		opts.Attempts = 3
	}
	if opts.BaseDelay <= 0 {
		opts.BaseDelay = 200 * time.Millisecond
	}
	if opts.MaxDelay <= 0 {
		opts.MaxDelay = 10 * time.Second
	}
	if opts.Jitter == 0 {
		opts.Jitter = 0.1
	}

	var err error
	for attempt := 0; attempt < opts.Attempts; attempt++ {
		if err = fn(attempt); err == nil {
			return nil
		}
		if attempt == opts.Attempts-1 {
			break
		}
		delay := opts.BaseDelay << uint(attempt)
		if delay > opts.MaxDelay || delay <= 0 {
			delay = opts.MaxDelay
		}
		delay = time.Duration(float64(delay) * (1 + (rand.Float64()*2-1)*opts.Jitter))
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(delay):
		}
	}
	return err
}
