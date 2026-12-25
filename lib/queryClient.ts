import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './apiError.ts';

// Deterministic 4xx responses won't succeed on an immediate retry, while 5xx
// and transport failures still get one retry.
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
    return false;
  }
  return failureCount < 1;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: shouldRetryQuery,
    },
  },
});
