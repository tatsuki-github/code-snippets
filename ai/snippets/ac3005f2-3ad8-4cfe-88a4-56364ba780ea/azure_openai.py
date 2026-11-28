"""Azure OpenAI のチャット補完（openai パッケージの AzureOpenAI + Microsoft Entra ID 認証。API キーなし）。

- ``azure_ad_token_provider=get_bearer_token_provider(credential, "https://cognitiveservices.azure.com/.default")``
  を渡すと、リクエストのたびに資格情報のキャッシュからトークンを取り、期限前に自動で更新する。
- ``model`` にはモデル名ではなく「デプロイ名」を渡す。
- 429 / 5xx / タイムアウトは openai クライアントが ``max_retries`` 回まで再試行する（Retry-After に従う）。ここで重ねない。
- ストリーミングは文字列のジェネレーター。Azure は最初に choices が空のチャンク（プロンプトのフィルター結果）を送るので飛ばす。
- コンテンツフィルターで止められたら ContentFilteredError（入力側は 400 code=content_filter、出力側は finish_reason）。

必要なロール: 「Cognitive Services OpenAI User」（推論のみ）。
"""
from __future__ import annotations

import os
from collections.abc import Iterable, Iterator, Mapping
from dataclasses import dataclass
from typing import Any, Optional

import openai
from azure.core.credentials import TokenCredential
from azure.identity import get_bearer_token_provider
from openai import AzureOpenAI

COGNITIVE_SERVICES_SCOPE = "https://cognitiveservices.azure.com/.default"
DEFAULT_API_VERSION = "2024-10-21"  # GA 版。新しい機能を使うときは OPENAI_API_VERSION で上書きする

Message = Mapping[str, Any]


class ContentFilteredError(Exception):
    """Azure のコンテンツフィルターで入力または出力が止められた。"""


@dataclass(frozen=True)
class ChatResult:
    text: str
    finish_reason: Optional[str]
    prompt_tokens: int
    completion_tokens: int


def create_azure_openai_client(
    endpoint: str,
    credential: TokenCredential,
    *,
    api_version: Optional[str] = None,
    max_retries: int = 3,
    timeout: float = 60.0,
    **kwargs: Any,
) -> AzureOpenAI:
    """endpoint は https://<resource>.openai.azure.com/（または *.cognitiveservices.azure.com）。プロセスで 1 つ使い回す。"""
    if not endpoint.startswith("https://"):
        raise ValueError(f"endpoint は https:// で始めてください: {endpoint}")
    return AzureOpenAI(
        azure_endpoint=endpoint,
        api_version=api_version or os.environ.get("OPENAI_API_VERSION") or DEFAULT_API_VERSION,
        azure_ad_token_provider=get_bearer_token_provider(credential, COGNITIVE_SERVICES_SCOPE),
        max_retries=max_retries,
        timeout=timeout,
        **kwargs,
    )


def _create(client: AzureOpenAI, deployment: str, messages: Iterable[Message], **params: Any) -> Any:
    try:
        return client.chat.completions.create(model=deployment, messages=list(messages), **params)  # type: ignore[arg-type]
    except openai.BadRequestError as e:
        if e.code == "content_filter":
            raise ContentFilteredError("入力がコンテンツフィルターで止められました") from e
        raise


def _params(temperature: Optional[float], max_completion_tokens: Optional[int], extra: Mapping[str, Any]) -> dict[str, Any]:
    p: dict[str, Any] = dict(extra)
    if temperature is not None:
        p["temperature"] = temperature
    if max_completion_tokens is not None:
        p["max_completion_tokens"] = max_completion_tokens
    return p


def chat(
    client: AzureOpenAI,
    deployment: str,
    messages: Iterable[Message],
    *,
    temperature: Optional[float] = None,
    max_completion_tokens: Optional[int] = None,
    **extra: Any,
) -> ChatResult:
    """1 回の補完。finish_reason が "length" なら出力が上限で切れている。"""
    res = _create(client, deployment, messages, **_params(temperature, max_completion_tokens, extra))
    if not res.choices:
        raise ContentFilteredError("応答に choices がありません（フィルターで止められた可能性があります）")
    choice = res.choices[0]
    if choice.finish_reason == "content_filter":
        raise ContentFilteredError("出力がコンテンツフィルターで止められました")
    usage = res.usage
    return ChatResult(
        text=choice.message.content or "",
        finish_reason=choice.finish_reason,
        prompt_tokens=usage.prompt_tokens if usage else 0,
        completion_tokens=usage.completion_tokens if usage else 0,
    )


def stream_chat(
    client: AzureOpenAI,
    deployment: str,
    messages: Iterable[Message],
    *,
    temperature: Optional[float] = None,
    max_completion_tokens: Optional[int] = None,
    **extra: Any,
) -> Iterator[str]:
    """本文の断片を順に返す。途中でフィルターに掛かったら ContentFilteredError。

    呼び出し側がループを途中で抜けても、ジェネレーターの終了時に HTTP 接続を閉じる。
    """
    stream = _create(client, deployment, messages, stream=True, **_params(temperature, max_completion_tokens, extra))
    try:
        for chunk in stream:
            if not chunk.choices:
                continue
            choice = chunk.choices[0]
            if choice.delta is not None and choice.delta.content:
                yield choice.delta.content
            if choice.finish_reason == "content_filter":
                raise ContentFilteredError("出力がコンテンツフィルターで止められました")
    finally:
        stream.close()
