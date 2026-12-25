import { now } from './clock.js';
import type { EfaNetworkId } from './efa/networks.js';
import { UpstreamTimeoutError, type NetworkId } from './hafas/networks.js';

export type AnyNetworkId = NetworkId | EfaNetworkId;

// Cooldown before allowing a single half-open probe against a tripped network.
export const CIRCUIT_COOLDOWN_MS = 180_000;
const CONSECUTIVE_ERROR_THRESHOLD = 2;

type CircuitEntry = {
  consecutiveFailures: number;
  openUntil: number;
  probeInFlight: boolean;
};

const circuits = new Map<AnyNetworkId, CircuitEntry>();
let generation = 0;

export type NetworkCallPermit = {
  recordSuccess(): void;
  recordFailure(err?: unknown): void;
  recordTimeout(): void;
  cancel(): void;
};

export function isNetworkAvailable(id: AnyNetworkId): boolean {
  const entry = circuits.get(id);
  if (!entry || entry.openUntil === 0) return true;
  if (entry.probeInFlight) return false;
  return now() >= entry.openUntil;
}

// Claims permission to query `id`. Returns null while the circuit is open or a
// half-open probe is already in flight. The returned permit is one-shot so a
// straggler cutoff and a late-settling background request can never double-record
// or overwrite circuit state.
export function beginNetworkCall(id: AnyNetworkId): NetworkCallPermit | null {
  const entry = circuits.get(id);
  let isProbe = false;

  if (entry && entry.openUntil > 0) {
    if (entry.probeInFlight || now() < entry.openUntil) return null;
    entry.probeInFlight = true;
    isProbe = true;
  }

  const callGeneration = generation;
  let settled = false;

  return {
    recordSuccess() {
      if (settled || callGeneration !== generation) return;
      settled = true;
      circuits.delete(id);
    },
    recordFailure(err?: unknown) {
      if (settled || callGeneration !== generation) return;
      settled = true;
      recordFailureInternal(id, isProbe, err instanceof UpstreamTimeoutError);
    },
    recordTimeout() {
      if (settled || callGeneration !== generation) return;
      settled = true;
      recordFailureInternal(id, isProbe, true);
    },
    cancel() {
      if (settled || callGeneration !== generation) return;
      settled = true;
      if (isProbe) {
        const current = circuits.get(id);
        if (current) current.probeInFlight = false;
      }
    },
  };
}

function recordFailureInternal(id: AnyNetworkId, isProbe: boolean, isTimeout: boolean): void {
  const entry = circuits.get(id) ?? {
    consecutiveFailures: 0,
    openUntil: 0,
    probeInFlight: false,
  };
  entry.consecutiveFailures += 1;

  if (isProbe) {
    entry.probeInFlight = false;
    entry.openUntil = now() + CIRCUIT_COOLDOWN_MS;
  } else if (isTimeout || entry.consecutiveFailures >= CONSECUTIVE_ERROR_THRESHOLD) {
    entry.openUntil = now() + CIRCUIT_COOLDOWN_MS;
  }

  circuits.set(id, entry);
}

export function resetNetworkHealth(): void {
  generation += 1;
  circuits.clear();
}
