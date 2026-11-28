const SECRET_HEADER = /^(authorization|proxy-authorization|cookie|set-cookie|x-api-key)$/i;
const SECRET_FIELD = /(password|passwd|token|secret|api[_-]?key|authorization|cookie|session)/i;

export function redactHeaders(headers: chrome.devtools.network.Request["request"]["headers"]): {name:string;value:string}[] {
  return headers.map(({name,value}) => ({name, value: SECRET_HEADER.test(name) ? "[REDACTED]" : value}));
}
export function redactText(input: string): string {
  if (!input) return input;
  try {
    const parsed = JSON.parse(input);
    const clean = (value: unknown): unknown => {
      if (Array.isArray(value)) return value.map(clean);
      if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key,val]) => [key, SECRET_FIELD.test(key) ? "[REDACTED]" : clean(val)]));
      return value;
    };
    return JSON.stringify(clean(parsed), null, 2);
  } catch {
    if (/^[^\r\n&=]+=[^\r\n]*(?:&[^\r\n]+=[^\r\n]*)*$/.test(input.trim())) {
      const params = new URLSearchParams(input);
      for (const key of [...params.keys()]) if (SECRET_FIELD.test(key)) params.set(key, "[REDACTED]");
      return params.toString();
    }
    return input;
  }
}
export function safeUrl(raw: string): string {
  try { const url = new URL(raw); for (const key of [...url.searchParams.keys()]) if (SECRET_FIELD.test(key)) url.searchParams.set(key, "[REDACTED]"); return url.toString(); }
  catch { return raw; }
}