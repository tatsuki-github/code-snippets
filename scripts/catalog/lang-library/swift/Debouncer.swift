import Foundation

/// 連続した呼び出しをまとめ、最後の呼び出しから `delay` 経過後に 1 回だけ実行する。
/// 新しい呼び出しがあると前のタスクはキャンセルされる（メインアクター上で使用）。
@MainActor
final class Debouncer {
    private let delay: Duration
    private var task: Task<Void, Never>?

    init(delay: Duration) {
        self.delay = delay
    }

    func call(_ action: @escaping @MainActor () -> Void) {
        task?.cancel()
        task = Task { [delay] in
            try? await Task.sleep(for: delay)
            guard !Task.isCancelled else { return }
            action()
        }
    }

    func cancel() {
        task?.cancel()
        task = nil
    }
}
