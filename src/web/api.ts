let csrf: string | undefined

export function useSessionToken(value?: string) {
  csrf = value
}

export async function api<T>(path: string, options: { method?: 'POST'; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (options.method === 'POST' && csrf) headers['x-joe-csrf'] = csrf
  if (options.body !== undefined) headers['content-type'] = 'application/json'
  const response = await fetch('/api/v1' + path, {
    method: options.method,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(25_000)]) : AbortSignal.timeout(25_000),
    headers,
  })
  if (!response.ok) {
    const error = await response.json().catch(() => ({})) as { message?: string }
    if (response.status === 401 && path !== '/session') window.dispatchEvent(new Event('joe-session-expired'))
    throw new Error(error.message ?? 'The local request failed.')
  }
  return response.json() as Promise<T>
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'An unexpected error occurred.'
}
