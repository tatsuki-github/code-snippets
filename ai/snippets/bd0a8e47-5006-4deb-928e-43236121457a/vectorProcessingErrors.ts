/**
 * ベクトル処理関連のカスタムエラークラス
 */

export class VectorProcessingError extends Error {
  constructor(
    message: string,
    public code: string,
    public statusCode: number = 500,
    public details?: any
  ) {
    super(message);
    this.name = 'VectorProcessingError';
    Object.setPrototypeOf(this, VectorProcessingError.prototype);
  }
}

export class FileValidationError extends VectorProcessingError {
  constructor(message: string, details?: any) {
    super(message, 'FILE_VALIDATION_ERROR', 400, details);
    this.name = 'FileValidationError';
    Object.setPrototypeOf(this, FileValidationError.prototype);
  }
}

export class JobNotFoundError extends VectorProcessingError {
  constructor(jobId: string) {
    super(`ジョブが見つかりません: ${jobId}`, 'JOB_NOT_FOUND', 404, { jobId });
    this.name = 'JobNotFoundError';
    Object.setPrototypeOf(this, JobNotFoundError.prototype);
  }
}

export class JobProcessingError extends VectorProcessingError {
  constructor(message: string, jobId: string, details?: any) {
    super(message, 'JOB_PROCESSING_ERROR', 500, { jobId, ...details });
    this.name = 'JobProcessingError';
    Object.setPrototypeOf(this, JobProcessingError.prototype);
  }
}

export class BlobStorageError extends VectorProcessingError {
  constructor(message: string, details?: any) {
    super(message, 'BLOB_STORAGE_ERROR', 500, details);
    this.name = 'BlobStorageError';
    Object.setPrototypeOf(this, BlobStorageError.prototype);
  }
}
