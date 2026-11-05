# frozen_string_literal: true

# ネストした Hash / Array のキーを再帰的にシンボル化・文字列化する。
module DeepKeys
  def self.symbolize(value)
    transform(value) { |k| k.respond_to?(:to_sym) ? k.to_sym : k }
  end

  def self.stringify(value)
    transform(value, &:to_s)
  end

  def self.transform(value, &block)
    case value
    when Hash then value.each_with_object({}) { |(k, v), h| h[block.call(k)] = transform(v, &block) }
    when Array then value.map { |v| transform(v, &block) }
    else value
    end
  end
end
