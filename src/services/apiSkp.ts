import axios from "axios";
import { constants } from "../core/constants.js";
import { AccessTokenResponse } from "../entities/skp.js";
import {
  AuthType,
  type AuthAwareAxiosInstance,
} from "./auth/authAwareAxios.js";
import { AuthManager } from "./auth/authManager.js";
import { createAuthRetryInterceptor } from "./auth/authRetryInterceptor.js";
import { createAuthTokenInjectorInterceptor } from "./auth/authTokenInjector.js";
import { TokenClient } from "./auth/tokenClient.js";
import { loginAgain } from "./apiSkalioId.js";
import { ConfigService } from "./config.js";

export function createSkpApi(
  config: ConfigService,
  overrideHost?: string
): SkpApi {
  return new SkpApi(
    overrideHost ?? config.get("host")!,
    () => config.get("idToken")!,
    overrideHost ? undefined : () => loginAgain(config)
  );
}

export type { SkpApi };

class SkpApi {
  private readonly axios: AuthAwareAxiosInstance;

  constructor(
    host: string,
    getIdToken: () => string | undefined,
    renewIdToken?: () => Promise<void>
  ) {
    const baseURL = `${host}${constants.basePathSkp}`;

    // v2 access tokens also authorize the v1 calls below
    const tokenClient = new SkpTokenClient(`${host}${constants.basePathSkpV2}`);
    const authManager = new AuthManager(getIdToken, tokenClient, renewIdToken);

    this.axios = axios.create({ baseURL }) as AuthAwareAxiosInstance;
    this.axios.interceptors.request.use(
      createAuthTokenInjectorInterceptor(authManager, getIdToken)
    );
    this.axios.interceptors.response.use(
      undefined,
      createAuthRetryInterceptor(authManager)
    );
  }

  async copyTransferToArchive({
    recipientId,
    folderIdx,
  }: {
    recipientId: string;
    folderIdx: number;
  }): Promise<void> {
    await this.axios.post(
      `transfers/${recipientId}/copy`,
      { idx: folderIdx },
      { authType: AuthType.AccessToken }
    );
  }
}

export class SkpTokenClient implements TokenClient {
  constructor(private readonly baseUrl: string) {}

  async fetchAccessToken(idToken: string): Promise<string> {
    const response = await axios.post<AccessTokenResponse>(
      `${this.baseUrl}/auth/access`,
      undefined,
      {
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      }
    );
    return response.data.token;
  }
}
