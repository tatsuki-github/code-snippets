using System.Globalization;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

/// <summary>文字列を URL 向けのスラッグへ変換する（アクセント記号は除去）。</summary>
public static class Slugifier
{
    private static readonly Regex NonAlnum = new("[^a-z0-9]+", RegexOptions.Compiled);

    public static string Slugify(string input)
    {
        var normalized = input.Normalize(NormalizationForm.FormKD);
        var stripped = new string(normalized
            .Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark)
            .ToArray());
        return NonAlnum.Replace(stripped.ToLowerInvariant(), "-").Trim('-');
    }
}
