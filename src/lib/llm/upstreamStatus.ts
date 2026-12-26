// Provider response bodies can contain prompt content. Record only the HTTP
// status and a numeric provider error code for production diagnostics.
export async function logUpstreamFailure(operation: string, response: Response) {
  const data = await response.json().catch(() => undefined)
  const code = data?.errors?.[0]?.code
  console.warn('AI upstream request failed', {
    operation,
    status: response.status,
    ...(Number.isSafeInteger(code) ? { code } : {}),
  })
}
