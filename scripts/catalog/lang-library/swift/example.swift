// このファイルを main.swift として Retry.swift と一緒にコンパイルする。
import Foundation

struct TemporaryFailure: Error {}

var calls = 0
let result = try await retry(attempts: 4, baseDelay: .milliseconds(1)) { _ in
    calls += 1
    if calls < 3 { throw TemporaryFailure() }
    return "ok"
}
print(result, "after", calls, "calls")
