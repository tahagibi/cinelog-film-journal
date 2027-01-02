import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { USERNAME_PATTERN } from "./username";

// A handle is resolved on the server only. Never send the lookup result to the caller.
export async function loginByHandle(request: Request) {
  const reject = () =>
    Response.json(
      { error: "invalid_credentials" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  if (
    request.headers.get("origin") !== new URL(request.url).origin ||
    request.headers.get("content-type")?.split(";")[0] !== "application/json" ||
    Number(request.headers.get("content-length")) > 4096
  )
    return reject();
  try {
    const { handle, password } = (await request.json()) as { handle: string; password: string };
    if (
      typeof handle !== "string" ||
      !USERNAME_PATTERN.test(handle) ||
      typeof password !== "string" ||
      !password ||
      password.length > 1024
    )
      return reject();
    const { data: p } = await supabaseAdmin
      .from("profiles")
      .select("user_id")
      .eq("username", handle)
      .maybeSingle();
    if (!p) return reject();
    const {
      data: { user },
    } = await supabaseAdmin.auth.admin.getUserById(p.user_id);
    if (!user?.email) return reject();
    const result = await fetch(process.env["SUPABASE_URL"] + "/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": (request.headers.get("user-agent") || "CineLog").slice(0, 512),
        apikey: process.env["SUPABASE_PUBLISHABLE_KEY"]!,
      },
      body: JSON.stringify({ email: user.email, password }),
    });
    if (!result.ok) return reject();
    const session = (await result.json()) as {
      user?: { id: string };
      access_token: string;
      refresh_token: string;
    };
    if (session.user?.id !== p.user_id || !session.access_token || !session.refresh_token)
      return reject();
    return Response.json(
      { access_token: session.access_token, refresh_token: session.refresh_token },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return reject();
  }
}
