export type ProtectionLevel = "none" | "password" | "recipientAuthentication";

export type TransferType = "p2p" | "drop" | "mailbox" | "archive";

export type DestinationType = "to" | "cc" | "bcc";

export interface Environment {
  serverVersion: string;
  requiredProtectionLevel: ProtectionLevel;
  availableTtl: number[];
  defaultTtl: number;
}

export interface Recipient {
  email: string;
  destinationType: DestinationType;
}

export interface ReservationObject {
  clientId: string;
  name: string;
  size: number;
  intendedSize: number;
}

export interface Reservation {
  uid: string;
  type: TransferType;
  objects: ReservationObject[];
  subject?: string | null;
  message?: string | null;
  recipients?: Recipient[];
  deliveryNotification?: boolean;
  recipientNotification?: boolean;
  priority?: number;
  ttl?: number;
  protection?: ProtectionLevel;
  maxFiles: number;
  maxFileSizeMb: number;
  volumeLimitExceeded: boolean;
}

/**
 * The writable fields of a reservation. The server replaces all of them on
 * update, so send the whole reservation with the changes applied.
 */
export type ReservationUpdate = Omit<
  Reservation,
  | "uid"
  | "type"
  | "objects"
  | "maxFiles"
  | "maxFileSizeMb"
  | "volumeLimitExceeded"
> & { password?: string };

/**
 * A reservation together with its reservation-specific access token,
 * which authenticates all further requests on the reservation.
 */
export interface ReservationHandle {
  reservation: Reservation;
  token: string;
}

export interface CompactTransfer {
  uid: string;
  type: TransferType;
  /** Opens the transfer on the host of its organization */
  frontendUrl: string;
}

export interface CompactTransferList {
  transfers: CompactTransfer[];
}

export interface TransferObject {
  /** The object id */
  uid: string;
  name: string | null;
  contentLength: number;
  contentType: string;
  /** Absolute download URL on the storage host */
  url: string;
}

/** A transfer as one recipient got it, its `uid` is the v1 `recipientId`. */
export interface Transfer {
  uid: string;
  type: TransferType;
  senderAddress: string;
  recipientAddress: string;
  subject: string | null;
  uploadedAt: string;
  /** null as long as the recipient has not opened it */
  accessedAt: string | null;
  expiresAt: string | null;
  objects: TransferObject[];
}

export interface TransferRecipient {
  transferUid: string;
  recipientAddress: string;
  accessedAt: string | null;
}

/** A sent transfer with all its recipients. */
export interface TransferGroup {
  joinId: string;
  type: TransferType;
  subject: string | null;
  uploadedAt: string;
  recipients: TransferRecipient[];
  objects: TransferObject[];
}

export interface TransfersPage<T> {
  transfers: T[];
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
}
