"""Azure OpenAI をマネージド ID / az login で呼ぶ例（API キーなし）。

前提: Azure OpenAI リソースで、実行する ID に「Cognitive Services OpenAI User」を割り当てる。
      リソースの「ローカル認証（キー）」は無効にしておくとよい。
環境変数: AZURE_OPENAI_ENDPOINT=https://<resource>.openai.azure.com/、AZURE_OPENAI_DEPLOYMENT（デプロイ名）。
"""
import os

from azure.identity import DefaultAzureCredential

from azure_openai import ContentFilteredError, chat, create_azure_openai_client, stream_chat

credential = DefaultAzureCredential()
client = create_azure_openai_client(os.environ["AZURE_OPENAI_ENDPOINT"], credential, max_retries=3)
deployment = os.environ["AZURE_OPENAI_DEPLOYMENT"]

messages = [
    {"role": "system", "content": "あなたは簡潔に答えるアシスタントです。"},
    {"role": "user", "content": "Cosmos DB のパーティションキーの選び方を 3 行で。"},
]

try:
    result = chat(client, deployment, messages, temperature=0.2, max_completion_tokens=300)
    print(result.text)
    print("tokens:", result.prompt_tokens, "+", result.completion_tokens, "finish:", result.finish_reason)

    # ストリーミング（Web なら SSE でそのまま流す）
    for part in stream_chat(client, deployment, messages, max_completion_tokens=300):
        print(part, end="", flush=True)
    print()
except ContentFilteredError as e:
    print("フィルターで止められました:", e)
finally:
    client.close()
    credential.close()
