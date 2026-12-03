import axios from "axios";
import FormData from "form-data";
import fs from "fs";
import { constants } from "../core/constants.js";
import { ReservationHandle } from "../entities/skpV2.js";
import delay from "../utils/delay.js";
import { SkpApiV2 } from "./apiSkpV2.js";

export interface UploadFile {
  clientId: string;
  filePath: string;
  name: string;
  size: number;
}

/**
 * Uploads files into an API v2 reservation, one after another, in chunks
 * whose size adapts to the connection. Failed chunks are retried and resumed
 * from the size the server reports.
 */
export class ReservationUploadV2Service {
  constructor(private readonly skpApi: SkpApiV2) {}

  async uploadFiles({
    handle,
    files,
    onProgress,
  }: {
    handle: ReservationHandle;
    files: UploadFile[];
    /** Called with the bytes of a file the server has, starting at 0 */
    onProgress: (file: UploadFile, uploadedBytes: number) => void;
  }): Promise<void> {
    let chunkSize: number = constants.initialChunkSize;

    for (const file of files) {
      onProgress(file, 0);
      chunkSize = await this.uploadFile({
        handle,
        file,
        chunkSize,
        onBytes: (bytes) => onProgress(file, Math.min(bytes, file.size)),
      });
    }
  }

  /**
   * @returns The chunk size to continue with for the next file
   */
  private async uploadFile({
    handle,
    file,
    chunkSize,
    onBytes,
  }: {
    handle: ReservationHandle;
    file: UploadFile;
    chunkSize: number;
    onBytes: (uploadedBytes: number) => void;
  }): Promise<number> {
    let startByte = 0;
    let retryCount = 0;

    while (startByte < file.size) {
      const endByte = Math.min(startByte + chunkSize, file.size);
      const chunkStartTime = Date.now();

      try {
        await this.skpApi.uploadFileChunk({
          handle,
          clientId: file.clientId,
          formData: createFormData(file, startByte, endByte),
          startByte,
          endByte,
          totalBytes: file.size,
          onUploadProgress: (event) => onBytes(startByte + event.loaded),
        });
      } catch (error) {
        if (!isRetryable(error) || retryCount >= constants.maxUploadRetries) {
          throw error;
        }
        retryCount++;
        await delay(
          Math.min(2 ** retryCount, constants.maxDelayBetweenRetriesSec)
        );
        startByte = await this.fetchResumeOffset(handle, file);
        continue;
      }

      retryCount = 0;
      startByte = endByte;
      onBytes(startByte);
      chunkSize = calculateNewChunkSize(
        (Date.now() - chunkStartTime) / 1000,
        chunkSize
      );
    }

    return chunkSize;
  }

  private async fetchResumeOffset(
    handle: ReservationHandle,
    file: UploadFile
  ): Promise<number> {
    try {
      return await this.skpApi.fetchUploadedFileSize({
        handle,
        clientId: file.clientId,
      });
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        return 0;
      }
      throw error;
    }
  }
}

function createFormData(
  file: UploadFile,
  startByte: number,
  endByte: number
): FormData {
  const stream = fs.createReadStream(file.filePath, {
    start: startByte,
    end: endByte - 1, // `end` is inclusive
  });

  // form-data cannot replace its default part headers, so pass the full one
  const formData = new FormData();
  const partHeader =
    `--${formData.getBoundary()}\r\n` +
    `Content-Disposition: ${contentDisposition(file.name)}\r\n` +
    `Content-Type: application/octet-stream\r\n\r\n`;
  formData.append("file", stream, {
    knownLength: endByte - startByte,
    header: partHeader,
  });
  return formData;
}

/**
 * Builds the form-data part header with an ASCII `filename` fallback and the
 * exact name as RFC 5987 `filename*`, which the server prefers.
 */
export function contentDisposition(filename: string): string {
  const asciiFallback = filename.replace(/[^\x20-\x7e]|["\\]/g, "_");
  const encoded = encodeURIComponent(filename).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return `form-data; name="file"; filename="${asciiFallback}"; filename*=utf-8''${encoded}`;
}

/**
 * Network and server errors are retried. Client errors are permanent (e.g.
 * limits exceeded, reservation gone), except for timeouts, range mismatches
 * and rate limits.
 */
function isRetryable(error: unknown): boolean {
  if (!axios.isAxiosError(error)) return false;
  if (!error.response) return true;
  const status = error.response.status;
  if (status < 400 || status >= 500) return true;
  return [408, 416, 429].includes(status);
}

function calculateNewChunkSize(
  durationSec: number,
  currentSize: number
): number {
  const factor = constants.idealChunkUploadDuration / Math.max(durationSec, 1);
  const newSize = Math.round(currentSize * factor);
  return Math.min(newSize, constants.maxChunkSize);
}
