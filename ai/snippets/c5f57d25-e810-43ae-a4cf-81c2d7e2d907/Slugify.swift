import Foundation

extension String {
    /// URL 向けのスラッグへ変換する（アクセント記号は除去し、英数字以外は "-" に置換）。
    var slugified: String {
        let folded = applyingTransform(.stripDiacritics, reverse: false) ?? self
        let parts = folded.lowercased().split(whereSeparator: { !($0.isASCII && ($0.isLetter || $0.isNumber)) })
        return parts.joined(separator: "-")
    }
}
