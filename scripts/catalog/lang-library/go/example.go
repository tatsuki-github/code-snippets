package main

import (
	"context"
	"errors"
	"fmt"
	"time"
)

func main() {
	calls := 0
	err := Retry(context.Background(), RetryOptions{Attempts: 4, BaseDelay: time.Millisecond}, func(attempt int) error {
		calls++
		if calls < 3 {
			return errors.New("temporary failure")
		}
		return nil
	})
	fmt.Println("err:", err, "calls:", calls)
}
