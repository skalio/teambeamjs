import axios, { isAxiosError } from "axios";
import { constants } from "../core/constants.js";
import {
  AuthRequest,
  EmailAddress,
  SkalioIdEnvironment,
  TokenResponse,
} from "../entities/skalioId.js";
import {
  AuthType,
  type AuthAwareAxiosInstance,
} from "./auth/authAwareAxios.js";
import { AuthManager } from "./auth/authManager.js";
import { createAuthRetryInterceptor } from "./auth/authRetryInterceptor.js";
import { createAuthTokenInjectorInterceptor } from "./auth/authTokenInjector.js";
import type { TokenClient } from "./auth/tokenClient.js";
import { UserActionRequiredError } from "../utils/errors.js";
import { determineToken, jwtDecode } from "../utils/jwt.js";
import { generateTotpCode } from "../utils/totp.js";
import { ConfigService } from "./config.js";

export function createSkalioIdApi(
  config: ConfigService,
  overrideHost?: string
): SkalioIdApi {
  return new SkalioIdApi(
    overrideHost ?? config.get("host")!,
    () => config.get("idToken")!,
    overrideHost ? undefined : () => loginAgain(config)
  );
}

let renewal: Promise<void> | undefined;

/**
 * Logs in again with the stored email, password and OTP secret and stores the
 * new ID token. Concurrent calls share one login.
 */
export function loginAgain(config: ConfigService): Promise<void> {
  renewal ??= login(config).finally(() => (renewal = undefined));
  return renewal;
}

async function login(config: ConfigService): Promise<void> {
  const host = config.get("host");
  const email = config.get("email");
  const password = config.get("password");
  const otp = config.get("otp");
  if (!host || !email || !password) {
    throw new UserActionRequiredError(
      "Your login has expired, run 'teambeamjs init' to log in again"
    );
  }

  const api = new SkalioIdApi(host, () => undefined);
  try {
    let { token } = await api.login({ email, key: password });
    if (determineToken(jwtDecode(token))?.scope === "mfa") {
      if (!otp) throw new Error("no OTP secret stored");
      ({ token } = await api.provideTotpCode(
        { email, key: generateTotpCode(otp) },
        token
      ));
    }
    if (determineToken(jwtDecode(token))?.scope !== "idtoken") {
      throw new Error("the server returned no ID token");
    }
    config.set({ idToken: token });
  } catch (error) {
    // a network problem, rate limit or server error may pass, so let callers try again
    if (
      isAxiosError(error) &&
      (!error.response ||
        error.response.status === 429 ||
        error.response.status >= 500)
    ) {
      throw error;
    }
    const reason = isAxiosError(error)
      ? (error.response?.data?.error?.message ?? error.message)
      : (error as Error).message;
    throw new UserActionRequiredError(
      `Your login has expired and logging in again failed (${reason}), run 'teambeamjs init' to log in again`
    );
  }
}

export type { SkalioIdApi };

class SkalioIdApi {
  private readonly axios: AuthAwareAxiosInstance;

  constructor(
    host: string,
    getIdToken: () => string | undefined,
    renewIdToken?: () => Promise<void>
  ) {
    const baseURL = `${host}${constants.basePathSkalioId}`;
    const tokenClient = new SkalioIdTokenClient(baseURL, getIdToken);
    const authManager = new AuthManager(getIdToken, tokenClient, renewIdToken);

    this.axios = axios.create({
      baseURL,
      headers: { "Content-Type": "application/json" },
    }) as AuthAwareAxiosInstance;

    this.axios.interceptors.request.use(
      createAuthTokenInjectorInterceptor(authManager, getIdToken)
    );
    this.axios.interceptors.response.use(
      undefined,
      createAuthRetryInterceptor(authManager)
    );
  }

  async fetchEnvironment(): Promise<SkalioIdEnvironment> {
    const response = await this.axios.get<SkalioIdEnvironment>("/environment", {
      authType: AuthType.None,
    });
    return response.data;
  }

  async doesAccountExist(emailAddress: string): Promise<boolean> {
    const response = await this.axios.post<{ provider: string }>(
      "/auth/exists",
      { address: emailAddress },
      {
        validateStatus: (status) =>
          (status >= 200 && status < 300) || status === 404,
        authType: AuthType.None,
      }
    );
    return response.status === 200;
  }

  async login(input: Omit<AuthRequest, "type">): Promise<TokenResponse> {
    const requestData: AuthRequest = {
      ...input,
      type: "bcrypt",
    };
    const response = await this.axios.post<TokenResponse>(
      "/auth/login",
      requestData,
      { authType: AuthType.None }
    );
    return response.data;
  }

  async provideTotpCode(
    input: Omit<AuthRequest, "type">,
    mfaToken: string
  ): Promise<TokenResponse> {
    const requestData: AuthRequest = {
      ...input,
      type: "totp",
    };
    const response = await this.axios.post<TokenResponse>(
      "/auth/login",
      requestData,
      {
        headers: { Authorization: `Bearer ${mfaToken}` },
        authType: AuthType.None,
      }
    );
    return response.data;
  }

  async fetchAllEmails(): Promise<EmailAddress[]> {
    const response = await this.axios.get<ListResponse<EmailAddress, "emails">>(
      "/profile/emails",
      {
        authType: AuthType.AccessToken,
      }
    );
    return response.data.emails;
  }
}

class SkalioIdTokenClient implements TokenClient {
  constructor(
    private readonly baseUrl: string,
    private readonly getIdToken: () => string | undefined
  ) {}

  async fetchAccessToken(): Promise<string> {
    const response = await axios.post<TokenResponse>(
      `${this.baseUrl}/auth/access`,
      undefined,
      {
        headers: {
          Authorization: `Bearer ${this.getIdToken()}`,
        },
      }
    );
    return response.data.token;
  }
}

type ListResponse<T, K extends string> = {
  [key in K]: T[];
};
