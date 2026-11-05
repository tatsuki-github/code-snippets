package main

import (
	"sync"
	"time"
)

// TokenBucket はトークンバケット方式のレートリミッター（goroutine セーフ）。
type TokenBucket struct {
	mu       sync.Mutex
	rate     float64 // 1 秒あたりの補充トークン数
	capacity float64
	tokens   float64
	updated  time.Time
	now      func() time.Time
}

// NewTokenBucket は rate トークン/秒、最大 capacity の TokenBucket を返す。
func NewTokenBucket(rate, capacity float64) *TokenBucket {
	return &TokenBucket{rate: rate, capacity: capacity, tokens: capacity, updated: time.Now(), now: time.Now}
}

func (b *TokenBucket) refill() {
	n := b.now()
	b.tokens += n.Sub(b.updated).Seconds() * b.rate
	if b.tokens > b.capacity {
		b.tokens = b.capacity
	}
	b.updated = n
}

// Allow はトークンを 1 つ消費できれば true を返す。
func (b *TokenBucket) Allow() bool { return b.AllowN(1) }

// AllowN は n 個のトークンを消費できれば true を返す（足りなければ消費しない）。
func (b *TokenBucket) AllowN(n float64) bool {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.refill()
	if b.tokens >= n {
		b.tokens -= n
		return true
	}
	return false
}
