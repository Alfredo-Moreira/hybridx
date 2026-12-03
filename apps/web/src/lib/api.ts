export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public detail?: unknown,
  ) {
    super(message);
  }
}

/**
 * JSON fetch against our API. Mutations carry the CSRF header the server requires.
 * A Blob body (a progress photo) is sent as-is with its own content type.
 */
export async function api<T>(
  path: string,
  init: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const method = init.method ?? 'GET';
  const headers: Record<string, string> = { accept: 'application/json' };
  if (method !== 'GET') headers['x-requested-with'] = 'hybridx';
  const blob = init.body instanceof Blob ? init.body : null;
  if (blob) headers['content-type'] = blob.type;
  else if (init.body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(path, {
    method,
    headers,
    credentials: 'same-origin',
    body: blob ?? (init.body === undefined ? undefined : JSON.stringify(init.body)),
    signal: init.signal,
  });
  if (res.status === 204) return undefined as T;
  const isJson = res.headers.get('content-type')?.includes('json');
  const data = isJson ? await res.json() : await res.text();
  if (!res.ok) {
    const title =
      (isJson && (data as { title?: string }).title) || res.statusText || 'Request failed';
    throw new ApiError(
      res.status,
      title,
      isJson ? (data as { detail?: unknown }).detail : undefined,
    );
  }
  return data as T;
}
