import Foundation

/// 指数バックオフ + ジッターで非同期処理を再試行する。
/// キャンセルされた場合は CancellationError を投げる。最後の失敗時は最後のエラーを投げる。
func retry<T>(
    attempts: Int = 3,
    baseDelay: Duration = .milliseconds(200),
    maxDelay: Duration = .seconds(10),
    shouldRetry: (Error) -> Bool = { _ in true },
    operation: (_ attempt: Int) async throws -> T
) async throws -> T {
    precondition(attempts >= 1, "attempts must be >= 1")
    var lastError: Error?
    for attempt in 0..<attempts {
        do {
            return try await operation(attempt)
        } catch {
            if error is CancellationError || !shouldRetry(error) { throw error }
            lastError = error
            if attempt == attempts - 1 { break }
            let factor = Double(1 << min(attempt, 20))
            let jitter = Double.random(in: 0.9...1.1)
            let delay = min(maxDelay, baseDelay * (factor * jitter))
            try await Task.sleep(for: delay)
        }
    }
    throw lastError!
}
