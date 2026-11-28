import type { CapturedRequest } from "./types";

export function buildHar(requests: CapturedRequest[]) {
  return {
    log: {
      version: "1.2",
      creator: { name: "Website API Inspector", version: "0.2.0" },
      entries: requests.map(item => ({
        startedDateTime: item.startedDateTime,
        time: item.time,
        request: {
          method: item.method,
          url: item.url,
          httpVersion: "HTTP/1.1",
          cookies: [],
          headers: item.requestHeaders.map(h => ({ name: h.name, value: h.value })),
          queryString: item.queryString.map(q => ({ name: q.name, value: q.value })),
          headersSize: -1,
          bodySize: item.requestBody.length,
          ...(item.requestBody ? { postData: { mimeType: item.requestHeaders.find(h => /^content-type$/i.test(h.name))?.value || "", text: item.requestBody } } : {})
        },
        response: {
          status: item.status,
          statusText: item.statusText,
          httpVersion: "HTTP/1.1",
          cookies: [],
          headers: item.responseHeaders.map(h => ({ name: h.name, value: h.value })),
          content: { size: item.responseSize, mimeType: item.mimeType, text: item.responseBody },
          redirectURL: "",
          headersSize: -1,
          bodySize: item.responseSize
        },
        cache: {},
        timings: { send: -1, wait: item.time, receive: -1 },
        _inspector: { endpointKey: item.endpointKey, label: item.label, notes: item.notes, initiator: item.initiator || "" }
      }))
    }
  };
}
