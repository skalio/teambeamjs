import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthManager } from "../../../src/services/auth/authManager.js";
import type { TokenClient } from "../../../src/services/auth/tokenClient.js";

const mockToken = "mock-access-token";

describe("AuthManager", () => {
  let getIdToken: () => string | undefined;
  let tokenClient: TokenClient;
  let manager: AuthManager;

  beforeEach(() => {
    getIdToken = vi.fn(() => "id-token-123");
    tokenClient = {
      fetchAccessToken: vi.fn().mockResolvedValue(mockToken),
    };
    manager = new AuthManager(getIdToken, tokenClient);
  });

  it("fetches a new access token when none is cached", async () => {
    const token = await manager.getAccessToken();
    expect(token).toBe(mockToken);
    expect(tokenClient.fetchAccessToken).toHaveBeenCalledWith("id-token-123");
  });

  it("returns cached access token if available", async () => {
    const first = await manager.getAccessToken();
    const second = await manager.getAccessToken();

    expect(first).toBe(mockToken);
    expect(second).toBe(mockToken);
    expect(tokenClient.fetchAccessToken).toHaveBeenCalledTimes(1);
  });

  it("clears cached token so next request triggers fetch", async () => {
    await manager.getAccessToken();
    manager.clearAccessToken();
    await manager.getAccessToken();

    expect(tokenClient.fetchAccessToken).toHaveBeenCalledTimes(2);
  });

  it("throws if getIdToken returns undefined", async () => {
    getIdToken = vi.fn(() => undefined);
    manager = new AuthManager(getIdToken, tokenClient);

    await expect(manager.getAccessToken()).rejects.toThrow(Error);
    expect(tokenClient.fetchAccessToken).not.toHaveBeenCalled();
  });
});

describe("AuthManager ID token renewal", () => {
  const jwt = (exp: number) =>
    `x.${Buffer.from(JSON.stringify({ exp })).toString("base64url")}.y`;
  const inSeconds = (s: number) => Math.floor(Date.now() / 1000) + s;

  it("renews an expired ID token before fetching an access token", async () => {
    let idToken = jwt(inSeconds(-60));
    const renew = vi.fn(async () => {
      idToken = jwt(inSeconds(3600));
    });
    const tokenClient = { fetchAccessToken: vi.fn().mockResolvedValue("a") };
    const manager = new AuthManager(() => idToken, tokenClient, renew);

    await manager.getAccessToken();

    expect(renew).toHaveBeenCalledTimes(1);
    expect(tokenClient.fetchAccessToken).toHaveBeenCalledWith(idToken);
  });

  it("renews and retries once when the server rejects the ID token", async () => {
    const unauthorized = Object.assign(new Error("401"), {
      isAxiosError: true,
      response: { status: 401 },
    });
    const renew = vi.fn().mockResolvedValue(undefined);
    const tokenClient = {
      fetchAccessToken: vi
        .fn()
        .mockRejectedValueOnce(unauthorized)
        .mockResolvedValueOnce("a"),
    };
    const manager = new AuthManager(
      () => jwt(inSeconds(3600)),
      tokenClient,
      renew
    );

    await expect(manager.getAccessToken()).resolves.toBe("a");
    expect(renew).toHaveBeenCalledTimes(1);
    expect(tokenClient.fetchAccessToken).toHaveBeenCalledTimes(2);
  });

  it("does not renew on other errors", async () => {
    const renew = vi.fn();
    const tokenClient = {
      fetchAccessToken: vi.fn().mockRejectedValue(new Error("offline")),
    };
    const manager = new AuthManager(
      () => jwt(inSeconds(3600)),
      tokenClient,
      renew
    );

    await expect(manager.getAccessToken()).rejects.toThrow("offline");
    expect(renew).not.toHaveBeenCalled();
  });
});
