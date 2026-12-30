"use client";

import type { ActionResult } from "@/lib/types";

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

type ApiInit = Omit<RequestInit, "body"> & {
  body?: unknown;
  /** When false, a 401 is thrown instead of navigating to /login (used during boot). */
  redirectOn401?: boolean;
};

function currentPath(): string {
  if (typeof window === "undefined") return "/";
  return `${window.location.pathname}${window.location.search}`;
}

export function loginUrl(next: string = currentPath()): string {
  const safe = next.startsWith("/") && !next.startsWith("//") ? next : "/";
  return `/login?next=${encodeURIComponent(safe)}`;
}

export function goToLogin(): void {
  if (typeof window === "undefined") return;
  if (window.location.pathname === "/login") return;
  window.location.assign(loginUrl());
}

/**
 * The single fetch layer. Everything goes through the Next origin (/api/* is
 * rewritten to FastAPI), so the session cookie stays same-origin.
 * A 401 triggers a full navigation to /login?next=... .
 */
export async function apiFetch<T>(path: string, init: ApiInit = {}): Promise<T> {
  const { body, redirectOn401 = true, headers, ...rest } = init;
  const requestHeaders: Record<string, string> = {
    Accept: "application/json",
    ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    ...(headers as Record<string, string> | undefined),
  };
  let response: Response;
  try {
    response = await fetch(path, {
      ...rest,
      cache: "no-store",
      credentials: "same-origin",
      headers: requestHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("Cannot reach the ERGON server. Is the API running on port 8000?", 0);
  }

  if (response.status === 401) {
    if (redirectOn401) goToLogin();
    throw new ApiError("Not signed in.", 401);
  }

  let payload: unknown = null;
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    payload = await response.json().catch(() => null);
  }

  if (!response.ok) {
    const data = payload as { error?: string; details?: unknown } | null;
    throw new ApiError(
      data?.error ?? `Request failed (${response.status}).`,
      response.status,
      data?.details,
    );
  }
  return payload as T;
}

/**
 * For store actions: never throws. HTTP and network failures come back as the
 * store's own { ok: false, message } shape so call sites can toast them.
 */
export async function apiAction<T extends ActionResult>(
  path: string,
  init: ApiInit = {},
): Promise<T> {
  try {
    return await apiFetch<T>(path, init);
  } catch (error) {
    if (error instanceof ApiError) {
      return { ok: false, message: error.message } as unknown as T;
    }
    return { ok: false, message: "Something went wrong. Please try again." } as unknown as T;
  }
}
