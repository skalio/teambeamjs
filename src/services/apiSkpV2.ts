import axios, { AxiosProgressEvent } from "axios";
import FormData from "form-data";
import { constants } from "../core/constants.js";
import {
  CompactTransferList,
  Reservation,
  ReservationHandle,
  ReservationUpdate,
} from "../entities/skpV2.js";
import { SkpTokenClient } from "./apiSkp.js";
import {
  AuthType,
  type AuthAwareAxiosInstance,
} from "./auth/authAwareAxios.js";
import { AuthManager } from "./auth/authManager.js";
import { createAuthRetryInterceptor } from "./auth/authRetryInterceptor.js";
import { createAuthTokenInjectorInterceptor } from "./auth/authTokenInjector.js";
import { ConfigService } from "./config.js";

export function createSkpApiV2(
  config: ConfigService,
  overrideHost?: string
): SkpApiV2 {
  return new SkpApiV2(overrideHost ?? config.get("host")!, () =>
    config.get("idToken")!
  );
}

export type { SkpApiV2 };

/**
 * Client for the skp-server API v2.
 *
 * Requests on a reservation are authenticated with its reservation-specific
 * token instead of the user's access token.
 */
class SkpApiV2 {
  private readonly axios: AuthAwareAxiosInstance;

  constructor(host: string, getIdToken: () => string | undefined) {
    const baseURL = `${host}${constants.basePathSkpV2}`;

    const tokenClient = new SkpTokenClient(baseURL);
    const authManager = new AuthManager(getIdToken, tokenClient);

    this.axios = axios.create({ baseURL }) as AuthAwareAxiosInstance;
    this.axios.interceptors.request.use(
      createAuthTokenInjectorInterceptor(authManager, getIdToken)
    );
    this.axios.interceptors.response.use(
      undefined,
      createAuthRetryInterceptor(authManager)
    );
  }

  async createDropReservation(): Promise<ReservationHandle> {
    const response = await this.axios.post<Reservation>("/drop", undefined, {
      authType: AuthType.AccessToken,
    });
    return {
      reservation: response.data,
      token: extractBearerToken(response.headers["authorization"]),
    };
  }

  async updateReservation(
    { reservation, token }: ReservationHandle,
    update: ReservationUpdate
  ): Promise<Reservation> {
    const response = await this.axios.put<Reservation>(
      `/reservations/${reservation.uid}`,
      update,
      { headers: bearer(token) }
    );
    return response.data;
  }

  async confirmReservation({
    reservation,
    token,
  }: ReservationHandle): Promise<CompactTransferList> {
    const response = await this.axios.post<CompactTransferList>(
      `/reservations/${reservation.uid}/confirm`,
      undefined,
      { headers: bearer(token) }
    );
    return response.data;
  }

  async cancelReservation({
    reservation,
    token,
  }: ReservationHandle): Promise<void> {
    await this.axios.delete(`/reservations/${reservation.uid}`, {
      headers: bearer(token),
    });
  }

  async uploadFileChunk({
    handle,
    clientId,
    formData,
    startByte,
    endByte,
    totalBytes,
    onUploadProgress,
  }: {
    handle: ReservationHandle;
    clientId: string;
    formData: FormData;
    startByte: number;
    endByte: number;
    totalBytes: number;
    onUploadProgress?: (progressEvent: AxiosProgressEvent) => void;
  }): Promise<void> {
    await this.axios.post(
      `/reservations/${handle.reservation.uid}/files/${encodeURIComponent(clientId)}`,
      formData,
      {
        headers: {
          ...bearer(handle.token),
          "Content-Range": `bytes ${startByte}-${endByte - 1}/${totalBytes}`,
        },
        onUploadProgress,
      }
    );
  }

  /**
   * Returns how many bytes of the file the server has received so far.
   */
  async fetchUploadedFileSize({
    handle,
    clientId,
  }: {
    handle: ReservationHandle;
    clientId: string;
  }): Promise<number> {
    const response = await this.axios.head(
      `/reservations/${handle.reservation.uid}/files/${encodeURIComponent(clientId)}`,
      { headers: bearer(handle.token) }
    );
    return Number(response.headers["content-length"] ?? "0");
  }
}

function bearer(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

function extractBearerToken(header: unknown): string {
  const match = typeof header === "string" && header.match(/^Bearer\s+(.+)$/);
  if (!match) {
    throw new Error("Server did not return a reservation token");
  }
  return match[1];
}
