import axios, { AxiosProgressEvent } from "axios";
import FormData from "form-data";
import { Readable } from "stream";
import { constants } from "../core/constants.js";
import {
  CompactTransferList,
  Environment,
  Reservation,
  ReservationHandle,
  ReservationUpdate,
  Transfer,
  TransferGroup,
  TransferObject,
  TransfersPage,
} from "../entities/skpV2.js";
import { SkpTokenClient } from "./apiSkp.js";
import {
  AuthType,
  type AuthAwareAxiosInstance,
} from "./auth/authAwareAxios.js";
import { AuthManager } from "./auth/authManager.js";
import { createAuthRetryInterceptor } from "./auth/authRetryInterceptor.js";
import { createAuthTokenInjectorInterceptor } from "./auth/authTokenInjector.js";
import { loginAgain } from "./apiSkalioId.js";
import { ConfigService } from "./config.js";

export function createSkpApiV2(
  config: ConfigService,
  overrideHost?: string
): SkpApiV2 {
  return new SkpApiV2(
    overrideHost ?? config.get("host")!,
    () => config.get("idToken")!,
    overrideHost ? undefined : () => loginAgain(config)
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

  constructor(
    host: string,
    getIdToken: () => string | undefined,
    renewIdToken?: () => Promise<void>
  ) {
    const baseURL = `${host}${constants.basePathSkpV2}`;

    const tokenClient = new SkpTokenClient(baseURL);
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

  async fetchEnvironment(): Promise<Environment> {
    const response = await this.axios.get<Environment>("/environment", {
      authType: AuthType.None,
    });
    return response.data;
  }

  async createDropReservation(): Promise<ReservationHandle> {
    return await this.createReservation("/drop");
  }

  async createP2pReservation(): Promise<ReservationHandle> {
    return await this.createReservation("/reservations");
  }

  private async createReservation(path: string): Promise<ReservationHandle> {
    const response = await this.axios.post<Reservation>(path, undefined, {
      authType: AuthType.AccessToken,
    });
    return {
      reservation: response.data,
      token: extractBearerToken(response.headers["authorization"]),
    };
  }

  /**
   * Changes the given fields of a reservation and keeps the others. The
   * server replaces all writable fields, so the current ones are sent along.
   */
  async updateReservation(
    { reservation, token }: ReservationHandle,
    changes: Partial<ReservationUpdate>
  ): Promise<Reservation> {
    const {
      subject,
      message,
      recipients,
      deliveryNotification,
      recipientNotification,
      priority,
      ttl,
      protection,
    } = reservation;
    const update: ReservationUpdate = {
      subject,
      message,
      recipients,
      deliveryNotification,
      recipientNotification,
      priority,
      ttl,
      protection,
      ...changes,
    };
    const response = await this.axios.put<Reservation>(
      `/reservations/${reservation.uid}`,
      update,
      { headers: bearer(token) }
    );
    return response.data;
  }

  /**
   * Fetches a single transfer. Marks it as read unless the user sent it.
   */
  async fetchTransfer(uid: string): Promise<Transfer> {
    const response = await this.axios.get<Transfer>(`/transfers/${uid}`, {
      authType: AuthType.AccessToken,
    });
    return response.data;
  }

  /**
   * Fetches one page of transfers. Received transfers come one per recipient,
   * sent transfers as groups with all their recipients.
   */
  async fetchTransfers(
    list: "received",
    params: TransfersQuery
  ): Promise<TransfersPage<Transfer>>;
  async fetchTransfers(
    list: "sent",
    params: TransfersQuery
  ): Promise<TransfersPage<TransferGroup>>;
  async fetchTransfers(
    list: "received" | "sent",
    params: TransfersQuery
  ): Promise<TransfersPage<Transfer | TransferGroup>>;
  async fetchTransfers(
    list: "received" | "sent",
    { page, unread }: TransfersQuery
  ): Promise<TransfersPage<Transfer | TransferGroup>> {
    const response = await this.axios.get<
      TransfersPage<Transfer | TransferGroup>
    >("/transfers", {
      params: { list, page, limit: 50, unread },
      authType: AuthType.AccessToken,
    });
    return response.data;
  }

  /**
   * Fetches all pages of a transfer list. `onPage` is called after each page
   * with the number of pages loaded and the page count.
   */
  async fetchAllTransfers(
    list: "received",
    query: AllTransfersQuery
  ): Promise<Transfer[]>;
  async fetchAllTransfers(
    list: "sent",
    query: AllTransfersQuery
  ): Promise<TransferGroup[]>;
  async fetchAllTransfers(
    list: "received" | "sent",
    { unread, onPage }: AllTransfersQuery
  ): Promise<(Transfer | TransferGroup)[]> {
    const transfers: (Transfer | TransferGroup)[] = [];
    for (let page = 0, hasMore = true; hasMore; page++) {
      const result = await this.fetchTransfers(list, { page, unread });
      transfers.push(...result.transfers);
      hasMore = result.hasMore;
      onPage?.(page + 1, Math.max(1, Math.ceil(result.total / result.limit)));
    }
    return transfers;
  }

  /** Streams a file of a transfer from its absolute download URL. */
  async streamTransferObject({
    object,
    onDownloadProgress,
  }: {
    object: TransferObject;
    onDownloadProgress?: (progressEvent: AxiosProgressEvent) => void;
  }): Promise<Readable> {
    const response = await this.axios.get<Readable>(object.url, {
      responseType: "stream",
      onDownloadProgress,
      authType: AuthType.AccessToken,
    });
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

interface TransfersQuery {
  page: number;
  /** Only transfers the recipient has not opened yet */
  unread?: boolean;
}

interface AllTransfersQuery {
  /** Only transfers the recipient has not opened yet */
  unread?: boolean;
  onPage?: (loaded: number, pages: number) => void;
}
