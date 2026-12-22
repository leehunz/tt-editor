// 공개 타입이므로 엔진을 쓰는 images.ts와 분리한다(command-types.ts와 같은 이유).

/** Stores a file and returns its permanent asset ID. Ignored once `signal` aborts. */
export type UploadImage = (
  file: File,
  signal: AbortSignal,
) => Promise<{ assetId: string }>;

/** An image that is not an asset yet, so `getDocument()` leaves it out. */
export interface PendingUpload {
  id: number;
  name: string;
  status: 'uploading' | 'failed';
  /** Why `upload` failed. */
  error?: string;
}
