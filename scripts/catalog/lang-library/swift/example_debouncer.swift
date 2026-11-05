// このファイルを main.swift として Debouncer.swift と一緒にコンパイルする。
import Foundation

@MainActor
func run() async {
    let debouncer = Debouncer(delay: .milliseconds(50))
    var count = 0
    for _ in 0..<5 {
        debouncer.call { count += 1 }
    }
    try? await Task.sleep(for: .milliseconds(150))
    print("executed", count, "time") // executed 1 time
}

await run()
