import { EFA_NETWORKS, type EfaNetworkId } from './efa/networks.js';
import { searchEfaNetwork } from './efa/search.js';
import { metresBetween } from './hafas/geo.js';
import { NETWORKS, UpstreamTimeoutError, type NetworkId } from './hafas/networks.js';
import { primeStopCoordinates } from './hafas/resolve.js';
import {
  resolveHafasCandidates,
  searchHafasNetwork,
  type RawHafasCandidate,
} from './hafas/search.js';
import { beginNetworkCall, type AnyNetworkId, type NetworkCallPermit } from './health.js';
import { type Candidate, SAME_STOP_METRES } from './searchCandidate.js';
import { tokenize } from './searchText.js';
import type { StationSearchResult } from '../types/index.js';

const MAX_RESULTS = 15;
// Cap total stop-search wait so hanging networks never stall autocomplete.
// Once a majority of dispatched networks have answered, give remaining
// stragglers only a short grace window before merging and returning.
const SEARCH_BUDGET_MS = 1_500;
const STRAGGLER_GRACE_MS = 300;

type DispatchedTask = {
  id: AnyNetworkId;
  permit: NetworkCallPermit;
  settled: boolean;
  run(signal: AbortSignal): Promise<() => void>;
};

async function gatherCandidates(
  query: string,
  tokens: string[],
): Promise<{ hafas: Candidate[]; efa: Candidate[] }> {
  const hafasResults = new Map<NetworkId, RawHafasCandidate[] | null>();
  const efaResults = new Map<EfaNetworkId, Candidate[] | null>();
  const dispatched: DispatchedTask[] = [];

  for (const network of NETWORKS) {
    const permit = beginNetworkCall(network.id);
    if (!permit) {
      hafasResults.set(network.id, null);
      continue;
    }
    dispatched.push({
      id: network.id,
      permit,
      settled: false,
      async run(signal) {
        const candidates = await searchHafasNetwork(network, query, tokens, signal);
        return () => hafasResults.set(network.id, candidates);
      },
    });
  }

  for (const network of EFA_NETWORKS) {
    const permit = beginNetworkCall(network.id);
    if (!permit) {
      efaResults.set(network.id, null);
      continue;
    }
    dispatched.push({
      id: network.id,
      permit,
      settled: false,
      async run(signal) {
        const candidates = await searchEfaNetwork(network, query, tokens, signal);
        return () => efaResults.set(network.id, candidates);
      },
    });
  }

  if (dispatched.length === 0) {
    return { hafas: [], efa: [] };
  }

  const quorum = Math.ceil(dispatched.length / 2);
  const cutoffController = new AbortController();

  await new Promise<void>((resolve) => {
    let finished = false;
    let settledCount = 0;
    let answeredCount = 0;
    let graceTimer: ReturnType<typeof setTimeout> | undefined;

    const finish = (timedOut: boolean) => {
      if (finished) return;
      finished = true;
      clearTimeout(budgetTimer);
      if (graceTimer) clearTimeout(graceTimer);

      if (timedOut) {
        for (const task of dispatched) {
          if (task.settled) continue;
          task.settled = true;
          task.permit.recordTimeout();
          console.warn(`[search] ${task.id} timed out (straggler cutoff)`);
        }
        cutoffController.abort(new UpstreamTimeoutError(SEARCH_BUDGET_MS));
      }
      resolve();
    };

    const budgetTimer = setTimeout(() => finish(true), SEARCH_BUDGET_MS);

    for (const task of dispatched) {
      Promise.resolve()
        .then(() => task.run(cutoffController.signal))
        .then(
          (commitResult) => {
            if (finished || task.settled) return;
            task.settled = true;
            commitResult();
            task.permit.recordSuccess();
            settledCount += 1;
            answeredCount += 1;
            if (settledCount === dispatched.length) {
              finish(false);
            } else if (!graceTimer && answeredCount >= quorum) {
              graceTimer = setTimeout(() => finish(true), STRAGGLER_GRACE_MS);
            }
          },
          (err: unknown) => {
            if (finished || task.settled) return;
            task.settled = true;
            task.permit.recordFailure(err);
            console.warn(`[search] ${task.id} failed:`, err instanceof Error ? err.message : err);
            settledCount += 1;
            if (settledCount === dispatched.length) {
              finish(false);
            }
          },
        );
    }
  });

  return {
    hafas: resolveHafasCandidates(hafasResults),
    efa: EFA_NETWORKS.flatMap((network) => efaResults.get(network.id) ?? []),
  };
}

export async function searchStops(query: string): Promise<StationSearchResult[]> {
  const tokens = tokenize(query);
  const { hafas, efa } = await gatherCandidates(query, tokens);

  // The four EFA networks exist specifically to cover the one real gap in
  // HAFAS's index (see THINGS_TO_KNOW.md): inside their area they have every
  // local bus and tram, where a HAFAS network only has thin, rail-only
  // fallback entries. So an EFA result always wins a same-stop duplicate,
  // regardless of either source's own area-based ranking.
  const hafasFiltered = hafas.filter(
    (h) => !efa.some((e) => metresBetween(h.coordinates, e.coordinates) <= SAME_STOP_METRES),
  );
  const all = [...efa, ...hafasFiltered];

  // Each source's own fuzzy matching pads its answer with loosely related
  // stops ("Berliner Straße" for "Berlin"). This has to run once, across
  // both sources together — deciding it per source would let one source's
  // noise back in whenever only the other source had a real match.
  const matching = all.filter((c) => c.matchesQuery);
  const pool = matching.length > 0 ? matching : all;

  const kept: Candidate[] = [];
  for (const candidate of pool.sort((a, b) => a.priority - b.priority || a.rank - b.rank)) {
    const duplicate = kept.some(
      (k) =>
        k.sourceLabel !== candidate.sourceLabel &&
        metresBetween(k.coordinates, candidate.coordinates) <= SAME_STOP_METRES,
    );
    if (!duplicate) kept.push(candidate);
  }

  kept.sort((a, b) => a.rank - b.rank);

  const results = kept.slice(0, MAX_RESULTS);
  for (const c of results) {
    primeStopCoordinates(c.stopId, c.coordinates);
  }

  return results.map((c) => ({
    evaNo: c.stopId,
    name: c.name,
    network: c.sourceLabel,
    latitude: c.coordinates.latitude,
    longitude: c.coordinates.longitude,
  }));
}
