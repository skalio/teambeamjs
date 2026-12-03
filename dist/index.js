#!/usr/bin/env node

// src/cli/index.ts
import { Command as Command7 } from "@commander-js/extra-typings";

// src/services/config.ts
import Conf from "conf";
import fs from "fs";

// src/utils/errors.ts
import {
  InvalidArgumentError,
  InvalidOptionArgumentError
} from "@commander-js/extra-typings";
import colors3 from "ansi-colors";
import { isAxiosError } from "axios";

// src/utils/symbols.ts
import colors from "ansi-colors";
var symbols = {
  tick: "\u2714",
  info: "\u2139",
  warning: "\u26A0",
  cross: "\u2718",
  squareSmall: "\u25FB",
  squareSmallFilled: "\u25FC",
  circle: "\u25EF",
  circleFilled: "\u25C9",
  circleDotted: "\u25CC",
  circleDouble: "\u25CE",
  circleCircle: "\u24DE",
  circleCross: "\u24E7",
  circlePipe: "\u24BE",
  radioOn: "\u25C9",
  radioOff: "\u25EF",
  checkboxOn: "\u2612",
  checkboxOff: "\u2610",
  checkboxCircleOn: "\u24E7",
  checkboxCircleOff: "\u24BE",
  pointer: "\u276F",
  triangleUpOutline: "\u25B3",
  triangleLeft: "\u25C0",
  triangleRight: "\u25B6",
  triangleLeftOutlined: "\u25C1",
  triangleRightOutlined: "\u25B7",
  lozenge: "\u25C6",
  lozengeOutline: "\u25C7",
  hamburger: "\u2630",
  smiley: "\u32E1",
  mustache: "\u0DF4",
  star: "\u2605",
  play: "\u25B6",
  nodejs: "\u2B22",
  oneSeventh: "\u2150",
  oneNinth: "\u2151",
  oneTenth: "\u2152",
  fullHeightBar: "\u2502",
  frameStart: "\u250C",
  frameGap: "\u2502",
  frameEnd: "\u2514",
  stepActive: "\u25C7",
  stepDone: "\u25C6"
};
var coloredSymbols = {
  get tick() {
    return colors.green(symbols.tick);
  },
  get info() {
    return colors.blue(symbols.info);
  },
  get warning() {
    return colors.yellow(symbols.warning);
  },
  get cross() {
    return colors.red(symbols.cross);
  },
  get stepActive() {
    return colors.cyan(symbols.stepActive);
  },
  get stepDone() {
    return colors.green(symbols.stepDone);
  }
};

// src/utils/ui.ts
import colors2 from "ansi-colors";
import cliProgress from "cli-progress";
import os from "os";
import ora from "ora";
import { onExit } from "signal-exit";
function isInteractive() {
  return Boolean(process.stdin.isTTY && process.stderr.isTTY);
}
function configureColors() {
  colors2.enabled = Boolean(process.stderr.isTTY) && !process.env.NO_COLOR;
}
function status(message = "") {
  console.error(message);
}
function result(message) {
  console.log(message);
}
var frameOpen = false;
function doneSymbol() {
  return frameOpen ? coloredSymbols.stepDone : coloredSymbols.tick;
}
function done(message) {
  status(`${doneSymbol()} ${message}`);
}
function info(message) {
  status(`${coloredSymbols.info} ${message}`);
}
function startFrame(title) {
  status(`${symbols.frameStart} ${title}`);
  status(symbols.frameGap);
  frameOpen = true;
}
function endFrame(message = colors2.green("Done!")) {
  if (!frameOpen) return;
  frameOpen = false;
  status(symbols.frameGap);
  status(`${symbols.frameEnd} ${message}`);
}
function failFrame() {
  endFrame(colors2.red("Failed"));
}
function cancelFrame() {
  endFrame(colors2.yellow("Cancelled"));
}
onExit(
  (_code, signal) => {
    if (signal) cancelFrame();
  },
  { alwaysLast: true }
);
function endFrameWithResult({
  summary,
  results,
  display = results
}) {
  if (!process.stdout.isTTY) {
    endFrame();
    results.forEach(result);
    return;
  }
  frameOpen = false;
  status(symbols.frameGap);
  const closing = `${symbols.frameEnd} ${colors2.green(summary)}`;
  if (display.length === 1) {
    result(`${closing} ${display[0]}`);
  } else {
    result(closing);
    display.forEach((line) => result(`  ${line}`));
  }
}
function displayPath(filePath) {
  const home = os.homedir();
  return filePath.startsWith(home + "/") ? `~${filePath.slice(home.length)}` : filePath;
}
function createSpinner(text) {
  if (!process.stderr.isTTY) {
    return new PlainSpinner(text);
  }
  return new TerminalSpinner(
    ora({ text, color: colors2.enabled ? "cyan" : false })
  );
}
var TerminalSpinner = class {
  constructor(ora2) {
    this.ora = ora2;
  }
  start() {
    this.ora.start();
    return this;
  }
  set text(text) {
    this.ora.text = text;
  }
  succeed(text) {
    this.ora.stopAndPersist({ symbol: doneSymbol(), text });
  }
  fail(text) {
    this.ora.stopAndPersist({ symbol: coloredSymbols.cross, text });
  }
  info(text) {
    this.ora.stopAndPersist({ symbol: coloredSymbols.info, text });
  }
  stop() {
    this.ora.stop();
  }
};
var PlainSpinner = class {
  constructor(currentText) {
    this.currentText = currentText;
  }
  start() {
    status(`${symbols.stepActive} ${this.currentText}`);
    return this;
  }
  set text(text) {
    this.currentText = text;
  }
  succeed(text) {
    status(`${doneSymbol()} ${text ?? this.currentText}`);
  }
  fail(text) {
    status(`${coloredSymbols.cross} ${text ?? this.currentText}`);
  }
  info(text) {
    status(`${coloredSymbols.info} ${text}`);
  }
  stop() {
  }
};
function startProgress({
  label,
  total,
  unit = "%"
}) {
  if (!process.stderr.isTTY) {
    status(`${symbols.stepActive} ${label}...`);
    return { update: () => {
    }, stop: () => {
    } };
  }
  const value = unit === "%" ? "{percentage}%" : "{value}/{total}";
  const bar = new cliProgress.SingleBar(
    {
      stream: process.stderr,
      format: `{step} ${label} |${colors2.cyan("{bar}")}| ${value}`,
      hideCursor: true
    },
    cliProgress.Presets.rect
  );
  bar.start(total, 0, { step: coloredSymbols.stepActive });
  const removeExitHook = onExit(() => bar.stop());
  return {
    update: (current) => bar.update(current, {
      step: current >= total ? coloredSymbols.stepDone : coloredSymbols.stepActive
    }),
    stop: () => {
      removeExitHook();
      bar.stop();
    }
  };
}

// src/utils/errors.ts
var UserActionRequiredError = class extends Error {
};
function printError(err) {
  failFrame();
  const { prefix, message, details } = describeError(err);
  console.error(
    colors3.red.bold(`
${coloredSymbols.cross} ${prefix}:`),
    message
  );
  for (const detail of details) {
    console.error(colors3.red(`  \u2022 ${detail}`));
  }
}
function describeError(err) {
  if (err instanceof InvalidArgumentError) {
    return { prefix: "Invalid argument", message: err.message, details: [] };
  }
  if (err instanceof InvalidOptionArgumentError) {
    return { prefix: "Invalid option", message: err.message, details: [] };
  }
  if (isAxiosError(err)) {
    const apiError = err.response?.data?.error;
    if (apiError) {
      return {
        prefix: "API error",
        message: `${apiError.message} (code ${apiError.code})`,
        details: Array.isArray(apiError.details) ? apiError.details : []
      };
    }
    if (err.response) {
      return {
        prefix: "HTTP error",
        message: `Received ${err.response.status} response from server.`,
        details: []
      };
    }
    if (err.request) {
      return {
        prefix: "HTTP error",
        message: "No response received from server.",
        details: []
      };
    }
    return { prefix: "HTTP error", message: err.message, details: [] };
  }
  if (err instanceof UserActionRequiredError) {
    return { prefix: "Error", message: err.message, details: [] };
  }
  const message = err instanceof Error ? err.message : String(err);
  return { prefix: "Unexpected error", message, details: [] };
}

// src/services/config.ts
var ConfigService = class {
  constructor() {
    this.store = new Conf({
      projectName: "teambeamjs",
      // holds the password and OTP secret, so only the owner may read it
      configFileMode: 384
    });
    restrictToOwner(this.store.path);
  }
  get(key) {
    return this.store.get(key);
  }
  set(values) {
    this.store.set(values);
  }
  clear() {
    this.store.clear();
  }
  assertFullyConfigured() {
    const missing = ["host", "email", "idToken"].filter(
      (key) => !this.get(key)
    );
    if (missing.length > 0) {
      throw new UserActionRequiredError(
        "Incomplete config: please run 'teambeamjs init' first"
      );
    }
  }
};
var config = new ConfigService();
function restrictToOwner(path6) {
  try {
    if ((fs.statSync(path6).mode & 63) !== 0) {
      fs.chmodSync(path6, 384);
    }
  } catch {
  }
}

// src/cli/commands/copy.ts
import { Command } from "@commander-js/extra-typings";

// src/services/apiSkp.ts
import axios3 from "axios";

// src/core/constants.ts
var constants = {
  initialChunkSize: 1e3 * 1e3 * 50,
  // 50MB
  maxChunkSize: 500 * 1e3 * 1e3,
  // 500 MB
  idealChunkUploadDuration: 60,
  // 60 seconds
  maxUploadRetries: 10,
  maxDelayBetweenRetriesSec: 20,
  // 20 seconds
  tempDirName: "teambeamjs",
  basePathSkalioId: "/api/id/v3",
  basePathSkp: "/api/skp/v1",
  basePathSkpV2: "/api/skp/v2",
  defaultHost: "https://account.teambeam.de"
};

// src/services/auth/authManager.ts
import { isAxiosError as isAxiosError2 } from "axios";

// src/utils/jwt.ts
function jwtDecode(token) {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid JWT format");
  }
  const payload = parts[1];
  const jsonStr = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
  return JSON.parse(jsonStr);
}
function determineToken(decodedJwt) {
  if ("scope" in decodedJwt !== true) return;
  const token = decodedJwt;
  switch (token.scope) {
    case "uidtoken":
    case "preflight":
    case "park":
      return token;
    case "idtoken":
      return token;
    case "mfa":
      return token;
    case "access": {
      const accessToken = token;
      switch (accessToken.aud) {
        case "http://skalio.com/id":
          return accessToken;
        case "http://skalio.com/skp":
          return accessToken;
        default:
          return;
      }
    }
    default: {
      const exhaustiveCheck = token.scope;
      throw new Error(
        `Unhandled case over token scope switch: ${exhaustiveCheck}`
      );
    }
  }
}
function isJwtExpired(token, now = Date.now()) {
  if (!token) return true;
  try {
    const { exp } = jwtDecode(token);
    return exp !== void 0 && exp * 1e3 <= now;
  } catch {
    return true;
  }
}

// src/services/auth/authManager.ts
var AuthManager = class {
  constructor(getIdToken, tokenApiClient, renewIdToken) {
    this.getIdToken = getIdToken;
    this.tokenApiClient = tokenApiClient;
    this.renewIdToken = renewIdToken;
    this.accessToken = null;
  }
  /**
   * Returns an access token, fetching a new one if none is cached in-memory.
   *
   * @returns An access token (either cached or freshly fetched)
   */
  async getAccessToken() {
    if (this.accessToken) {
      return this.accessToken;
    }
    if (this.renewIdToken && isJwtExpired(this.getIdToken())) {
      await this.renewIdToken();
    }
    try {
      this.accessToken = await this.fetchAccessToken();
    } catch (error) {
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
  async fetchAccessToken() {
    const idToken = this.getIdToken();
    if (!idToken) throw new Error("No ID token available");
    return await this.tokenApiClient.fetchAccessToken(idToken);
  }
};
function isUnauthorized(error) {
  return isAxiosError2(error) && error.response?.status === 401;
}

// src/services/auth/authRetryInterceptor.ts
import axios from "axios";
function createAuthRetryInterceptor(authManager) {
  return async (error) => {
    const config2 = error.config;
    if (error.response?.status === 401 && config2.authType === "access_token" /* AccessToken */ && !config2._isRetry) {
      config2._isRetry = true;
      authManager.clearAccessToken();
      try {
        const newToken = await authManager.getAccessToken();
        config2.headers = {
          ...config2.headers,
          Authorization: `Bearer ${newToken}`
        };
        return axios(config2);
      } catch {
      }
    }
    return Promise.reject(error);
  };
}

// src/services/auth/authTokenInjector.ts
function createAuthTokenInjectorInterceptor(authManager, getIdToken) {
  return async (config2) => {
    const req = config2;
    switch (req.authType) {
      case "id_token" /* IdToken */: {
        const idToken = getIdToken();
        if (!idToken) throw new Error("No ID token available");
        req.headers = {
          ...req.headers,
          Authorization: `Bearer ${idToken}`
        };
        break;
      }
      case "access_token" /* AccessToken */: {
        const accessToken = await authManager.getAccessToken();
        req.headers = {
          ...req.headers,
          Authorization: `Bearer ${accessToken}`
        };
        break;
      }
    }
    return req;
  };
}

// src/services/apiSkalioId.ts
import axios2, { isAxiosError as isAxiosError3 } from "axios";

// src/utils/totp.ts
import { authenticator } from "otplib";
function generateTotpCode(secret) {
  return authenticator.generate(secret);
}

// src/services/apiSkalioId.ts
function createSkalioIdApi(config2, overrideHost) {
  return new SkalioIdApi(
    overrideHost ?? config2.get("host"),
    () => config2.get("idToken"),
    overrideHost ? void 0 : () => loginAgain(config2)
  );
}
var renewal;
function loginAgain(config2) {
  renewal ??= login(config2).finally(() => renewal = void 0);
  return renewal;
}
async function login(config2) {
  const host = config2.get("host");
  const email = config2.get("email");
  const password = config2.get("password");
  const otp = config2.get("otp");
  if (!host || !email || !password) {
    throw new Error(
      "Your login has expired, run 'teambeamjs init' to log in again"
    );
  }
  const api = new SkalioIdApi(host, () => void 0);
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
    config2.set({ idToken: token });
  } catch (error) {
    if (isAxiosError3(error) && (!error.response || error.response.status >= 500)) {
      throw error;
    }
    const reason = isAxiosError3(error) ? error.response?.data?.error?.message ?? error.message : error.message;
    throw new UserActionRequiredError(
      `Your login has expired and logging in again failed (${reason}), run 'teambeamjs init' to log in again`
    );
  }
}
var SkalioIdApi = class {
  constructor(host, getIdToken, renewIdToken) {
    const baseURL = `${host}${constants.basePathSkalioId}`;
    const tokenClient = new SkalioIdTokenClient(baseURL, getIdToken);
    const authManager = new AuthManager(getIdToken, tokenClient, renewIdToken);
    this.axios = axios2.create({
      baseURL,
      headers: { "Content-Type": "application/json" }
    });
    this.axios.interceptors.request.use(
      createAuthTokenInjectorInterceptor(authManager, getIdToken)
    );
    this.axios.interceptors.response.use(
      void 0,
      createAuthRetryInterceptor(authManager)
    );
  }
  async fetchEnvironment() {
    const response = await this.axios.get("/environment", {
      authType: "none" /* None */
    });
    return response.data;
  }
  async doesAccountExist(emailAddress) {
    const response = await this.axios.post(
      "/auth/exists",
      { address: emailAddress },
      {
        validateStatus: (status2) => status2 >= 200 && status2 < 300 || status2 === 404,
        authType: "none" /* None */
      }
    );
    return response.status === 200;
  }
  async login(input) {
    const requestData = {
      ...input,
      type: "bcrypt"
    };
    const response = await this.axios.post(
      "/auth/login",
      requestData,
      { authType: "none" /* None */ }
    );
    return response.data;
  }
  async provideTotpCode(input, mfaToken) {
    const requestData = {
      ...input,
      type: "totp"
    };
    const response = await this.axios.post(
      "/auth/login",
      requestData,
      {
        headers: { Authorization: `Bearer ${mfaToken}` },
        authType: "none" /* None */
      }
    );
    return response.data;
  }
  async fetchAllEmails() {
    const response = await this.axios.get(
      "/profile/emails",
      {
        authType: "access_token" /* AccessToken */
      }
    );
    return response.data.emails;
  }
};
var SkalioIdTokenClient = class {
  constructor(baseUrl, getIdToken) {
    this.baseUrl = baseUrl;
    this.getIdToken = getIdToken;
  }
  async fetchAccessToken() {
    const response = await axios2.post(
      `${this.baseUrl}/auth/access`,
      void 0,
      {
        headers: {
          Authorization: `Bearer ${this.getIdToken()}`
        }
      }
    );
    return response.data.token;
  }
};

// src/services/apiSkp.ts
function createSkpApi(config2, overrideHost) {
  return new SkpApi(
    overrideHost ?? config2.get("host"),
    () => config2.get("idToken"),
    overrideHost ? void 0 : () => loginAgain(config2)
  );
}
var SkpApi = class {
  constructor(host, getIdToken, renewIdToken) {
    const baseURL = `${host}${constants.basePathSkp}`;
    const tokenClient = new SkpTokenClient(`${host}${constants.basePathSkpV2}`);
    const authManager = new AuthManager(getIdToken, tokenClient, renewIdToken);
    this.axios = axios3.create({ baseURL });
    this.axios.interceptors.request.use(
      createAuthTokenInjectorInterceptor(authManager, getIdToken)
    );
    this.axios.interceptors.response.use(
      void 0,
      createAuthRetryInterceptor(authManager)
    );
  }
  async copyTransferToArchive({
    recipientId,
    folderIdx
  }) {
    await this.axios.post(
      `transfers/${recipientId}/copy`,
      { idx: folderIdx },
      { authType: "access_token" /* AccessToken */ }
    );
  }
};
var SkpTokenClient = class {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
  }
  async fetchAccessToken(idToken) {
    const response = await axios3.post(
      `${this.baseUrl}/auth/access`,
      void 0,
      {
        headers: {
          Authorization: `Bearer ${idToken}`
        }
      }
    );
    return response.data.token;
  }
};

// src/services/apiSkpV2.ts
import axios4 from "axios";
function createSkpApiV2(config2, overrideHost) {
  return new SkpApiV2(
    overrideHost ?? config2.get("host"),
    () => config2.get("idToken"),
    overrideHost ? void 0 : () => loginAgain(config2)
  );
}
var SkpApiV2 = class {
  constructor(host, getIdToken, renewIdToken) {
    const baseURL = `${host}${constants.basePathSkpV2}`;
    const tokenClient = new SkpTokenClient(baseURL);
    const authManager = new AuthManager(getIdToken, tokenClient, renewIdToken);
    this.axios = axios4.create({ baseURL });
    this.axios.interceptors.request.use(
      createAuthTokenInjectorInterceptor(authManager, getIdToken)
    );
    this.axios.interceptors.response.use(
      void 0,
      createAuthRetryInterceptor(authManager)
    );
  }
  async fetchEnvironment() {
    const response = await this.axios.get("/environment", {
      authType: "none" /* None */
    });
    return response.data;
  }
  async createDropReservation() {
    return await this.createReservation("/drop");
  }
  async createP2pReservation() {
    return await this.createReservation("/reservations");
  }
  async createReservation(path6) {
    const response = await this.axios.post(path6, void 0, {
      authType: "access_token" /* AccessToken */
    });
    return {
      reservation: response.data,
      token: extractBearerToken(response.headers["authorization"])
    };
  }
  /**
   * Changes the given fields of a reservation and keeps the others. The
   * server replaces all writable fields, so the current ones are sent along.
   */
  async updateReservation({ reservation, token }, changes) {
    const {
      subject,
      message,
      recipients,
      deliveryNotification,
      recipientNotification,
      priority,
      ttl,
      protection
    } = reservation;
    const update = {
      subject,
      message,
      recipients,
      deliveryNotification,
      recipientNotification,
      priority,
      ttl,
      protection,
      ...changes
    };
    const response = await this.axios.put(
      `/reservations/${reservation.uid}`,
      update,
      { headers: bearer(token) }
    );
    return response.data;
  }
  /**
   * Fetches a single transfer. Marks it as read unless the user sent it.
   */
  async fetchTransfer(uid) {
    const response = await this.axios.get(`/transfers/${uid}`, {
      authType: "access_token" /* AccessToken */
    });
    return response.data;
  }
  async fetchTransfers(list, { page, unread }) {
    const response = await this.axios.get("/transfers", {
      params: { list, page, limit: 50, unread },
      authType: "access_token" /* AccessToken */
    });
    return response.data;
  }
  async fetchAllTransfers(list, { unread, onPage }) {
    const transfers = [];
    for (let page = 0, hasMore = true; hasMore; page++) {
      const result2 = await this.fetchTransfers(list, { page, unread });
      transfers.push(...result2.transfers);
      hasMore = result2.hasMore;
      onPage?.(page + 1, Math.max(1, Math.ceil(result2.total / result2.limit)));
    }
    return transfers;
  }
  /** Streams a file of a transfer from its absolute download URL. */
  async streamTransferObject({
    object,
    onDownloadProgress
  }) {
    const response = await this.axios.get(object.url, {
      responseType: "stream",
      onDownloadProgress,
      authType: "access_token" /* AccessToken */
    });
    return response.data;
  }
  async confirmReservation({
    reservation,
    token
  }) {
    const response = await this.axios.post(
      `/reservations/${reservation.uid}/confirm`,
      void 0,
      { headers: bearer(token) }
    );
    return response.data;
  }
  async cancelReservation({
    reservation,
    token
  }) {
    await this.axios.delete(`/reservations/${reservation.uid}`, {
      headers: bearer(token)
    });
  }
  async uploadFileChunk({
    handle,
    clientId,
    formData,
    startByte,
    endByte,
    totalBytes,
    onUploadProgress
  }) {
    await this.axios.post(
      `/reservations/${handle.reservation.uid}/files/${encodeURIComponent(clientId)}`,
      formData,
      {
        headers: {
          ...bearer(handle.token),
          "Content-Range": `bytes ${startByte}-${endByte - 1}/${totalBytes}`
        },
        onUploadProgress
      }
    );
  }
  /**
   * Returns how many bytes of the file the server has received so far.
   */
  async fetchUploadedFileSize({
    handle,
    clientId
  }) {
    const response = await this.axios.head(
      `/reservations/${handle.reservation.uid}/files/${encodeURIComponent(clientId)}`,
      { headers: bearer(handle.token) }
    );
    return Number(response.headers["content-length"] ?? "0");
  }
};
function bearer(token) {
  return { Authorization: `Bearer ${token}` };
}
function extractBearerToken(header) {
  const match = typeof header === "string" && header.match(/^Bearer\s+(.+)$/);
  if (!match) {
    throw new Error("Server did not return a reservation token");
  }
  return match[1];
}

// src/utils/options.ts
import { InvalidOptionArgumentError as InvalidOptionArgumentError2 } from "@commander-js/extra-typings";
function parsePositiveInteger(value) {
  if (!/^\d+$/.test(value.trim()) || Number(value) < 1) {
    throw new InvalidOptionArgumentError2(
      "Must be a whole number of at least 1."
    );
  }
  return Number(value);
}

// src/utils/delay.ts
async function delay(seconds) {
  await new Promise((resolve2) => setTimeout(resolve2, seconds * 1e3));
}

// src/utils/output.ts
import colors4 from "ansi-colors";
function logTime() {
  const now = /* @__PURE__ */ new Date();
  const time = now.toLocaleTimeString("en-GB", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });
  status(colors4.dim(`[${time}]`));
}

// src/utils/runner.ts
async function runWithOptionalInterval(interval, fn) {
  if (interval === void 0) {
    return await fn();
  }
  while (true) {
    logTime();
    try {
      await fn();
    } catch (error) {
      if (error instanceof UserActionRequiredError) throw error;
      printError(error);
      console.error();
    }
    const spinner = createSpinner(`Next run in ${interval}s...`).start();
    await delay(interval);
    spinner.stop();
  }
}

// src/cli/commands/copy.ts
function buildCopyCommand(config2) {
  return new Command("copy").description("Copy transfers from your inbox to an archive folder").requiredOption(
    "-f, --folder <folderIdx>",
    "Archive folder ID where to copy the transfer into",
    parsePositiveInteger
  ).option(
    "-i, --interval <interval>",
    "Run in loop, with delay of <interval> seconds between checks",
    parsePositiveInteger
  ).action(async (options) => {
    config2.assertFullyConfigured();
    const apiSkp = createSkpApi(config2);
    const apiSkpV2 = createSkpApiV2(config2);
    const { folder: folderIdx, interval } = options;
    await runWithOptionalInterval(interval, async () => {
      const spinner = createSpinner("Fetching transfers...").start();
      let transfers;
      try {
        transfers = await apiSkpV2.fetchAllTransfers("received", {
          unread: true,
          onPage: (loaded, pages) => spinner.text = `Fetching transfers (page ${loaded}/${pages})...`
        });
      } catch (error) {
        spinner.fail();
        throw error;
      }
      if (transfers.length === 0) {
        spinner.info("No new transfers found");
        return;
      }
      const count = `${transfers.length} transfer${transfers.length > 1 ? "s" : ""}`;
      spinner.succeed(`Found ${count} to copy`);
      status();
      startFrame(`Copy into archive folder ${folderIdx}`);
      const progress = startProgress({
        label: "Copying",
        total: transfers.length,
        unit: "count"
      });
      try {
        for (const [index, transfer] of transfers.entries()) {
          await apiSkp.copyTransferToArchive({
            recipientId: transfer.uid,
            folderIdx
          });
          progress.update(index + 1);
        }
      } finally {
        progress.stop();
      }
      endFrame();
    });
  });
}

// src/cli/commands/debug.ts
import { Command as Command2 } from "@commander-js/extra-typings";
import colors5 from "ansi-colors";
import fs2 from "fs-extra";
import open from "open";

// src/utils/tmpDir.ts
import * as os2 from "os";
import * as path from "path";
function getTmpDir() {
  return path.join(os2.tmpdir(), constants.tempDirName);
}

// src/cli/commands/debug.ts
function addDebugCommands(program2) {
  const tmpDir = getTmpDir();
  const tmpBase = new Command2("tmpdir").aliases(["tmp", "tempdir", "temp"]);
  tmpBase.command("open").description("Open the directory for temporary files created by teambeamjs").action(async () => {
    open(tmpDir);
  });
  tmpBase.command("clean").description("Remove all leftover temporary files").action(async () => {
    const files = await fs2.pathExists(tmpDir) ? await fs2.readdir(tmpDir) : [];
    if (files.length === 0) {
      info(`No temporary files in ${tmpDir}`);
      return;
    }
    startFrame(`Temporary files in ${tmpDir}`);
    const spinner = createSpinner(
      `Removing ${files.length} temporary file(s)...`
    );
    spinner.start();
    for (const file of files) {
      await fs2.remove(`${tmpDir}/${file}`);
    }
    spinner.succeed(`Removed ${files.length} temporary file(s)`);
    endFrame();
  });
  const l = Buffer.from("dGVhbWJlYW1qcw==", "base64").toString();
  const z4 = String.fromCharCode;
  const bw = 26;
  const t = z4(9556) + "\u2550".repeat(bw) + z4(9559);
  const s = z4(9553);
  const b = z4(9562) + "\u2550".repeat(bw) + z4(9565);
  const ll = (s2) => "         " + s2;
  const p = " ".repeat(bw);
  const m = s + p + s;
  const d = z4(9617);
  const dd = d + d;
  const sp = " ";
  const pad5 = " ".repeat(5);
  const c = s + pad5 + dd + sp + l + sp + dd + pad5 + s;
  const bx = [t, m, c, m, b].map(ll);
  const cfns = [
    colors5.redBright,
    colors5.yellowBright,
    colors5.greenBright,
    colors5.cyanBright,
    colors5.blueBright,
    colors5.magentaBright
  ].map((c2) => c2.bold);
  const cmd = String.fromCharCode(112, 97, 114, 116, 121);
  const fun = new Command2(cmd).action(() => {
    let i = 0;
    process.stdout.write("\x1B[?25l");
    process.stdout.write("\x1B[0;0H\x1B[0J");
    const interval = setInterval(() => {
      const colorFn = cfns[i % cfns.length];
      process.stdout.write("\x1B[0;0H");
      console.log("\n");
      for (const line of bx) {
        console.log("   " + colorFn(line));
      }
      i++;
    }, 100);
    setTimeout(() => {
      clearInterval(interval);
      process.stdout.write("\x1B[0;0H\x1B[0J");
      process.stdout.write("\x1B[?25h");
      process.exit(0);
    }, 8e3);
  });
  const configBase = new Command2("config").description("Inspect or open the config used by teambeamjs").action(() => {
    const store = config["store"];
    const path6 = store.path;
    console.log(colors5.cyanBright.bold("teambeamjs Config Overview\n"));
    console.log(colors5.gray("Config file location:"));
    console.log(`  ${path6}
`);
    const conf = store.store;
    if (!conf || Object.keys(conf).length === 0) {
      console.log(
        coloredSymbols.warning + colors5.yellow(" No config found or config is empty.\n")
      );
    } else {
      console.log(colors5.cyanBright("Current Config:"));
      console.log(JSON.stringify(hideSecrets(conf), null, 2), "\n");
      if (conf.idToken) {
        try {
          const decoded = jwtDecode(conf.idToken);
          console.log(colors5.cyanBright("Decoded ID Token Claims:"));
          console.log(JSON.stringify(decoded, null, 2), "\n");
        } catch {
          console.log(colors5.red("Failed to decode ID token."));
        }
      }
    }
    try {
      config.assertFullyConfigured();
      console.log(coloredSymbols.tick + colors5.green(" Config is valid."));
    } catch (e) {
      console.log(
        coloredSymbols.warning + colors5.red(` Config is invalid: ${e.message}`)
      );
    }
  });
  configBase.command("open").description("Open the config file in the default editor").action(() => {
    const path6 = config["store"].path;
    if (path6) {
      open(path6);
    } else {
      console.log(`${coloredSymbols.info} No config file found.`);
    }
  });
  configBase.command("clear").aliases(["clean", "delete"]).description("Remove all saved config values").action(() => {
    config.clear();
    console.log(
      coloredSymbols.tick + colors5.green(" Cleared all saved config values.")
    );
  });
  [tmpBase, fun, configBase].forEach(
    (cmd2) => program2.addCommand(cmd2, { hidden: true })
  );
}
var secretKeys = ["password", "otp", "idToken"];
function hideSecrets(values) {
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => [
      key,
      secretKeys.includes(key) && value ? "(hidden)" : value
    ])
  );
}

// src/cli/commands/drop.ts
import { Command as Command3 } from "@commander-js/extra-typings";

// src/cli/sendTransfer.ts
import { InvalidOptionArgumentError as InvalidOptionArgumentError4 } from "@commander-js/extra-typings";
import fs6 from "fs-extra";

// src/services/reservationUploadV2.ts
import axios5 from "axios";
import FormData from "form-data";
import fs3 from "fs";
var ReservationUploadV2Service = class {
  constructor(skpApi) {
    this.skpApi = skpApi;
  }
  async uploadFiles({
    handle,
    files,
    onProgress
  }) {
    const totalSize = files.reduce((acc, file) => acc + file.size, 0);
    let completedSize = 0;
    let chunkSize = constants.initialChunkSize;
    onProgress(0);
    for (const file of files) {
      chunkSize = await this.uploadFile({
        handle,
        file,
        chunkSize,
        onBytes: (bytes) => {
          const percent = Math.floor((completedSize + bytes) / totalSize * 100);
          onProgress(Math.min(percent, 100));
        }
      });
      completedSize += file.size;
    }
  }
  /**
   * @returns The chunk size to continue with for the next file
   */
  async uploadFile({
    handle,
    file,
    chunkSize,
    onBytes
  }) {
    let startByte = 0;
    let retryCount = 0;
    while (startByte < file.size) {
      const endByte = Math.min(startByte + chunkSize, file.size);
      const chunkStartTime = Date.now();
      try {
        await this.skpApi.uploadFileChunk({
          handle,
          clientId: file.clientId,
          formData: createFormData(file, startByte, endByte),
          startByte,
          endByte,
          totalBytes: file.size,
          onUploadProgress: (event) => onBytes(startByte + event.loaded)
        });
      } catch (error) {
        if (!isRetryable(error) || retryCount >= constants.maxUploadRetries) {
          throw error;
        }
        retryCount++;
        await delay(
          Math.min(2 ** retryCount, constants.maxDelayBetweenRetriesSec)
        );
        startByte = await this.fetchResumeOffset(handle, file);
        continue;
      }
      retryCount = 0;
      startByte = endByte;
      onBytes(startByte);
      chunkSize = calculateNewChunkSize(
        (Date.now() - chunkStartTime) / 1e3,
        chunkSize
      );
    }
    return chunkSize;
  }
  async fetchResumeOffset(handle, file) {
    try {
      return await this.skpApi.fetchUploadedFileSize({
        handle,
        clientId: file.clientId
      });
    } catch (error) {
      if (axios5.isAxiosError(error) && error.response?.status === 404) {
        return 0;
      }
      throw error;
    }
  }
};
function createFormData(file, startByte, endByte) {
  const stream = fs3.createReadStream(file.filePath, {
    start: startByte,
    end: endByte - 1
    // `end` is inclusive
  });
  const formData = new FormData();
  const partHeader = `--${formData.getBoundary()}\r
Content-Disposition: ${contentDisposition(file.name)}\r
Content-Type: application/octet-stream\r
\r
`;
  formData.append("file", stream, {
    knownLength: endByte - startByte,
    header: partHeader
  });
  return formData;
}
function contentDisposition(filename) {
  const asciiFallback = filename.replace(/[^\x20-\x7e]|["\\]/g, "_");
  const encoded = encodeURIComponent(filename).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return `form-data; name="file"; filename="${asciiFallback}"; filename*=utf-8''${encoded}`;
}
function isRetryable(error) {
  if (!axios5.isAxiosError(error)) return false;
  if (!error.response) return true;
  const status2 = error.response.status;
  if (status2 < 400 || status2 >= 500) return true;
  return [408, 416, 429].includes(status2);
}
function calculateNewChunkSize(durationSec, currentSize) {
  const factor = constants.idealChunkUploadDuration / Math.max(durationSec, 1);
  const newSize = Math.round(currentSize * factor);
  return Math.min(newSize, constants.maxChunkSize);
}

// src/services/zip.ts
import { ZipArchive } from "archiver";
import { createWriteStream } from "fs";
import * as fs4 from "fs-extra";
import * as path2 from "path";
var ZipService = class {
  constructor(overrideTmpDir) {
    this.tmpDir = overrideTmpDir ?? getTmpDir();
  }
  /**
   * Zips the contents of the given directory and stores the archive
   * in the temp/teambeamjs directory with a unique name.
   * @param dirPath Path to the directory to zip
   * @returns The full path to the created zip file
   */
  async zipDirectory(dirPath) {
    await fs4.ensureDir(this.tmpDir);
    const dirName = path2.basename(dirPath);
    let zipPath = path2.join(this.tmpDir, `${dirName}.zip`);
    let counter = 1;
    while (await fs4.pathExists(zipPath)) {
      zipPath = path2.join(this.tmpDir, `${dirName}_${counter++}.zip`);
    }
    try {
      await this.createZip(dirPath, zipPath);
      return zipPath;
    } catch (error) {
      await fs4.remove(zipPath).catch(() => {
      });
      throw new Error(`Failed to create zip: ${error.message}`);
    }
  }
  async createZip(sourceDir, outPath) {
    return new Promise((resolve2, reject) => {
      const output = createWriteStream(outPath);
      const archive = new ZipArchive({ zlib: { level: 0 } });
      output.on("close", () => resolve2());
      output.on("error", (err) => reject(err));
      archive.on("error", (err) => reject(err));
      archive.pipe(output);
      archive.directory(sourceDir, false);
      archive.finalize();
    });
  }
};

// src/utils/files.ts
import { InvalidArgumentError as InvalidArgumentError2 } from "@commander-js/extra-typings";
import fs5 from "fs-extra";
import path3 from "path";
function checkFiles(filePaths) {
  for (const filePath of filePaths) {
    if (!fs5.existsSync(filePath)) {
      throw new InvalidArgumentError2(
        `Provided file does not exist: '${filePath}'`
      );
    }
    const stat = fs5.statSync(filePath);
    if (!stat.isDirectory() && !stat.isFile()) {
      throw new InvalidArgumentError2(
        `Unsupported file type found for '${filePath}'`
      );
    }
    if (stat.isFile() && stat.size === 0) {
      throw new InvalidArgumentError2(
        `Empty files cannot be uploaded: '${filePath}'`
      );
    }
  }
}
async function prepareFiles(filePaths, zipService) {
  const localFiles = [];
  const temporaryFiles = [];
  const reservationFiles = [];
  for (const [i, filePath] of filePaths.entries()) {
    const stat = fs5.statSync(filePath);
    if (stat.isDirectory()) {
      const spinner = createSpinner(
        `Creating zip file for '${filePath}'...`
      ).start();
      const zipPath = await zipService.zipDirectory(filePath).catch((error) => {
        spinner.fail();
        throw error;
      });
      spinner.succeed(`Created zip file for '${filePath}'`);
      const zipStat = fs5.statSync(zipPath);
      localFiles.push(zipPath);
      temporaryFiles.push(zipPath);
      reservationFiles.push({
        name: path3.basename(zipPath),
        size: zipStat.size,
        id: `${i}`
      });
      continue;
    }
    localFiles.push(filePath);
    reservationFiles.push({
      name: path3.basename(filePath),
      size: stat.size,
      id: `${i}`
    });
  }
  return { localFiles, temporaryFiles, reservationFiles };
}

// src/utils/input.ts
import { InvalidOptionArgumentError as InvalidOptionArgumentError3 } from "@commander-js/extra-typings";
import colors6 from "ansi-colors";
import inquirer from "inquirer";
import { z } from "zod";

// src/utils/entities.ts
var mapRecipients = (type, list) => list?.map((email) => ({ email, type })) || [];

// src/utils/input.ts
var prompt = inquirer.createPromptModule({ output: process.stderr });
async function getOrPromptInput({
  key,
  message,
  flagValue,
  defaultValue,
  validate
}) {
  if (flagValue !== void 0) {
    if (validate) {
      const result2 = await validate(flagValue);
      if (result2 !== true) {
        throw new Error(`Invalid value for --${key}: ${result2}`);
      }
    }
    return flagValue;
  }
  if (!isInteractive()) {
    return await useDefaultOrFail({ key, defaultValue, validate });
  }
  const { value } = await prompt([
    {
      type: "input",
      name: "value",
      message,
      default: defaultValue,
      validate
    }
  ]);
  return value;
}
async function useDefaultOrFail({
  key,
  defaultValue,
  validate
}) {
  if (defaultValue === void 0) {
    throw new InvalidOptionArgumentError3(
      `Missing --${key}, and there is no terminal to ask for it`
    );
  }
  if (validate) {
    const result2 = await validate(defaultValue);
    if (result2 !== true) {
      throw new InvalidOptionArgumentError3(
        `Invalid value for --${key}: ${result2}`
      );
    }
  }
  return defaultValue;
}
async function getOrPromptSecret({
  key,
  message,
  flagValue,
  defaultValue,
  validate
}) {
  if (flagValue !== void 0) {
    if (validate) {
      const result2 = await validate(flagValue);
      if (result2 !== true) {
        throw new Error(`Invalid value for --${key}: ${result2}`);
      }
    }
    return flagValue;
  }
  if (!isInteractive()) {
    return await useDefaultOrFail({ key, defaultValue, validate });
  }
  if (defaultValue) {
    const { overwrite } = await prompt([
      {
        type: "confirm",
        name: "overwrite",
        message: `Existing ${key} '${"*".repeat(defaultValue.length)}' found. Overwrite?`,
        default: false
      }
    ]);
    if (!overwrite) {
      if (validate) {
        const spinner = createSpinner(
          `${message} ${colors6.cyan("*".repeat(defaultValue.length))}`
        );
        spinner.start();
        const result2 = await validate(defaultValue);
        if (result2 !== true) {
          spinner.fail();
          throw new Error(`Invalid value for --${key}: ${result2}`);
        } else {
          spinner.succeed();
        }
      }
      return defaultValue;
    }
  }
  const { value } = await prompt([
    {
      type: "password",
      name: "value",
      message,
      default: defaultValue,
      mask: true,
      validate
    }
  ]);
  return value;
}
async function getOrPromptEditor({
  key,
  message,
  flagValue,
  defaultValue,
  validate
}) {
  if (flagValue !== void 0) {
    if (validate) {
      const result2 = await validate(flagValue);
      if (result2 !== true) {
        throw new Error(`Invalid value for --${key}: ${result2}`);
      }
    }
    return flagValue;
  }
  if (!isInteractive()) {
    return defaultValue ?? "";
  }
  const { value } = await prompt([
    {
      type: "editor",
      name: "value",
      message,
      default: defaultValue,
      waitForUseInput: true,
      validate
    }
  ]);
  return value;
}
async function promptRecipients() {
  if (!isInteractive()) {
    throw new InvalidOptionArgumentError3(
      "No recipients given and no terminal to ask for them, pass them with --to, --cc or --bcc"
    );
  }
  const recipients = [];
  while (recipients.length == 0) {
    for (const type of ["to", "cc", "bcc"]) {
      const emails = await promptRecipientsOfType(type);
      recipients.push(...mapRecipients(type, emails));
    }
    if (recipients.length == 0)
      console.error("Please provide at least one recipient");
  }
  return recipients;
}
async function promptRecipientsOfType(type) {
  const { addRecipients } = await prompt([
    {
      type: "confirm",
      name: "addRecipients",
      message: `Add recipients of type '${type}'?`,
      default: false
    }
  ]);
  if (!addRecipients) {
    return [];
  }
  const recipients = [];
  while (true) {
    const { email } = await prompt([
      {
        type: "input",
        name: "email",
        message: `Add recipient (${type}):`,
        validate: (input) => {
          if (input.length == 0) return "Please enter an email address";
          if (z.string().email().safeParse(input).error)
            return "Please enter a valid email address";
          return true;
        }
      }
    ]);
    recipients.push(email);
    const { addMore } = await prompt([
      {
        type: "confirm",
        name: "addMore",
        message: `Transfer has ${recipients.length} recipient${recipients.length === 1 ? "" : "s"} of type '${type}'. Add more?`,
        default: false
      }
    ]);
    if (!addMore) {
      console.error(
        `Added ${recipients.length} '${type}' recipients:`,
        recipients.reduce((prev, curr) => prev + ", " + curr),
        ""
      );
      return recipients;
    }
  }
}
async function getOrPromptTtl({
  flagValue,
  defaultValue,
  values
}) {
  if (flagValue !== void 0) {
    const schema = z.union([
      z.number().refine((num) => values.includes(num), {
        message: `TTL value must be one of the allowed TTL values: ${values.join(", ")}.`
      }),
      z.undefined()
    ]);
    const result2 = schema.safeParse(flagValue);
    if (result2.error) {
      throw Error(result2.error.issues[0].message);
    } else {
      return flagValue;
    }
  } else if (!isInteractive()) {
    return defaultValue;
  } else {
    const input = (await prompt([
      {
        type: "list",
        name: "ttl",
        message: `TTL:`,
        choices: values.slice().sort((a, b) => a - b).map((ttl) => ({
          name: `${ttl} day${ttl > 1 ? "s" : ""}`,
          value: ttl
        })),
        default: values.indexOf(defaultValue)
      }
    ])).ttl;
    return input;
  }
}

// src/cli/sendTransfer.ts
async function sendTransfer({
  apiSkpV2,
  paths,
  createReservation,
  collectDetails,
  frameTitle
}) {
  checkFiles(paths);
  const details = await collectDetails();
  status();
  startFrame(frameTitle(details));
  let temporaryFiles = [];
  let handle;
  let progress;
  let confirmed = false;
  const cleanup = async () => {
    if (handle && !confirmed) {
      await apiSkpV2.cancelReservation(handle).catch(() => {
      });
    }
    for (const tempFile of temporaryFiles) {
      await fs6.remove(tempFile);
    }
  };
  process.on("SIGINT", async () => {
    progress?.stop();
    await cleanup();
    cancelFrame();
    process.exit(130);
  });
  try {
    const prepared = await prepareFiles(paths, new ZipService());
    const { localFiles, reservationFiles } = prepared;
    temporaryFiles = prepared.temporaryFiles;
    const spinner = createSpinner("Creating reservation...").start();
    try {
      handle = await createReservation();
      if (Object.keys(details).length > 0) {
        handle.reservation = await apiSkpV2.updateReservation(handle, details);
      }
    } catch (error) {
      spinner.fail();
      throw error;
    }
    spinner.succeed("Created reservation");
    const files = localFiles.map((filePath, i) => ({
      clientId: `${i}`,
      filePath,
      name: reservationFiles[i].name,
      size: reservationFiles[i].size
    }));
    const uploadProgress = startProgress({ label: "Uploading", total: 100 });
    progress = uploadProgress;
    try {
      await new ReservationUploadV2Service(apiSkpV2).uploadFiles({
        handle,
        files,
        onProgress: (value) => uploadProgress.update(value)
      });
    } finally {
      uploadProgress.stop();
      progress = void 0;
    }
    const { transfers } = await apiSkpV2.confirmReservation(handle);
    confirmed = true;
    return { reservation: handle.reservation, transfers };
  } finally {
    await cleanup();
  }
}
async function resolveTransferPassword(flagValue, required) {
  if (typeof flagValue === "string") {
    if (flagValue.length <= 0) {
      throw new InvalidOptionArgumentError4("Password must not be empty");
    }
    return flagValue;
  }
  if (flagValue === void 0 && !required) return void 0;
  if (flagValue === void 0 && !isInteractive()) {
    throw new InvalidOptionArgumentError4(
      "This TeamBeam server requires a transfer password, pass it with --password"
    );
  }
  if (flagValue === void 0) {
    info("This TeamBeam server requires a transfer password");
  }
  return await getOrPromptSecret({
    key: "password",
    message: "Transfer password:",
    validate: (input) => {
      if (input.length <= 0) return "Please provide a transfer password";
      return true;
    }
  });
}

// src/cli/commands/drop.ts
function buildDropCommand(config2) {
  return new Command3("drop").description("Upload files and get a download link to share yourself").option(
    "-P, --password [password]",
    "Transfer password (prompts if no value given)"
  ).argument("<files...>", "Files and folders to upload (folders are zipped)").action(async (args, options) => {
    config2.assertFullyConfigured();
    const apiSkpV2 = createSkpApiV2(config2);
    const { reservation, transfers } = await sendTransfer({
      apiSkpV2,
      paths: args,
      createReservation: () => apiSkpV2.createDropReservation(),
      collectDetails: async () => {
        const { requiredProtectionLevel } = await apiSkpV2.fetchEnvironment();
        const password = await resolveTransferPassword(
          options.password,
          requiredProtectionLevel === "password"
        );
        return password ? { protection: "password", password } : {};
      },
      frameTitle: () => "Drop transfer"
    });
    const ttl = reservation.ttl;
    if (ttl) {
      const expiresAt = new Date(Date.now() + ttl * 24 * 60 * 60 * 1e3);
      info(
        `Expires on ${expiresAt.toLocaleDateString("en-CA")} (${ttl} day${ttl === 1 ? "" : "s"})`
      );
    }
    const link = `${config2.get("host")}/transfer/get/${transfers[0].uid}`;
    endFrameWithResult({ summary: "Link:", results: [link] });
  });
}

// src/cli/commands/download.ts
import { Command as Command4 } from "@commander-js/extra-typings";
import downloadsFolder from "downloads-folder";
import * as fs7 from "fs";
import * as path5 from "path";

// src/utils/fileNames.ts
import path4 from "path";
var unsafeCharacters = /[<>:"/\\|?*\u0000-\u001f]/g;
function uniqueSafeFileNames(names, fallbacks, reserved = []) {
  const taken = new Set(reserved.map((name) => name.toLowerCase()));
  return names.map((name, index) => {
    const unique = makeUnique(safeFileName(name) ?? fallbacks[index], taken);
    taken.add(unique.toLowerCase());
    return unique;
  });
}
function safeFileName(name) {
  const lastPart = name.split(/[/\\]/).pop() ?? "";
  const cleaned = lastPart.replace(unsafeCharacters, "_").replace(/[. ]+$/, "").trim();
  return cleaned === "" ? void 0 : cleaned;
}
function makeUnique(name, taken) {
  if (!taken.has(name.toLowerCase())) return name;
  const { name: base, ext } = path4.parse(name);
  for (let counter = 2; ; counter++) {
    const candidate = `${base} (${counter})${ext}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

// src/utils/stream.ts
function streamPromise(stream) {
  return new Promise((resolve2, reject) => {
    stream.on("end", () => {
      resolve2();
    });
    stream.on("finish", () => {
      resolve2();
    });
    stream.on("error", (error) => {
      reject(error);
    });
  });
}

// src/cli/commands/download.ts
function buildDownloadCommand(config2) {
  return new Command4("download").description("Download transfers from your inbox").option(
    "-d, --dir <directory>",
    "Path to directory where transfers will be stored"
  ).option(
    "-i, --interval <interval>",
    "Run in loop, with delay of <interval> seconds between checks",
    parsePositiveInteger
  ).option(
    "-O, --include-old",
    "Download already opened transfers as well",
    false
  ).option("-S, --include-sent", "Download sent transfers as well", false).option(
    "-F, --use-filename",
    "Store downloaded files using their actual filenames",
    false
  ).action(async (options) => {
    config2.assertFullyConfigured();
    const apiSkpV2 = createSkpApiV2(config2);
    const targetBaseDir = options.dir ? path5.resolve(options.dir) : path5.join(downloadsFolder(), "transfers");
    return await runWithOptionalInterval(options.interval, async () => {
      const spinner = createSpinner("Fetching transfers...").start();
      let transfers;
      try {
        transfers = await fetchTransfersToDownload(
          apiSkpV2,
          {
            includeOld: options.includeOld,
            includeSent: options.includeSent
          },
          (text) => spinner.text = text
        );
      } catch (error) {
        spinner.fail();
        throw error;
      }
      if (transfers.length === 0) {
        spinner.info("No new transfers found");
        return;
      }
      spinner.succeed(
        `Found ${transfers.length} transfer${transfers.length > 1 ? "s" : ""}`
      );
      for (const transfer of transfers) {
        status();
        startFrame(`Transfer ${transfer.uid}`);
        const transferFolder = path5.join(targetBaseDir, transfer.uid);
        fs7.mkdirSync(transferFolder, { recursive: true });
        const fileNames = options.useFilename ? uniqueSafeFileNames(
          transfer.objects.map((object) => object.name ?? ""),
          transfer.objects.map((object) => object.uid),
          ["transfer.json"]
        ) : transfer.objects.map((object) => object.uid);
        for (const [index, object] of transfer.objects.entries()) {
          const filePath = path5.join(transferFolder, fileNames[index]);
          const progress = startProgress({
            label: `File ${fileNames[index]}`,
            total: object.contentLength
          });
          try {
            const fileStream = await apiSkpV2.streamTransferObject({
              object,
              onDownloadProgress: ({ loaded }) => progress.update(loaded)
            });
            await streamPromise(
              fileStream.pipe(fs7.createWriteStream(filePath))
            );
            progress.update(object.contentLength);
          } finally {
            progress.stop();
          }
        }
        const updatedTransfer = await apiSkpV2.fetchTransfer(transfer.uid);
        fs7.writeFileSync(
          path5.join(transferFolder, "transfer.json"),
          JSON.stringify(updatedTransfer, null, 2)
        );
        endFrameWithResult({
          summary: "Saved to",
          results: [transferFolder],
          display: [displayPath(transferFolder)]
        });
      }
    });
  });
}
async function fetchTransfersToDownload(apiSkpV2, { includeOld, includeSent }, onProgress) {
  const unread = includeOld ? void 0 : true;
  const listName = includeSent ? "received transfers" : "transfers";
  const transfers = await apiSkpV2.fetchAllTransfers("received", {
    unread,
    onPage: (loaded, pages) => onProgress(`Fetching ${listName} (page ${loaded}/${pages})...`)
  });
  if (includeSent) {
    const groups = await apiSkpV2.fetchAllTransfers("sent", {
      unread,
      onPage: (loaded, pages) => onProgress(`Fetching sent transfers (page ${loaded}/${pages})...`)
    });
    const recipients = groups.flatMap((group) => group.recipients);
    for (const [index, recipient] of recipients.entries()) {
      onProgress(
        `Fetching sent transfers (transfer ${index + 1}/${recipients.length})...`
      );
      transfers.push(await apiSkpV2.fetchTransfer(recipient.transferUid));
    }
  }
  return transfers;
}

// src/cli/commands/init.ts
import { Command as Command5 } from "@commander-js/extra-typings";
import { z as z2 } from "zod";
function buildInitCommand(config2) {
  return new Command5("init").description("Initialize configuration for teambeamjs").option("-H, --host <host>", "API server hostname").option("-e, --email <email>", "Email address").option("-p --password <password>", "Password").option("-o --otp <otp>", "OTP secret (Base32)").action(async (options) => {
    const previous = {
      host: config2.get("host"),
      email: config2.get("email"),
      password: config2.get("password"),
      otp: config2.get("otp")
    };
    let environment;
    const host = await getOrPromptInput({
      key: "host",
      message: "API Host:",
      flagValue: options.host,
      defaultValue: previous.host ?? constants.defaultHost,
      validate: async (input) => {
        if (z2.string().url().safeParse(input).error)
          return "Must be a valid URL";
        if (z2.string().url().refine((val) => {
          try {
            const url = new URL(val);
            return url.pathname === "/" && url.search === "" && url.hash === "" && !val.endsWith("/");
          } catch {
            return false;
          }
        }).safeParse(input).error)
          return "Must be a valid URL with no path and no trailing slash";
        const apiSkalioId2 = createSkalioIdApi(config2, input);
        const apiSkpV2 = createSkpApiV2(config2, input);
        let environmentSkp;
        try {
          environmentSkp = await apiSkpV2.fetchEnvironment();
          environment = await apiSkalioId2.fetchEnvironment();
          return true;
        } catch (error) {
          if (environmentSkp && environment === void 0) {
            return `This version of teambeamjs is not compatible anymore with the provided TeamBeam server.
Consider downgrading to a previous version.`;
          } else {
            return `No TeamBeam server found at provided host. Error: '${error}'`;
          }
        }
      }
    });
    config2.set({ host });
    const apiSkalioId = createSkalioIdApi(config2);
    const email = await getOrPromptInput({
      key: "email",
      message: "Email:",
      flagValue: options.email,
      defaultValue: previous.email,
      validate: async (input) => {
        if (!z2.string().email().safeParse(input).success)
          return "Invalid email format";
        const exists = await apiSkalioId.doesAccountExist(input);
        return exists || "Email does not exist on server";
      }
    });
    let idToken = null;
    let mfaToken = null;
    let mfaRequired = false;
    const password = await getOrPromptSecret({
      key: "password",
      message: "Password:",
      flagValue: options.password,
      defaultValue: previous.password,
      validate: async (input) => {
        if (!input) return "Password is required";
        try {
          const { token } = await apiSkalioId.login({ email, key: input });
          const decodedJwt = jwtDecode(token);
          const typedToken = determineToken(decodedJwt);
          if (typedToken?.scope == "idtoken") {
            mfaRequired = false;
            mfaToken = null;
            idToken = token;
            return true;
          } else if (typedToken?.scope == "mfa") {
            mfaRequired = true;
            mfaToken = token;
            idToken = null;
            return true;
          } else {
            return `Something went wrong: unexpected token response '${decodedJwt}'`;
          }
        } catch (error) {
          return `Login with provided password failed: ${error}`;
        }
      }
    });
    if (options.otp && mfaToken === null) {
      if (idToken === null) {
        throw new Error(
          "StateError: should have obtained either ID- or MFA token by now"
        );
      } else {
        info(
          `OTP secret provided but not needed for account '${email}', ignoring it`
        );
      }
    }
    let otp = options.otp ?? previous.otp ?? "";
    if (mfaRequired) {
      otp = await getOrPromptSecret({
        key: "otp",
        message: "OTP Secret:",
        flagValue: options.otp,
        defaultValue: previous.otp,
        validate: async (val) => {
          if (!val) return "Please provide your TOTP secret";
          const sanitized = val.replace(/\s+/g, "");
          const code = generateTotpCode(sanitized);
          try {
            const { token } = await apiSkalioId.provideTotpCode(
              { email, key: code },
              mfaToken
            );
            const decodedJwt = jwtDecode(token);
            const typedToken = determineToken(decodedJwt);
            if (typedToken?.scope != "idtoken")
              return `Something went wrong: unexpected token response '${decodedJwt}'`;
            idToken = token;
            return true;
          } catch (error) {
            return `Login with provided TOTP code failed: ${error}`;
          }
        }
      });
      otp = otp.replace(/\s+/g, "");
    }
    if (idToken === null)
      throw new Error("StateError: should have obtained idToken by now");
    status();
    startFrame(`Login at ${host}`);
    done(`Logged in as ${email}`);
    config2.set({ host, email, password, idToken, otp });
    done(`Saved the config at ${displayPath(config2["store"].path)}`);
    endFrame();
  });
}

// src/cli/commands/upload.ts
import {
  Command as Command6,
  InvalidOptionArgumentError as InvalidOptionArgumentError5
} from "@commander-js/extra-typings";
import { z as z3 } from "zod";
function buildUploadCommand(config2) {
  return new Command6("upload").description("Send a transfer").option("-T, --to <emails...>", "Recipients").option("-C, --cc <emails...>", "Recipients in copy").option("-B, --bcc <emails...>", "Recipients in blind copy").option("-s, --subject <subject>", "Transfer subject").option("-m, --message <message>", "Transfer message").option("-t, --ttl <ttl>", "Time to live in days", parsePositiveInteger).option("-P, --password [password]", "Transfer password").argument("<files...>", "Files of the transfer").action(async (args, options) => {
    config2.assertFullyConfigured();
    const apiSkpV2 = createSkpApiV2(config2);
    const { transfers } = await sendTransfer({
      apiSkpV2,
      paths: args,
      createReservation: () => apiSkpV2.createP2pReservation(),
      collectDetails: async () => {
        const recipients = prepareFlagRecipients({
          to: options.to,
          cc: options.cc,
          bcc: options.bcc
        });
        if (recipients.length == 0) {
          recipients.push(...await promptRecipients());
        }
        const subject = await getOrPromptInput({
          key: "subject",
          message: "Subject:",
          flagValue: options.subject
        });
        const message = await getOrPromptEditor({
          key: "message",
          message: "Message:",
          flagValue: options.message
        });
        const environment = await apiSkpV2.fetchEnvironment();
        const ttl = await getOrPromptTtl({
          flagValue: options.ttl,
          defaultValue: environment.defaultTtl,
          values: environment.availableTtl
        });
        const password = await resolveTransferPassword(
          options.password,
          environment.requiredProtectionLevel === "password"
        );
        return {
          recipients: recipients.map(({ email, type }) => ({
            email,
            destinationType: type
          })),
          subject,
          message,
          ttl,
          ...password ? { protection: "password", password } : {}
        };
      },
      frameTitle: ({ recipients = [] }) => recipients.length === 1 ? `Transfer to ${recipients[0].email}` : `Transfer to ${recipients.length} recipients`
    });
    const links = [];
    for (const { uid } of transfers) {
      const { recipientAddress } = await apiSkpV2.fetchTransfer(uid);
      links.push({
        address: recipientAddress,
        link: `${config2.get("host")}/transfer/get/${uid}`
      });
    }
    const width = Math.max(...links.map(({ address }) => address.length));
    endFrameWithResult({
      summary: links.length === 1 ? "Sent to" : `Sent to ${links.length} recipients`,
      results: links.map(({ address, link }) => `${address}	${link}`),
      display: links.length === 1 ? [`${links[0].address}: ${links[0].link}`] : links.map(
        ({ address, link }) => `${address.padEnd(width)}  ${link}`
      )
    });
  });
}
function prepareFlagRecipients({
  to,
  cc,
  bcc
}) {
  const flagRecipients = [
    ...mapRecipients("to", to),
    ...mapRecipients("cc", cc),
    ...mapRecipients("bcc", bcc)
  ];
  if (flagRecipients.some((r) => z3.string().email().safeParse(r.email).error)) {
    throw new InvalidOptionArgumentError5(
      "Please provide valid email addresses"
    );
  }
  return flagRecipients;
}

// src/cli/index.ts
configureColors();
var program = new Command7();
program.name("teambeam").description("TeamBeam CLI").version("1.0.0");
program.helpCommand(false);
program.addCommand(buildInitCommand(config));
program.addCommand(buildUploadCommand(config));
program.addCommand(buildDropCommand(config));
program.addCommand(buildDownloadCommand(config));
program.addCommand(buildCopyCommand(config));
addDebugCommands(program);
program.parseAsync().catch((err) => {
  if (err instanceof Error && err.name === "ExitPromptError") {
    cancelFrame();
    process.exit(130);
  }
  printError(err);
  process.exit(1);
});
//# sourceMappingURL=index.js.map