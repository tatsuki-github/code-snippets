package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"
)

type createUser struct {
	Name string `json:"name"`
}

func main() {
	log := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) { WriteJSON(w, 200, map[string]string{"status": "ok"}) })
	mux.HandleFunc("POST /users", func(w http.ResponseWriter, r *http.Request) {
		var in createUser
		if err := DecodeJSON(r, &in); err != nil {
			WriteProblem(w, http.StatusBadRequest, "bad_request", err.Error())
			return
		}
		WriteJSON(w, http.StatusCreated, map[string]string{"name": in.Name})
	})

	srv := &http.Server{
		Addr:              ":8080",
		Handler:           Chain(mux, RequestID(), AccessLog(log), Recover(log), CORS("https://app.example.com"), BodyLimit(1<<20)),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	go func() {
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Error("listen", "err", err)
			os.Exit(1)
		}
	}()
	// SIGTERM（コンテナの停止）で、処理中のリクエストを待ってから終了する
	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)
	<-stop
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	_ = srv.Shutdown(ctx)
}
