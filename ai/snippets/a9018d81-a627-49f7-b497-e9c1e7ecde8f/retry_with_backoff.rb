# frozen_string_literal: true

# 指数バックオフ + ジッターで再試行する。
module RetryWithBackoff
  # ブロックが例外を投げなくなるまで再試行する。
  # `on:` に再試行対象の例外クラス、`sleeper:` に待機処理（テスト用）を指定できる。
  def self.call(attempts: 3, base_delay: 0.2, max_delay: 10.0, jitter: 0.1, on: [StandardError], sleeper: Kernel.method(:sleep))
    raise ArgumentError, 'attempts must be >= 1' if attempts < 1

    attempt = 0
    begin
      attempt += 1
      yield attempt
    rescue *on
      raise if attempt >= attempts

      delay = [base_delay * (2**(attempt - 1)), max_delay].min
      delay *= 1 + rand(-jitter..jitter)
      sleeper.call([delay, 0].max)
      retry
    end
  end
end
