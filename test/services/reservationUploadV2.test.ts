import { AxiosError, AxiosHeaders } from "axios";
import * as fs from "fs-extra";
import os from "os";
import path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReservationHandle } from "../../src/entities/skpV2.js";
import type { SkpApiV2 } from "../../src/services/apiSkpV2.js";
import {
  contentDisposition,
  ReservationUploadV2Service,
  UploadFile,
} from "../../src/services/reservationUploadV2.js";

vi.mock("../../src/utils/delay.js", () => ({ default: vi.fn() }));

vi.mock("../../src/core/constants.js", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("../../src/core/constants.js")>();
  return {
    constants: {
      ...original.constants,
      initialChunkSize: 4,
      maxChunkSize: 4,
      maxUploadRetries: 2,
    },
  };
});

const handle: ReservationHandle = {
  reservation: {
    uid: "res1",
    type: "drop",
    objects: [],
    maxFiles: 100,
    maxFileSizeMb: 1000,
    volumeLimitExceeded: false,
  },
  token: "reservation-token",
};

function httpError(status?: number): AxiosError {
  const config = { headers: new AxiosHeaders() };
  return new AxiosError(
    "fail",
    undefined,
    config,
    undefined,
    status === undefined
      ? undefined
      : { status, statusText: "", headers: {}, config, data: {} }
  );
}

describe("ReservationUploadV2Service.uploadFiles", () => {
  let tmpDir: string;
  let api: {
    uploadFileChunk: ReturnType<typeof vi.fn>;
    fetchUploadedFileSize: ReturnType<typeof vi.fn>;
  };
  let service: ReservationUploadV2Service;

  async function createFile(name: string, size: number): Promise<UploadFile> {
    const filePath = path.join(tmpDir, name);
    await fs.writeFile(filePath, Buffer.alloc(size, "a"));
    return { clientId: name, filePath, name, size };
  }

  const uploadedRanges = () =>
    api.uploadFileChunk.mock.calls.map(
      ([c]) => `${c.clientId}:${c.startByte}-${c.endByte}/${c.totalBytes}`
    );

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "upload-v2-tests-"));
    api = {
      uploadFileChunk: vi.fn().mockResolvedValue(undefined),
      fetchUploadedFileSize: vi.fn(),
    };
    service = new ReservationUploadV2Service(api as unknown as SkpApiV2);
  });

  afterEach(async () => {
    await fs.remove(tmpDir);
  });

  it("uploads files sequentially in chunks and reports progress", async () => {
    const files = [await createFile("a", 10), await createFile("b", 2)];
    const progress: number[] = [];

    await service.uploadFiles({
      handle,
      files,
      onProgress: (p) => progress.push(p),
    });

    expect(uploadedRanges()).toEqual([
      "a:0-4/10",
      "a:4-8/10",
      "a:8-10/10",
      "b:0-2/2",
    ]);
    expect(progress[0]).toBe(0);
    expect(progress.at(-1)).toBe(100);
  });

  it("resumes from the size reported by the server after a network error", async () => {
    const file = await createFile("a", 10);
    api.uploadFileChunk
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(httpError());
    api.fetchUploadedFileSize.mockResolvedValueOnce(6);

    await service.uploadFiles({ handle, files: [file], onProgress: () => {} });

    expect(uploadedRanges()).toEqual(["a:0-4/10", "a:4-8/10", "a:6-10/10"]);
  });

  it("retries the resume lookup while the network is still down", async () => {
    const file = await createFile("a", 10);
    api.uploadFileChunk
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(httpError());
    api.fetchUploadedFileSize
      .mockRejectedValueOnce(httpError())
      .mockResolvedValueOnce(6);

    await service.uploadFiles({ handle, files: [file], onProgress: () => {} });

    expect(api.fetchUploadedFileSize).toHaveBeenCalledTimes(2);
    expect(uploadedRanges()).toEqual(["a:0-4/10", "a:4-8/10", "a:6-10/10"]);
  });

  it("counts failed resume lookups as retries", async () => {
    const file = await createFile("a", 4);
    const error = httpError();
    api.uploadFileChunk.mockRejectedValueOnce(httpError(503));
    api.fetchUploadedFileSize.mockRejectedValue(error);

    await expect(
      service.uploadFiles({ handle, files: [file], onProgress: () => {} })
    ).rejects.toBe(error);
    expect(api.uploadFileChunk).toHaveBeenCalledTimes(1);
    expect(api.fetchUploadedFileSize).toHaveBeenCalledTimes(2);
  });

  it("restarts the file if the server has no data for it", async () => {
    const file = await createFile("a", 4);
    api.uploadFileChunk.mockRejectedValueOnce(httpError(503));
    api.fetchUploadedFileSize.mockRejectedValueOnce(httpError(404));

    await service.uploadFiles({ handle, files: [file], onProgress: () => {} });

    expect(uploadedRanges()).toEqual(["a:0-4/4", "a:0-4/4"]);
  });

  it("does not retry permanent client errors", async () => {
    const file = await createFile("a", 4);
    const error = httpError(403);
    api.uploadFileChunk.mockRejectedValueOnce(error);

    await expect(
      service.uploadFiles({ handle, files: [file], onProgress: () => {} })
    ).rejects.toBe(error);
    expect(api.uploadFileChunk).toHaveBeenCalledTimes(1);
  });

  it("gives up after the maximum number of retries", async () => {
    const file = await createFile("a", 4);
    const error = httpError(500);
    api.uploadFileChunk.mockRejectedValue(error);
    api.fetchUploadedFileSize.mockResolvedValue(0);

    await expect(
      service.uploadFiles({ handle, files: [file], onProgress: () => {} })
    ).rejects.toBe(error);
    expect(api.uploadFileChunk).toHaveBeenCalledTimes(3);
  });
});

describe("contentDisposition", () => {
  it("keeps ASCII names as they are", () => {
    expect(contentDisposition("report.pdf")).toBe(
      `form-data; name="file"; filename="report.pdf"; filename*=utf-8''report.pdf`
    );
  });

  it("encodes non-ASCII names per RFC 5987 with an ASCII fallback", () => {
    expect(contentDisposition(`Grüße "Q1" (final).txt`)).toBe(
      `form-data; name="file"; filename="Gr__e _Q1_ (final).txt"; filename*=utf-8''Gr%C3%BC%C3%9Fe%20%22Q1%22%20%28final%29.txt`
    );
  });
});
