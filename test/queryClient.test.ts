/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ApiError } from '../lib/apiError.ts';
import { queryClient, shouldRetryQuery } from '../lib/queryClient.ts';

describe('shouldRetryQuery', () => {
  it('wires shouldRetryQuery as the default queryClient retry policy', () => {
    assert.equal(queryClient.getDefaultOptions().queries?.retry, shouldRetryQuery);
  });

  it('does not retry deterministic 4xx ApiError responses', () => {
    for (const status of [400, 401, 403, 404, 422, 429, 499]) {
      assert.equal(
        shouldRetryQuery(0, new ApiError(`HTTP ${status}`, status)),
        false,
        `expected 4xx status ${status} not to retry`,
      );
    }
  });

  it('retries 5xx ApiError responses once', () => {
    for (const status of [500, 502, 503, 504]) {
      assert.equal(
        shouldRetryQuery(0, new ApiError(`HTTP ${status}`, status)),
        true,
        `expected 5xx status ${status} to retry on first failure`,
      );
      assert.equal(
        shouldRetryQuery(1, new ApiError(`HTTP ${status}`, status)),
        false,
        `expected 5xx status ${status} not to retry after first retry`,
      );
    }
  });

  it('retries transport and non-ApiError failures once', () => {
    for (const error of [new TypeError('Network request failed'), new Error('Aborted'), 'boom']) {
      assert.equal(shouldRetryQuery(0, error), true);
      assert.equal(shouldRetryQuery(1, error), false);
      assert.equal(shouldRetryQuery(2, error), false);
    }
  });
});
