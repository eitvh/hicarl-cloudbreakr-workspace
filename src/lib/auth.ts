import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = process.env.NODE_ENV === "production" ? "__Host-cloudbreakr_session" : "cloudbreakr_session";
export const SESSION_SECONDS = 8 * 60 * 60;
type Identity = { email: string; sub: string };
type Access = { role: "admin" | "member" | "owner"; id: string | null };
type Session = Identity & { id: string | null; exp: number };

function sign(payload: string) {
  const secret = process.env.DASHBOARD_SESSION_SECRET;
  if (!secret) throw Error("Session secret missing");
  return createHmac("sha256", secret).update("cloudbreakr-v2:" + payload).digest();
}

export function createSession(identity: Identity, id: string | null, now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({
    email: identity.email, sub: identity.sub, id, exp: Math.floor(now / 1000) + SESSION_SECONDS,
  })).toString("base64url");
  return payload + "." + sign(payload).toString("base64url");
}

export function readSession(token?: string, now = Date.now()): Session | null {
  if (!token || token.length > 2048) return null;
  try {
    const parts = token.split(".");
    if (parts.length !== 2 || !timingSafeEqual(Buffer.from(parts[1]), Buffer.from(sign(parts[0]).toString("base64url")))) return null;
    const session = JSON.parse(Buffer.from(parts[0], "base64url").toString());
    if (!Number.isInteger(session.exp) || session.exp <= Math.floor(now / 1000)) return null;
    return session;
  } catch { return null; }
}

export async function membership(identity: Identity, current?: Session): Promise<Access | null> {
  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  const secret = process.env.CLOUDBREAKR_ACCESS_KEY;
  if (!key || !secret) throw Error("Membership service not configured");
  const response = await fetch("https://sqxgtwepknpzsllfoxee.supabase.co/rest/v1/rpc/cloudbreakr_access", {
    method: "POST", cache: "no-store", signal: AbortSignal.timeout(8000),
    headers: { apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify({
      server_key: secret, account_email: identity.email, google_id: identity.sub,
      current_session: current ? current.id ?? "00000000-0000-0000-0000-000000000000" : null,
    }),
  });
  if (!response.ok) throw Error("Membership check unavailable");
  const result = await response.json();
  if (!result || !["owner", "admin", "member"].includes(result.role)) return null;
  if (result.role === "owner" ? result.id !== null : !result.id) return null;
  if (current && result.id !== current.id) return null;
  return result;
}

export async function authorizedSession(token?: string) {
  const session = readSession(token);
  if (!session) return null;
  const access = await membership(session, session);
  return access ? { email: session.email, role: access.role } : null;
}
