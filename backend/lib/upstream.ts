import type { HafasClient } from 'hafas-client';
import { setClock, type ClockFn } from './clock.js';
import { setEfaFetch, type FetchFn } from './efa/request.js';
import {
  setHafasClientProvider,
  type HafasClientProvider,
  type NetworkId,
} from './hafas/networks.js';
import { resetNetworkHealth } from './health.js';

export type UpstreamOverrides = {
  clientFor?: HafasClientProvider | Partial<Record<NetworkId, HafasClient>>;
  efaFetch?: FetchFn;
  now?: ClockFn;
};

// Single transport boundary seam for handler-level tests: overrides HAFAS
// client resolution, EFA fetch, and the clock without touching production
// defaults. Calling `setUpstream` with a registry map throws on unlisted
// networks so tests can never accidentally hit live transit servers.
export function setUpstream(overrides: UpstreamOverrides): void {
  if ('clientFor' in overrides) {
    const { clientFor } = overrides;
    if (typeof clientFor === 'function') {
      setHafasClientProvider(clientFor);
    } else if (clientFor) {
      setHafasClientProvider((id) => {
        const client = clientFor[id];
        if (!client) throw new Error(`No stub HAFAS client registered for "${id}"`);
        return client;
      });
    } else {
      setHafasClientProvider(null);
    }
  }
  if ('efaFetch' in overrides) {
    setEfaFetch(overrides.efaFetch ?? null);
  }
  if ('now' in overrides) {
    setClock(overrides.now ?? null);
  }
}

export function resetUpstream(): void {
  setHafasClientProvider(null);
  setEfaFetch(null);
  setClock(null);
  resetNetworkHealth();
}
