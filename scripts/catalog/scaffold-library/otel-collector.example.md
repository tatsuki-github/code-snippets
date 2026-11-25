# otel-collector.yaml の使い方

```bash
docker run --rm -p 4317:4317 -p 4318:4318 -p 13133:13133 \
  -e DEPLOY_ENV=production \
  -e OTLP_ENDPOINT=https://otlp.example-observability.com \
  -e OTLP_AUTH_HEADER="Bearer $OTLP_TOKEN" \
  -v "$PWD/otel-collector.yaml:/etc/otelcol-contrib/config.yaml:ro" \
  otel/opentelemetry-collector-contrib:0.115.0

otelcol-contrib validate --config=otel-collector.yaml   # 設定の検証（同じ版のバイナリで）
```

アプリ側（Node.js の例）:

```bash
OTEL_SERVICE_NAME=shop-api
OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector:4318
OTEL_TRACES_SAMPLER=parentbased_always_on   # 間引きは Collector の tail sampling に任せる
```

注意:

- tail sampling は「1 つのトレースのスパンが同じ Collector に集まる」前提。複数台にするなら、前段に loadbalancing exporter（trace ID で振り分け）を置く
- 版ごとに設定項目が変わることがある（特に transform・tail_sampling）。使う版で `validate` してから入れる
- 個人情報の削除は「属性名」で行う。アプリがログ本文やスパン名に個人情報を入れないことも合わせて確認する（genAiTelemetry 部品も参照）
