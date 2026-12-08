import Conf from "conf";
import fs from "fs";
import { UserActionRequiredError } from "../utils/errors.js";

export interface ConfigSchema {
  host: string;
  email: string;
  password: string;
  idToken: string;
  otp?: string;
}

export class ConfigService {
  private store = new Conf<ConfigSchema>({
    projectName: "teambeamjs",
    // holds the password and OTP secret, so only the owner may read it
    configFileMode: 0o600,
  });

  constructor() {
    restrictToOwner(this.store.path);
  }

  get<K extends keyof ConfigSchema>(key: K): ConfigSchema[K] | undefined {
    return this.store.get(key);
  }

  set(values: Partial<ConfigSchema>): void {
    this.store.set(values);
  }

  clear(): void {
    this.store.clear();
  }

  assertFullyConfigured(): void {
    // the password logs in again once the ID token expires
    const missing = ["host", "email", "password", "idToken"].filter(
      (key) => !this.get(key as keyof ConfigSchema)
    );
    if (missing.length > 0) {
      throw new UserActionRequiredError(
        "Incomplete config: please run 'teambeamjs init' first"
      );
    }
  }
}

export const config = new ConfigService();

// files saved by older versions are readable by everyone
function restrictToOwner(path: string): void {
  try {
    if ((fs.statSync(path).mode & 0o077) !== 0) {
      fs.chmodSync(path, 0o600);
    }
  } catch {
    // no config file yet, or a file system without Unix permissions
  }
}
