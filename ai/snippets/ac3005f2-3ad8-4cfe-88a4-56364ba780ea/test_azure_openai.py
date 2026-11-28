import json
from unittest import mock

import httpx2
import pytest
from azure.core.credentials import AccessTokenInfo

from azure_openai import COGNITIVE_SERVICES_SCOPE, ContentFilteredError, chat, create_azure_openai_client, stream_chat


class FakeCredential:
    def __init__(self) -> None:
        self.scopes: list = []

    def get_token_info(self, *scopes, options=None):
        self.scopes.append(scopes)
        return AccessTokenInfo("entra-token", 4_000_000_000)

    def get_token(self, *scopes, **kwargs):  # TokenCredential 互換のため
        raise AssertionError("get_token_info が使われるはず")


def completion(content, finish="stop"):
    return {
        "id": "c1", "object": "chat.completion", "created": 0, "model": "gpt-4o",
        "choices": [{"index": 0, "finish_reason": finish, "message": {"role": "assistant", "content": content}}],
        "usage": {"prompt_tokens": 5, "completion_tokens": 2, "total_tokens": 7},
    }


def sse(*events):
    return "".join(f"data: {json.dumps(e)}\n\n" for e in events) + "data: [DONE]\n\n"


def chunk(content=None, finish=None, choices=True):
    base = {"id": "c1", "object": "chat.completion.chunk", "created": 0, "model": "gpt-4o"}
    if not choices:
        return {**base, "choices": [], "prompt_filter_results": []}
    return {**base, "choices": [{"index": 0, "delta": {"content": content} if content else {}, "finish_reason": finish}]}


def make_client(handler, credential=None):
    http = httpx2.Client(transport=httpx2.MockTransport(handler))
    cred = credential or FakeCredential()
    return create_azure_openai_client(
        "https://res.openai.azure.com/", cred, api_version="2024-10-21", max_retries=0, http_client=http
    ), cred


def test_chat_uses_entra_token_and_deployment_url():
    seen = {}

    def handler(req: httpx2.Request):
        seen["url"] = str(req.url)
        seen["auth"] = req.headers.get("authorization")
        seen["api_key"] = req.headers.get("api-key")
        seen["body"] = json.loads(req.content)
        return httpx2.Response(200, json=completion("こんにちは"))

    client, cred = make_client(handler)
    res = chat(client, "my-gpt4o", [{"role": "user", "content": "hi"}], temperature=0.2, max_completion_tokens=50)
    assert res.text == "こんにちは" and res.prompt_tokens == 5 and res.finish_reason == "stop"
    assert seen["url"] == "https://res.openai.azure.com/openai/deployments/my-gpt4o/chat/completions?api-version=2024-10-21"
    assert seen["auth"] == "Bearer entra-token" and seen["api_key"] is None
    assert seen["body"]["temperature"] == 0.2 and seen["body"]["max_completion_tokens"] == 50
    assert cred.scopes[0] == (COGNITIVE_SERVICES_SCOPE,)


def test_content_filter_on_input_and_output():
    def blocked(req):
        return httpx2.Response(400, json={"error": {"code": "content_filter", "message": "filtered"}})

    client, _ = make_client(blocked)
    with pytest.raises(ContentFilteredError, match="入力"):
        chat(client, "d", [{"role": "user", "content": "x"}])

    client2, _ = make_client(lambda req: httpx2.Response(200, json=completion(None, finish="content_filter")))
    with pytest.raises(ContentFilteredError, match="出力"):
        chat(client2, "d", [{"role": "user", "content": "x"}])


def test_stream_yields_text_and_skips_empty_choices():
    body = sse(chunk(choices=False), chunk("こん"), chunk("にちは"), chunk(finish="stop"))

    def handler(req):
        assert json.loads(req.content)["stream"] is True
        return httpx2.Response(200, text=body, headers={"content-type": "text/event-stream"})

    client, _ = make_client(handler)
    assert "".join(stream_chat(client, "d", [{"role": "user", "content": "x"}])) == "こんにちは"


def test_stream_raises_on_filtered_output():
    body = sse(chunk("途中"), chunk(finish="content_filter"))
    client, _ = make_client(lambda req: httpx2.Response(200, text=body, headers={"content-type": "text/event-stream"}))
    got = []
    with pytest.raises(ContentFilteredError):
        for part in stream_chat(client, "d", [{"role": "user", "content": "x"}]):
            got.append(part)
    assert got == ["途中"]


def test_retries_are_left_to_the_client():
    with mock.patch("azure_openai.AzureOpenAI") as ctor:
        create_azure_openai_client("https://res.openai.azure.com/", FakeCredential(), max_retries=5)  # type: ignore[arg-type]
    kwargs = ctor.call_args.kwargs
    assert kwargs["max_retries"] == 5 and callable(kwargs["azure_ad_token_provider"]) and "api_key" not in kwargs
    with pytest.raises(ValueError):
        create_azure_openai_client("http://x", FakeCredential())  # type: ignore[arg-type]
