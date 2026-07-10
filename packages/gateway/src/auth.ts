import { timingSafeEqual } from "node:crypto";

export function isOriginAllowed(origin: string | undefined, allowedOrigins: string[] | undefined): boolean {
  if (!allowedOrigins) return true;
  if (!origin) return false;
  return allowedOrigins.includes(origin);
}

/**
 * Browsers cannot set custom headers on a WebSocket handshake, so the token
 * may arrive as a `token` query param (WS clients) or an Authorization
 * header (plain HTTP / non-browser WS clients that support custom headers).
 */
export function extractToken(headerValue: string | undefined, queryToken: string | undefined): string | undefined {
  if (headerValue) {
    const match = /^Bearer\s+(.+)$/i.exec(headerValue);
    if (match) return match[1];
  }
  return queryToken;
}

export function isTokenValid(providedToken: string | undefined, expectedToken: string | undefined): boolean {
  if (!expectedToken) return true;
  if (!providedToken) return false;
  const a = Buffer.from(providedToken);
  const b = Buffer.from(expectedToken);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
