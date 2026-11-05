package main

import "sync"

// ParallelMap は items の各要素に fn を適用し、結果を入力と同じ順序で返す。
// 同時実行数は workers に制限される（0 以下なら 1）。
func ParallelMap[T, R any](items []T, workers int, fn func(T) R) []R {
	if workers <= 0 {
		workers = 1
	}
	out := make([]R, len(items))
	jobs := make(chan int)
	var wg sync.WaitGroup
	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for i := range jobs {
				out[i] = fn(items[i])
			}
		}()
	}
	for i := range items {
		jobs <- i
	}
	close(jobs)
	wg.Wait()
	return out
}
