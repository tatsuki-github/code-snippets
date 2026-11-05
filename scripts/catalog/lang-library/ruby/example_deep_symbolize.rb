# frozen_string_literal: true

require_relative 'deep_symbolize'

data = { 'user' => { 'name' => 'Taro', 'tags' => [{ 'id' => 1 }] } }
sym = DeepKeys.symbolize(data)
raise 'unexpected' unless sym == { user: { name: 'Taro', tags: [{ id: 1 }] } }
raise 'unexpected' unless DeepKeys.stringify(sym) == data

puts sym.inspect
