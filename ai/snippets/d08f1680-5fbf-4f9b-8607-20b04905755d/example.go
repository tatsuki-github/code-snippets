package main

import "fmt"

func main() {
	squares := ParallelMap([]int{1, 2, 3, 4, 5}, 3, func(n int) int { return n * n })
	fmt.Println(squares) // [1 4 9 16 25]
}
