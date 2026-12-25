// Pure error class with no React Native imports so Node tests (e.g.
// test/queryClient.test.ts) can inspect ApiError directly.
export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}
