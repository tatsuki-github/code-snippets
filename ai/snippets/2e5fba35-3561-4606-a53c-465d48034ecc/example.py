import io
import json
import logging

from json_logging import request_id, setup_logging

buf = io.StringIO()
setup_logging("INFO", stream=buf)
request_id.set("req-123")
logging.getLogger("app").info("注文を受け付けました", extra={"order_id": 42, "api_token": "abc"})
line = json.loads(buf.getvalue())
assert line["request_id"] == "req-123" and line["order_id"] == 42 and line["api_token"] == "***"
print(buf.getvalue().strip())
