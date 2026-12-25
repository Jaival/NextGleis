import type { ApiRequest, ApiResponse } from '../lib/http.js';

export type MockRequestOptions = {
  method?: string;
  query?: Partial<Record<string, string | string[]>>;
};

export type MockResponse = {
  res: ApiResponse;
  statusCode: number;
  body: unknown;
  ended: boolean;
  header(name: string): string | number | readonly string[] | undefined;
};

export function createMockReq(options: MockRequestOptions = {}): ApiRequest {
  return {
    method: options.method ?? 'GET',
    query: options.query ?? {},
  } as unknown as ApiRequest;
}

export function createMockRes(): MockResponse {
  const headers = new Map<string, string | number | readonly string[]>();
  let statusCode = 200;
  let body: unknown = undefined;
  let ended = false;
  let headersSent = false;

  const res = {
    get statusCode() {
      return statusCode;
    },
    set statusCode(code: number) {
      statusCode = code;
    },
    get headersSent() {
      return headersSent;
    },
    setHeader(name: string, value: string | number | readonly string[]) {
      if (headersSent) {
        throw new Error(`Cannot set header "${name}" after headers were sent`);
      }
      headers.set(name.toLowerCase(), value);
      return res;
    },
    getHeader(name: string) {
      return headers.get(name.toLowerCase());
    },
    hasHeader(name: string) {
      return headers.has(name.toLowerCase());
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      body = payload;
      headersSent = true;
      ended = true;
      return res;
    },
    end() {
      headersSent = true;
      ended = true;
      return res;
    },
  } as unknown as ApiResponse;

  return {
    res,
    get statusCode() {
      return statusCode;
    },
    get body() {
      return body;
    },
    get ended() {
      return ended;
    },
    header(name: string) {
      return headers.get(name.toLowerCase());
    },
  };
}
