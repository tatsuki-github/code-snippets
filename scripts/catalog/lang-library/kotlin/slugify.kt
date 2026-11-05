import java.text.Normalizer

private val DIACRITICS = "\\p{InCombiningDiacriticalMarks}+".toRegex()
private val NON_ALNUM = "[^a-z0-9]+".toRegex()

/** 文字列を URL 向けのスラッグへ変換する（アクセント記号は除去）。 */
fun String.slugify(): String =
    Normalizer.normalize(this, Normalizer.Form.NFKD)
        .replace(DIACRITICS, "")
        .lowercase()
        .replace(NON_ALNUM, "-")
        .trim('-')
