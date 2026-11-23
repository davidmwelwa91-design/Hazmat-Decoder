export async function parseApiJsonResponse<T = Record<string, unknown>>(
  response: Response,
  endpointLabel: string
): Promise<T> {
  const rawText = await response.text();
  const trimmed = rawText.trim();
  const contentType = (response.headers.get('content-type') || '').toLowerCase();

  const looksLikeHtml =
    contentType.includes('text/html') ||
    trimmed.startsWith('<!') ||
    trimmed.toLowerCase().startsWith('<html');

  if (looksLikeHtml) {
    const titleMatch = trimmed.match(/<title[^>]*>([^<]{1,80})<\/title>/i);
    const htmlTitle = titleMatch?.[1]?.replace(/\s+/g, ' ').trim();
    const hint = htmlTitle ? ` [HTML: "${htmlTitle}"]` : '';
    throw new Error(
      `${endpointLabel} received an HTML page instead of JSON (HTTP ${response.status})${hint}. The backend API server may not be running or this request exceeded the server limit.`
    );
  }

  let parsed: unknown = {};
  if (trimmed) {
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new Error(
        `${endpointLabel} returned invalid JSON (HTTP ${response.status}). Please retry in a moment.`
      );
    }
  }

  if (!response.ok) {
    const errMsg =
      parsed &&
      typeof parsed === 'object' &&
      'error' in parsed &&
      typeof (parsed as { error?: unknown }).error === 'string'
        ? (parsed as { error: string }).error
        : `${endpointLabel} failed (HTTP ${response.status}).`;
    throw new Error(errMsg);
  }

  return parsed as T;
}
