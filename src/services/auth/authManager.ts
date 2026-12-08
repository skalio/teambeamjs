import { isAxiosError } from "axios";
import { isJwtExpired } from "../../utils/jwt.js";
import { TokenClient } from "./tokenClient.js";

/**
 * Manages the lifecycle of an access token.
 *
 * Reuses a cached token (held in-memory only, not persisted) unless expired.
 * On demand, fetches a new one using the provided ID token and a
 * {@link TokenClient}.
 *
 * When the ID token has expired and a `renewIdToken` callback is given, the
 * ID token is renewed first, e.g. by logging in again with stored credentials.
 *
 * The access token is not written to disk or persisted across CLI runs.
 */
export class AuthManager {
  private accessToken: string | null = null;

  constructor(
    private readonly getIdToken: () => string | undefined,
    private readonly tokenApiClient: TokenClient,
    private readonly renewIdToken?: () => Promise<void>
  ) {}

  /**
   * Returns an access token, fetching a new one if none is cached in-memory.
   *
   * @returns An access token (either cached or freshly fetched)
   */
  async getAccessToken(): Promise<string> {
    if (this.accessToken) {
      return this.accessToken;
    }

    if (this.renewIdToken && isJwtExpired(this.getIdToken())) {
      await this.renewIdToken();
    }

    try {
      this.accessToken = await this.fetchAccessToken();
    } catch (error) {
      // the server may consider the ID token expired before its expiry date
      if (!this.renewIdToken || !isUnauthorized(error)) throw error;
      await this.renewIdToken();
      this.accessToken = await this.fetchAccessToken();
    }
    return this.accessToken;
  }

  /**
   * Clears the cached access token, forcing the next call to fetch a new one.
   */
  clearAccessToken() {
    this.accessToken = null;
  }

  private async fetchAccessToken(): Promise<string> {
    const idToken = this.getIdToken();
    if (!idToken) throw new Error("No ID token available");
    return await this.tokenApiClient.fetchAccessToken(idToken);
  }
}

function isUnauthorized(error: unknown): boolean {
  return isAxiosError(error) && error.response?.status === 401;
}
