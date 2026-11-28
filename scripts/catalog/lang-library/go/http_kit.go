package main

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"runtime/debug"
	"strings"
	"time"
)

// ---- ミドルウェアの型と合成 ----

// Middleware は http.Handler を包んで共通処理を足す。
type Middleware func(http.Handler) http.Handler

// Chain は左から順に外側になるよう合成する: Chain(h, A, B) は A(B(h))。
func Chain(h http.Handler, ms ...Middleware) http.Handler {
	for i := len(ms) - 1; i >= 0; i-- {
		h = ms[i](h)
	}
	return h
}

type ctxKey string

const requestIDKey ctxKey = "request-id"

// RequestID は X-Request-Id を引き継ぐ（無ければ作る）。ログと応答ヘッダーに出す。
// 外部から来た値は英数字・ハイフン・下線の 64 文字以内だけ採用する（ログの汚染対策）。
func RequestID() Middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			id := r.Header.Get("X-Request-Id")
			if !validRequestID(id) {
				b := make([]byte, 8)
				_, _ = rand.Read(b)
				id = hex.EncodeToString(b)
			}
			w.Header().Set("X-Request-Id", id)
			next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), requestIDKey, id)))
		})
	}
}

func validRequestID(id string) bool {
	if id == "" || len(id) > 64 {
		return false
	}
	for _, c := range id {
		if !(c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z' || c >= '0' && c <= '9' || c == '-' || c == '_') {
			return false
		}
	}
	return true
}

// RequestIDFrom はコンテキストからリクエスト ID を取り出す。
func RequestIDFrom(ctx context.Context) string {
	id, _ := ctx.Value(requestIDKey).(string)
	return id
}

type statusWriter struct {
	http.ResponseWriter
	status int
	wrote  bool
}

func (w *statusWriter) WriteHeader(code int) {
	if !w.wrote {
		w.status, w.wrote = code, true
	}
	w.ResponseWriter.WriteHeader(code)
}

func (w *statusWriter) Write(b []byte) (int, error) {
	if !w.wrote {
		w.status, w.wrote = http.StatusOK, true
	}
	return w.ResponseWriter.Write(b)
}

// AccessLog は 1 リクエスト 1 行の構造化ログ（メソッド・パス・状態・所要時間・リクエスト ID）を出す。
// クエリ文字列は個人情報やトークンを含みうるので記録しない。
func AccessLog(log *slog.Logger) Middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			start := time.Now()
			sw := &statusWriter{ResponseWriter: w, status: http.StatusOK}
			next.ServeHTTP(sw, r)
			log.Info("request", "method", r.Method, "path", r.URL.Path, "status", sw.status,
				"ms", time.Since(start).Milliseconds(), "request_id", RequestIDFrom(r.Context()))
		})
	}
}

// Recover はパニックを 500 に変え、スタックをログへ残す（利用者には内部情報を返さない）。
func Recover(log *slog.Logger) Middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			defer func() {
				if v := recover(); v != nil {
					if v == http.ErrAbortHandler {
						panic(v) // net/http の中断の合図はそのまま通す
					}
					log.Error("panic", "value", v, "stack", string(debug.Stack()), "request_id", RequestIDFrom(r.Context()))
					WriteProblem(w, http.StatusInternalServerError, "internal", "サーバーでエラーが発生しました")
				}
			}()
			next.ServeHTTP(w, r)
		})
	}
}

// CORS は許可したオリジンだけに Access-Control-* を返す（"*" は使わない）。プリフライトは 204 で終える。
func CORS(allowed ...string) Middleware {
	set := map[string]bool{}
	for _, o := range allowed {
		set[o] = true
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if o := r.Header.Get("Origin"); o != "" && set[o] {
				h := w.Header()
				h.Set("Access-Control-Allow-Origin", o)
				h.Add("Vary", "Origin")
				if r.Method == http.MethodOptions && r.Header.Get("Access-Control-Request-Method") != "" {
					h.Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
					h.Set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Request-Id")
					h.Set("Access-Control-Max-Age", "600")
					w.WriteHeader(http.StatusNoContent)
					return
				}
			}
			next.ServeHTTP(w, r)
		})
	}
}

// BodyLimit はリクエスト本文の上限を決める（超えると読み取りがエラーになる）。
func BodyLimit(n int64) Middleware {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			r.Body = http.MaxBytesReader(w, r.Body, n)
			next.ServeHTTP(w, r)
		})
	}
}

// ---- JSON の入出力 ----

// WriteJSON は JSON を返す。
func WriteJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

// WriteProblem は RFC 9457 の problem+json でエラーを返す。
func WriteProblem(w http.ResponseWriter, status int, code, detail string) {
	w.Header().Set("Content-Type", "application/problem+json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]any{
		"type": "about:blank#" + code, "title": http.StatusText(status), "status": status, "detail": detail,
	})
}

// DecodeJSON は本文を v へ読む。未知のフィールド・複数の JSON・巨大な本文を拒否し、
// 利用者へ返してよい形のエラーメッセージを返す。
func DecodeJSON(r *http.Request, v any) error {
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(v); err != nil {
		var tooBig *http.MaxBytesError
		switch {
		case errors.As(err, &tooBig):
			return errors.New("リクエストが大きすぎます")
		case strings.HasPrefix(err.Error(), "json: unknown field"):
			return errors.New("不明な項目が含まれています")
		default:
			return errors.New("JSON の形式が正しくありません")
		}
	}
	if dec.More() {
		return errors.New("JSON は 1 つだけ送ってください")
	}
	return nil
}
