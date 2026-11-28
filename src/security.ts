const SECRET_HEADER = /^(authorization|proxy-authorization|cookie|set-cookie|x-api-key|x-auth-token|x-access-token|x-refresh-token|x-session-token|x-csrf-token|x-xsrf-token|.*[-_](?:api[-_]?key|access[-_]?token|refresh[-_]?token|auth[-_]?token|client[-_]?secret))$/i;
const SECRET_FIELD = /(?:password|passwd|passphrase|token|secret|api[_-]?key|authorization|cookie|session|csrf|xsrf|credential|private[_-]?key)/i;

export function redactHeaders(headers: chrome.devtools.network.Request["request"]["headers"]): {name:string;value:string}[] {
  return headers.map(({name,value}) => ({name, value: SECRET_HEADER.test(name) ? "[REDACTED]" : value}));
}

function cleanValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(cleanValue);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key,val]) => [key, SECRET_FIELD.test(key) ? "[REDACTED]" : cleanValue(val)]));
  }
  return value;
}

export function redactText(input: string): string {
  if (!input) return input;
  try { return JSON.stringify(cleanValue(JSON.parse(input)), null, 2); } catch { /* try form data below */ }
  try {
    const trimmed = input.trim();
    if (trimmed && !/[\r\n]/.test(trimmed) && trimmed.includes("=")) {
      const params = new URLSearchParams(trimmed);
      if ([...params.keys()].length) {
        for (const key of [...params.keys()]) if (SECRET_FIELD.test(key)) params.set(key, "[REDACTED]");
        return params.toString();
      }
    }
  } catch { /* retain original text */ }
  // Best-effort masking for common key/value text formats. Unknown/binary bodies are not parsed.
  return input.replace(/(["']?)([\w.-]*(?:password|passwd|token|secret|api[_-]?key|session|csrf|xsrf)[\w.-]*)(["']?)(\s*[:=]\s*)(["']?)[^&\s,;"'}]+/gi,
    (_match, q1, key, q2, sep) => `${q1}${key}${q2}${sep}"[REDACTED]"`);
}

export function safeUrl(raw: string): string {
  try {
    const url = new URL(raw);
    for (const key of [...url.searchParams.keys()]) if (SECRET_FIELD.test(key)) url.searchParams.set(key, "[REDACTED]");
    if (url.username) url.username = "[REDACTED]";
    if (url.password) url.password = "[REDACTED]";
    return url.toString();
  } catch { return raw; }
}
