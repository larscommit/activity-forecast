import type { z } from 'zod';

export type UpstreamErrorCode = 'TIMEOUT' | 'NETWORK' | 'UPSTREAM_ERROR' | 'INVALID_RESPONSE';

export class UpstreamError extends Error {
  constructor(
    readonly code: UpstreamErrorCode,
    message: string,
    readonly service: string,
    override readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'UpstreamError';
  }

  get userMessage(): string {
    switch (this.code) {
      case 'TIMEOUT':
        return `The ${this.service} service did not respond in time. Please try again in a moment.`;
      case 'NETWORK':
        return `Could not reach the ${this.service} service. Check your internet connection and try again.`;
      case 'UPSTREAM_ERROR':
        return `The ${this.service} service returned an error. This is usually temporary — please try again shortly.`;
      case 'INVALID_RESPONSE':
        return `The ${this.service} service returned data in an unexpected format, so the result could not be trusted.`;
    }
  }
}

export interface FetchJsonOptions {
  readonly timeoutMs: number;
  readonly service: string;
}

export async function fetchJson<T>(
  url: string,
  schema: z.ZodType<T>,
  { timeoutMs, service }: FetchJsonOptions,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: { accept: 'application/json' },
    });
  } catch (error) {
    const isTimeout =
      error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    throw new UpstreamError(
      isTimeout ? 'TIMEOUT' : 'NETWORK',
      isTimeout
        ? `Request to ${service} timed out after ${timeoutMs}ms`
        : `Network failure calling ${service}`,
      service,
      error,
    );
  }

  if (!response.ok) {
    let detail = '';
    try {
      const body = (await response.json()) as { reason?: string };
      if (typeof body.reason === 'string') detail = ` — ${body.reason}`;
    } catch {
    }
    throw new UpstreamError(
      'UPSTREAM_ERROR',
      `${service} responded ${response.status}${detail}`,
      service,
    );
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch (error) {
    throw new UpstreamError(
      'INVALID_RESPONSE',
      `${service} returned malformed JSON`,
      service,
      error,
    );
  }

  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    throw new UpstreamError(
      'INVALID_RESPONSE',
      `${service} response failed validation: ${parsed.error.issues
        .slice(0, 3)
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ')}`,
      service,
      parsed.error,
    );
  }
  return parsed.data;
}

export function queryString(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) search.set(key, String(value));
  }
  return search.toString();
}
