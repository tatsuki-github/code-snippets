from retry_backoff import retry

calls = {"n": 0}


@retry(attempts=4, base_delay=0.01, sleep=lambda s: None)
def flaky() -> str:
    calls["n"] += 1
    if calls["n"] < 3:
        raise ConnectionError("temporary failure")
    return "ok"


assert flaky() == "ok"
assert calls["n"] == 3
print("retry succeeded after", calls["n"], "calls")
