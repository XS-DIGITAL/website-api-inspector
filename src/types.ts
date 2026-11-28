export type Header = { name: string; value: string };
export type CapturedRequest = {
  id: string; startedDateTime: string; time: number; method: string; url: string;
  hostname: string; path: string; status: number; statusText: string; mimeType: string;
  requestHeaders: Header[]; responseHeaders: Header[]; queryString: Array<{name:string;value:string}>;
  requestBody: string; responseBody: string; responseSize: number; initiator?: string;
};
export type CaptureState = "recording" | "paused";