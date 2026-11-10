import express from "express";
import { z } from "zod";
import { buildPreview, validPreviewFiles } from "./preview";
import { CatalogStore, CatalogError } from "./catalog/store";
import { verificationState } from "./catalog/analyze";
import { snippetSummary } from "../../shared/snippet";
import { snippetList } from "../../shared/snippet-list";
import { CatalogService, guide } from "./catalog/service";
export function createApp(store = new CatalogStore()) {
  const app = express(),
    service = new CatalogService(store);
  app.use((req, res, next) => {
    const host = (req.get("host") || "").replace(/:\d+$/, "");
    if (!["127.0.0.1", "localhost", "[::1]"].includes(host)) {
      res.status(403).json({ error: "Invalid host" });
      return;
    }
    next();
  }); // DNS リバインディング対策: Origin が付かない GET も、ローカル以外の Host は拒否する
  app.use((req, res, next) => {
    const origin = req.get("origin");
    if (
      origin &&
      ![
        `http://127.0.0.1:${process.env.WEB_PORT || 10081}`,
        `http://localhost:${process.env.WEB_PORT || 10081}`,
      ].includes(origin)
    ) {
      res.status(403).json({ error: "Invalid origin" });
      return;
    }
    next();
  });
  app.use(express.json({ limit: "5mb" }));
  const route =
    (
      fn: (req: express.Request, res: express.Response) => Promise<unknown>,
    ): express.RequestHandler =>
    (req, res, next) => {
      void fn(req, res).catch(next);
    };
  app.post(
    "/api/preview",
    route(async (req, res) => {
      if (!validPreviewFiles(req.body?.files))
        throw new CatalogError("プレビューファイルの形式を確認してください");
      try {
        res.json({ html: await buildPreview(req.body.files) });
      } catch (e) {
        const error = e as { message?: string; errors?: { text: string }[] };
        res.status(422).json({
          error:
            error.errors?.map((x) => x.text).join("\n") ||
            error.message ||
            "プレビュー生成失敗",
        });
      }
    }),
  );
  app.get(
    "/api/snippets",
    route(async (_req, res) =>
      res.json((await store.list()).map(snippetSummary)),
    ),
  );
  app.get(
    "/api/snippets/search",
    route(async (req, res) =>
      res.json(await service.search(String(req.query.q || ""))),
    ),
  );
  app.get(
    "/api/snippets/query",
    route(async (req, res) => {
      const input = z
        .object({
          q: z.string().max(1000).default(""),
          favorite: z.enum(["true", "false"]).default("false"),
          category: z.string().default("すべて"),
          technology: z.string().default("すべて"),
          tag: z.string().default(""),
          order: z.enum(["relevance", "updated", "title"]).default("relevance"),
        })
        .parse(req.query);
      res.json(
        snippetList(await store.list(), input.q, {
          ...input,
          favorite: input.favorite === "true",
        }).map((s) => s.id),
      );
    }),
  );
  app.get(
    "/api/snippets/:id",
    route(async (req, res) => {
      const s = await store.get(req.params.id);
      res.json({ ...s, verificationStatus: verificationState(s) });
    }),
  );
  app.get(
    "/api/snippets/:id/guide",
    route(async (req, res) =>
      res.json({ markdown: guide(await store.get(req.params.id)) }),
    ),
  );
  app.get(
    "/api/export",
    route(async (_req, res) => {
      res.attachment("snippets.json");
      res.json({ version: 2, snippets: await store.list() });
    }),
  );
  app.post(
    "/api/snippets",
    route(async (req, res) => {
      const s = await store.save(req.body);
      return res
        .status(201)
        .json({ ...s, verificationStatus: verificationState(s) });
    }),
  );
  app.put(
    "/api/snippets/:id",
    route(async (req, res) => {
      const s = await store.save(req.body, req.params.id);
      return res.json({ ...s, verificationStatus: verificationState(s) });
    }),
  );
  app.delete(
    "/api/snippets/:id",
    route(async (req, res) => {
      await store.remove(req.params.id, Number(req.query.revision));
      res.status(204).end();
    }),
  );
  app.use(
    (
      error: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      const parserError = error as { type?: string; status?: number } | null;
      const parserStatus =
        parserError?.type && [400, 413, 415].includes(parserError.status ?? 0)
          ? parserError.status
          : undefined;
      const status =
        error instanceof CatalogError
          ? error.status
          : error instanceof z.ZodError
            ? 400
            : (parserStatus ?? 500);
      if (status >= 500) console.error(error);
      const message =
        error instanceof z.ZodError
          ? error.issues.map((x) => x.message).join("\n")
          : error instanceof CatalogError && status < 500
            ? error.message
            : status === 413
              ? "リクエストのサイズが上限を超えています"
              : status === 415
                ? "未対応の文字コードまたは圧縮形式です"
                : status === 400
                  ? "JSONの形式を確認してください"
                  : "処理に失敗しました";
      res.status(status).json({ error: message });
    },
  );
  return app;
}
