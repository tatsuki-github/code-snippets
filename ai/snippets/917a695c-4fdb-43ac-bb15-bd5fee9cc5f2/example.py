from settings_env import Field, SettingsError, load_settings, redacted

SPEC = {
    "database_url": Field(str, secret=True),
    "port": Field(int, 8000),
    "debug": Field(bool, False),
    "allowed_hosts": Field(list, []),
}
cfg = load_settings(SPEC, {"APP_DATABASE_URL": "postgres://u:p@h/db", "APP_PORT": "9000", "APP_ALLOWED_HOSTS": "a.com, b.com"}, prefix="APP_")
assert cfg["port"] == 9000 and cfg["allowed_hosts"] == ["a.com", "b.com"]
print(redacted(cfg, SPEC))
try:
    load_settings(SPEC, {}, prefix="APP_")
except SettingsError as e:
    print(e)
