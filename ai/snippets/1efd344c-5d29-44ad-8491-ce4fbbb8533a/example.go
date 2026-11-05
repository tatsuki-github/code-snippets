package main

import "fmt"

func main() {
	bucket := NewTokenBucket(5, 2)
	fmt.Println(bucket.Allow(), bucket.Allow(), bucket.Allow()) // true true false
}
