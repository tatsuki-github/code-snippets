import java.text.Normalizer;
import java.util.Locale;
import java.util.regex.Pattern;

/** 文字列を URL 向けのスラッグへ変換する。 */
public final class Slugify {
    private static final Pattern DIACRITICS = Pattern.compile("\\p{InCombiningDiacriticalMarks}+");
    private static final Pattern NON_ALNUM = Pattern.compile("[^a-z0-9]+");

    private Slugify() {}

    public static String slugify(String input) {
        String normalized = Normalizer.normalize(input, Normalizer.Form.NFKD);
        String ascii = DIACRITICS.matcher(normalized).replaceAll("").toLowerCase(Locale.ROOT);
        String slug = NON_ALNUM.matcher(ascii).replaceAll("-");
        return slug.replaceAll("^-+|-+$", "");
    }
}
