import {createHmac, createHash, randomBytes, timingSafeEqual} from "node:crypto";

export const COOKIE_NAME = "prism_session";
const MAX_HOURS = 72;

export function createSessionManager({secret, production = false, ttlHours = 24, clock = Date.now} = {}) {
  const hours = Number(ttlHours);
  if (!Number.isFinite(hours) || hours <= 0 || hours > MAX_HOURS) {
    throw new Error("SESSION_TTL_HOURS must be greater than zero and at most 72.");
  }
  if (production && (typeof secret !== "string" || secret.length < 32)) {
    throw new Error("Production requires a random SESSION_SECRET of at least 32 characters.");
  }
  const signingKey = secret || randomBytes(32).toString("hex");
  const signature = value => createHmac("sha256", signingKey).update(value).digest("hex");
  const tenant = id => createHash("sha256").update(id).digest("hex");
  const now = () => Math.floor(clock() / 1000);
  function read(cookieHeader) {
    const matches = String(cookieHeader || "").split(";").map(v => v.trim())
      .filter(v => v.startsWith(COOKIE_NAME + "="));
    if (matches.length !== 1) return null;
    const token = matches[0].slice(COOKIE_NAME.length + 1);
    const match = /^([a-f0-9]{64})\.([0-9]{1,12})(\.a)?\.([a-f0-9]{64})$/.exec(token);
    if (!match) return null;
    const [, id, exp, marker, mac] = match;
    if (!timingSafeEqual(Buffer.from(mac, "hex"), Buffer.from(signature(id + "." + exp + (marker || "")), "hex"))) return null;
    const expires = Number(exp);
    if (expires <= now()) return null;
    return {id: tenant(id), expiresAt: new Date(expires * 1000), ...(marker ? {kind:"account"} : {})};
  }
  function issue(kind = "guest") {
    const id = randomBytes(32).toString("hex");
    const expires = now() + Math.max(1, Math.floor(hours * 3600));
    const value = id + "." + expires + (kind === "account" ? ".a" : "");
    const cookie = COOKIE_NAME + "=" + value + "." + signature(value)
      + "; Path=/api; HttpOnly; SameSite=Strict" + (production ? "; Secure" : "");
    // No Expires or Max-Age on the cookie: the signed server-side expiry is authoritative.
    return {cookie, session: {id: tenant(id), expiresAt: new Date(expires * 1000), ...(kind === "account" ? {kind:"account"} : {})}};
  }
  return {read, issue};
}
