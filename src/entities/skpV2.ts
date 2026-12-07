export type ProtectionLevel = "none" | "password" | "recipientAuthentication";

export type TransferType = "p2p" | "drop" | "mailbox";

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
  ttl?: number;
  protection?: ProtectionLevel;
  maxFiles: number;
  maxFileSizeMb: number;
  volumeLimitExceeded: boolean;
}

export interface ReservationUpdate {
  protection?: ProtectionLevel;
  password?: string;
}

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
}

export interface CompactTransferList {
  transfers: CompactTransfer[];
}
