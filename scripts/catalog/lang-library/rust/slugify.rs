/// 文字列を URL 向けのスラッグに変換する。
/// 英数字以外の連続を `-` に置き換え、先頭末尾の `-` を除く（アルファベットは小文字化）。
pub fn slugify(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut pending_dash = false;
    for c in input.chars() {
        if c.is_alphanumeric() {
            if pending_dash && !out.is_empty() {
                out.push('-');
            }
            pending_dash = false;
            out.extend(c.to_lowercase());
        } else {
            pending_dash = true;
        }
    }
    out
}
