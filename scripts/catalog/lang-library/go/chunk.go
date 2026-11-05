package main

// Chunk はスライスを最大 size 個ずつのスライスに分割する（元のスライスを共有する）。
func Chunk[T any](items []T, size int) [][]T {
	if size <= 0 {
		panic("chunk: size must be positive")
	}
	var out [][]T
	for len(items) > size {
		out = append(out, items[:size:size])
		items = items[size:]
	}
	if len(items) > 0 {
		out = append(out, items)
	}
	return out
}
