import { describe, expect, it, vi } from "vitest";
import type { TransfersPage } from "../../src/entities/skpV2.js";
import { createSkpApiV2 } from "../../src/services/apiSkpV2.js";
import type { ConfigService } from "../../src/services/config.js";

const config = {
  get: (key: string) => (key === "host" ? "https://example.test" : "token"),
} as unknown as ConfigService;

function page(
  index: number,
  transfers: string[],
  total: number,
  hasMore: boolean
): TransfersPage<{ uid: string }> {
  return {
    transfers: transfers.map((uid) => ({ uid })),
    page: index,
    limit: 2,
    total,
    hasMore,
  };
}

describe("fetchAllTransfers", () => {
  it("loads every page and reports the page count", async () => {
    const api = createSkpApiV2(config);
    const fetchTransfers = vi
      .spyOn(api, "fetchTransfers")
      .mockResolvedValueOnce(page(0, ["a", "b"], 5, true) as never)
      .mockResolvedValueOnce(page(1, ["c", "d"], 5, true) as never)
      .mockResolvedValueOnce(page(2, ["e"], 5, false) as never);
    const onPage = vi.fn();

    const transfers = await api.fetchAllTransfers("received", {
      unread: true,
      onPage,
    });

    expect(transfers.map((transfer) => transfer.uid)).toEqual([
      "a",
      "b",
      "c",
      "d",
      "e",
    ]);
    expect(fetchTransfers).toHaveBeenNthCalledWith(3, "received", {
      page: 2,
      unread: true,
    });
    expect(onPage.mock.calls).toEqual([
      [1, 3],
      [2, 3],
      [3, 3],
    ]);
  });

  it("counts an empty list as one page", async () => {
    const api = createSkpApiV2(config);
    vi.spyOn(api, "fetchTransfers").mockResolvedValueOnce(
      page(0, [], 0, false) as never
    );
    const onPage = vi.fn();

    await api.fetchAllTransfers("sent", { onPage });

    expect(onPage).toHaveBeenCalledWith(1, 1);
  });
});
