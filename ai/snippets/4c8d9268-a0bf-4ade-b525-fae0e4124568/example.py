from datetime import date

from wareki import from_wareki, to_wareki

assert to_wareki(date(2019, 5, 1)) == "令和元年5月1日"
assert to_wareki(date(2019, 4, 30)) == "平成31年4月30日"
assert from_wareki("R8.4.1") == date(2026, 4, 1)
print(to_wareki(date(2026, 4, 1)))
