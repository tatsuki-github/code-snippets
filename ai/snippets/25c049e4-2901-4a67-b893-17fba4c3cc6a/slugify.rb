# frozen_string_literal: true

# 文字列を URL 向けのスラッグへ変換する（アクセント記号は除去）。
module Slugify
  def self.call(text, separator: '-')
    text.unicode_normalize(:nfkd)
        .gsub(/\p{Mn}/, '')
        .downcase
        .gsub(/[^a-z0-9]+/, separator)
        .gsub(/\A#{Regexp.escape(separator)}+|#{Regexp.escape(separator)}+\z/, '')
  end
end
