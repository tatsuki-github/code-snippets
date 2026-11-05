# frozen_string_literal: true

require_relative 'retry_with_backoff'

calls = 0
result = RetryWithBackoff.call(attempts: 4, base_delay: 0.01, sleeper: ->(_) {}) do
  calls += 1
  raise 'temporary failure' if calls < 3

  'ok'
end
raise 'unexpected' unless result == 'ok' && calls == 3

puts "#{result} after #{calls} calls"
