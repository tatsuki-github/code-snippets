import type { Request } from 'express';

export function logRequest(
  method: string,
  _req: Request,
  workspaceId?: string,
  userEmail?: string,
  statusCode?: number,
  errorMessage?: string,
): void {
  if (errorMessage) {
    console.warn(`[contact:${method}]`, { workspaceId, userEmail, statusCode, errorMessage });
  }
}
