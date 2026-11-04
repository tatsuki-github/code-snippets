export type UpstreamReadResult = {
  done: boolean;
  value?: Uint8Array;
};

type DisconnectSocket = {
  on(event: 'close', listener: () => void): void;
  writableEnded?: boolean;
  writableFinished?: boolean;
};

/** 本文を読み終えたあとの req close は中止を取りこぼす。応答が未完了の res close だけを切断にする。 */
export function bindClientDisconnect(
  _req: DisconnectSocket,
  res: DisconnectSocket,
  mark: () => void,
): void {
  res.on('close', () => {
    if (res.writableFinished !== true) mark();
  });
}

function isClientSocketWriteError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: unknown }).code;
  return code === 'EPIPE' || code === 'ECONNRESET' || code === 'ERR_STREAM_DESTROYED';
}

/**
 * クライアント切断後は上流を cancel して抜ける。
 * 正常に読み終えたときだけ completed。応答終了時の close はループの外で判定しない。
 */
export async function readUpstreamUntilDisconnect(params: {
  read: () => Promise<UpstreamReadResult>;
  cancel: () => Promise<void> | void;
  isClientDisconnected: () => boolean;
  onChunk: (value: Uint8Array) => void | Promise<void>;
}): Promise<'completed' | 'aborted'> {
  const cancelQuietly = async (): Promise<void> => {
    try {
      await params.cancel();
    } catch {
      // 切断済みの上流は cancel 失敗を無視する
    }
  };

  while (true) {
    if (params.isClientDisconnected()) {
      await cancelQuietly();
      return 'aborted';
    }
    const { done, value } = await params.read();
    if (params.isClientDisconnected()) {
      await cancelQuietly();
      return 'aborted';
    }
    if (done) {
      return 'completed';
    }
    if (!value) continue;
    try {
      await params.onChunk(value);
    } catch (err) {
      if (params.isClientDisconnected() || isClientSocketWriteError(err)) {
        await cancelQuietly();
        return 'aborted';
      }
      throw err;
    }
  }
}
