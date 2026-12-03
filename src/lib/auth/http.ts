/**
 * @file src/lib/auth/http.ts
 * @description Route-handler helpers; the error type auth throws, no-store JSON responses and an error wrapper.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";


/** An error with an HTTP status. `message` is shown by a few UI components.
 * https://javascript.info/custom-errors
 */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message?: string,
    readonly extra?: Record<string, unknown>,
  ) {
    super(message ?? code);
    this.name = "HttpError";
  }
}

export const notSignedInError = () => new HttpError(401, "not_signed_in");
export const forbiddenError = () => new HttpError(403, "forbidden");

/** JSON response that is never cached (back button after sign-out must not show private data). */
export function json(data: unknown, init?: ResponseInit): NextResponse {
  const response = NextResponse.json(data, init);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export function toErrorResponse(err: unknown): NextResponse {
  if (err instanceof HttpError) {
    const message = err.message === err.code ? undefined : err.message;
    return json({ error: err.code, message, ...err.extra }, { status: err.status });
  }
  if (err instanceof ZodError) {
    return json({ error: "invalid_request", issues: err.issues }, { status: 400 });
  }
  console.error(err);
  return json({ error: "server_error" }, { status: 500 });
}

export function withAuthErrors<A extends unknown[]>(handler: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await handler(...args);
    } catch (err) {
      return toErrorResponse(err);
    }
  };
}
