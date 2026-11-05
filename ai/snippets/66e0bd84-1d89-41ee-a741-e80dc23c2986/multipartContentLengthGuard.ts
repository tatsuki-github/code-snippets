import type { RequestHandler } from 'express';

/**
 * multipart 受付前に Content-Length が分かっている場合、合計上限を超えるリクエストを早期拒否する。
 * （multer が全ファイルをメモリに載せる前の OOM 緩和。ヘッダ省略時は通過）
 */
export function createMultipartTotalSizeGuard(maxTotalBytes: number): RequestHandler {
  // multipart 境界・ヘッダ分の余裕
  const maxAllowed = Math.ceil(maxTotalBytes * 1.15) + 512 * 1024;

  return (req, res, next) => {
    const raw = req.headers['content-length'];
    if (raw === undefined || raw === '') {
      next();
      return;
    }
    const contentLength = Number(raw);
    if (!Number.isFinite(contentLength) || contentLength < 0) {
      next();
      return;
    }
    if (contentLength > maxAllowed) {
      const maxMb = maxTotalBytes / (1024 * 1024);
      res.status(413).json({
        error: `1回のアップロードは合計${maxMb}MBまでです`,
        code: 'TOTAL_TOO_LARGE',
      });
      return;
    }
    next();
  };
}
