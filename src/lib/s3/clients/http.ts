/**
 * @file src/lib/s3/clients/http.ts
 * @description Small fetch wrapper for the tool clients: timeouts, JSON, and auth vs other errors.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import { ToolAuthError, ToolRequestError } from "../types";

export type Fetch = typeof fetch;

const TIMEOUT_MS = 15000;

export async function request(fetchImpl: Fetch, url: string, init: RequestInit = {}): Promise<Response> {
  let response: Response;
  try {
    response = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    throw new ToolRequestError(`Could not reach ${new URL(url).host}: ${err instanceof Error ? err.message : err}`);
  }
  if (response.status === 401) throw new ToolAuthError();
  if (!response.ok) throw new ToolRequestError(`${new URL(url).host} answered ${response.status}`, response.status);
  return response;
}

export async function requestJson<T>(fetchImpl: Fetch, url: string, init?: RequestInit): Promise<T> {
  return (await request(fetchImpl, url, init)).json() as Promise<T>;
}
