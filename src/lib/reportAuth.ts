import { timingSafeEqual } from "node:crypto";

export function reportAccess(
  request: Request,
  secret = process.env.API_SECRET_KEY,
) {
  const expected = secret
    ?.trim()
    .replace(/^(['"])(.*)\1$/, "$2")
    .trim();
  if (!expected)
    return Response.json(
      { success: false, error: "Service unavailable" },
      { status: 503 },
    );
  // Keep existing scheduled clients working during migration to Authorization.
  const header = request.headers.get("authorization");
  const supplied =
    header !== null
      ? (header.match(/^Bearer\s+(\S+)$/i)?.[1] ?? "")
      : (request.headers.get("x-api-key") ??
        new URL(request.url).searchParams.get("apiKey") ??
        "");
  const token = Buffer.from(supplied);
  const key = Buffer.from(expected);
  if (token.length !== key.length || !timingSafeEqual(token, key)) {
    return Response.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  }
}
