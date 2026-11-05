package main

import "fmt"

func main() {
	fmt.Println(Slugify("Hello, World!")) // hello-world
	fmt.Println(Slugify("Go 言語 入門"))      // go-言語-入門
}
