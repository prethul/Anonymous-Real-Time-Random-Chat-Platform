import { NextRequest, NextResponse } from "next/server";
type Context = { params: Promise<{ path: string[] }> };
async function proxy(req: NextRequest, ctx: Context) {
  const path = (await ctx.params).path.join("/");
  if (!/^(login|logout|me|wall|stats|reports|bans)(\/[a-f0-9-]{36})?$/.test(path))
    return new Response(null, { status: 404 });
  const origin = req.headers.get("origin"),
    secure = process.env.NODE_ENV === "production";
  const host = req.headers.get("host");
  const local = host === "localhost:3000" || host === "127.0.0.1:3000";
  const expected = (secure && !local ? "https://" : "http://") + host;
  if (
    req.method !== "GET" &&
    (origin !== expected || req.headers.get("x-ochena") !== "admin")
  )
    return new Response(null, { status: 403 });
  const url = process.env.ADMIN_API_URL,
    key = process.env.ADMIN_PROXY_SECRET;
  if (
    !url ||
    !key ||
    key.length < 32 ||
    (secure && !local && !url.startsWith("https://"))
  )
    return new Response(null, { status: 503 });
  let body: string | undefined;
  if (req.body) {
    const reader = req.body.getReader(),
      decoder = new TextDecoder();
    let size = 0;
    body = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if ((size += value.byteLength) > 8192)
        return new Response(null, { status: 413 });
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
  }
  const cookie = secure ? "__Host-ochena" : "ochena";
  try {
    const result = await fetch(
      url + "/api/admin/" + path + req.nextUrl.search,
      {
        method: req.method,
        body,
        redirect: "error",
        cache: "no-store",
        headers: {
          "content-type": "application/json",
          "x-proxy-key": key,
          "x-admin-token": req.cookies.get(cookie)?.value || "",
        },
      },
    );
    const login = path === "login" && result.ok;
    const response = new NextResponse(login ? null : result.body, {
      status: result.status,
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": result.headers.get("content-type") || "text/plain",
        "X-Content-Type-Options": "nosniff",
      },
    });
    if (login || path === "logout")
      response.cookies.set(cookie, login ? (await result.json()).token : "", {
        maxAge: login ? 3600 : 0,
        httpOnly: true,
        secure,
        sameSite: "strict",
        path: "/",
      });
    return response;
  } catch {
    return new Response(null, { status: 503 });
  }
}
export { proxy as GET, proxy as POST, proxy as PATCH, proxy as DELETE };
