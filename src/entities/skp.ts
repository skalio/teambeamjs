export interface AccessTokenResponse {
  token: string;
  adminunit?: Adminunit;
}

export interface Adminunit {
  idx: number;
  uid: string;
  customerName?: string;
  hostname: string;
}

export type RecipientType = "to" | "cc" | "bcc";

export interface TransferReceiver {
  name?: string;
  email: string;
  type: RecipientType;
}

export interface ReservationRequestFile {
  name: string;
  size: number;
  id: string;
}
