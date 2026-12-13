import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createSession, membership, SESSION_COOKIE, SESSION_SECONDS } from "@/lib/auth";

const production = "https://cloudbreakr.hicarl.dev";
const flowCookie = process.env.NODE_ENV === "production" ? "__Host-cloudbreakr_google_flow" : "cloudbreakr_google_flow";
const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };
function origin(request: NextRequest) {
  const url = request.nextUrl;
  return process.env.NODE_ENV === "development" && url.hostname === "localhost" ? url.origin : production;
}
function cookie(request: NextRequest, maxAge: number) {
  return { httpOnly: true, secure: origin(request).startsWith("https:"), sameSite: "lax" as const, path: "/", maxAge };
}
function redirect(request: NextRequest, path: string) {
  const response = NextResponse.redirect(new URL(path, origin(request)), { status: 303, headers });
  response.cookies.set(flowCookie, "", cookie(request, 0));
  return response;
}

export async function POST(request: NextRequest) {
  const base = origin(request);
  if (request.headers.get("origin") !== base) return NextResponse.json({error:"Invalid origin"}, {status:403});
  const client = process.env.GOOGLE_CLIENT_ID;
  if (!client || !process.env.GOOGLE_CLIENT_SECRET || !process.env.DASHBOARD_SESSION_SECRET ||
      !process.env.SUPABASE_PUBLISHABLE_KEY || !process.env.CLOUDBREAKR_ACCESS_KEY) {
    return redirect(request, "/login?error=setup");
  }
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  const params = new URLSearchParams({
    client_id: client, redirect_uri: base + "/api/auth/login", response_type: "code",
    scope: "openid email profile", prompt: "select_account", state, code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  });
  const response = NextResponse.redirect("https://accounts.google.com/o/oauth2/v2/auth?" + params, { status: 303, headers });
  response.cookies.set(flowCookie, JSON.stringify({state, verifier}), cookie(request, 600));
  return response;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const failed = () => redirect(request, "/login?error=retry");
  const raw = request.cookies.get(flowCookie)?.value;
  if (!code || !raw || !params.get("state")) return failed();
  try {
    const flow = JSON.parse(raw);
    if (params.get("state") !== flow.state || !flow.verifier) return failed();
    const token = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({
        code, code_verifier: flow.verifier, grant_type: "authorization_code",
        client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: origin(request) + "/api/auth/login",
      }),
    });
    if (!token.ok) return failed();
    const {access_token} = await token.json();
    if (!access_token) return failed();
    const profile = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: {Authorization: "Bearer " + access_token}, cache: "no-store", signal: AbortSignal.timeout(10000),
    });
    if (!profile.ok) return failed();
    const {email, sub, email_verified, name, given_name, family_name, picture} = await profile.json();
    if (email_verified !== true || !email || !sub) return failed();
    const identity = {
      email: email.toLowerCase(), sub,
      name: (typeof name === "string" && name.trim()) ||
        [given_name, family_name].filter(part => typeof part === "string").join(" "),
      picture: typeof picture === "string" ? picture : undefined,
    };
    const access = await membership(identity);
    if (!access) return redirect(request, "/login?error=denied");
    if ("scheduled_for" in access) return redirect(request, "/login?error=scheduled&start=" + access.scheduled_for);
    const response = redirect(request, "/");
    response.cookies.set(SESSION_COOKIE, createSession(identity, access.id), cookie(request, SESSION_SECONDS));
    return response;
  } catch { return redirect(request, "/login?error=unavailable"); }
}
