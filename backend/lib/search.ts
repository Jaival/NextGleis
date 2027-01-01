import { EFA_NETWORKS, type EfaNetworkId } from './efa/networks.js';
import { isClientEfaError } from './efa/request.js';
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
import { isClientHafasError, isHafasError, isRequestCausedHafasError } from './http.js';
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
  commitEmpty(): void;
  run(signal: AbortSignal): Promise<() => void>;
};

type CutoffReason = 'complete' | 'grace' | 'budget';

async function gatherCandidates(
  query: string,
  tokens: string[],
): Promise<{ hafas: Candidate[]; efa: Candidate[]; answeredCount: number; partial: boolean }> {
  const hafasResults = new Map<NetworkId, RawHafasCandidate[] | null>();
  const efaResults = new Map<EfaNetworkId, Candidate[] | null>();
  const dispatched: DispatchedTask[] = [];
  const totalNetworks = NETWORKS.length + EFA_NETWORKS.length;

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
      commitEmpty: () => hafasResults.set(network.id, []),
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
      commitEmpty: () => efaResults.set(network.id, []),
      async run(signal) {
        const candidates = await searchEfaNetwork(network, query, tokens, signal);
        return () => efaResults.set(network.id, candidates);
      },
    });
  }

  if (dispatched.length === 0) {
    return { hafas: [], efa: [], answeredCount: 0, partial: true };
  }

  const quorum = Math.ceil(dispatched.length / 2);
  const cutoffController = new AbortController();
  let answeredCount = 0;

  await new Promise<void>((resolve) => {
    let finished = false;
    let settledCount = 0;
    let graceTimer: ReturnType<typeof setTimeout> | undefined;

    const finish = (reason: CutoffReason) => {
      if (finished) return;
      finished = true;
      clearTimeout(budgetTimer);
      if (graceTimer) clearTimeout(graceTimer);

      if (reason !== 'complete') {
        for (const task of dispatched) {
          if (task.settled) continue;
          task.settled = true;
          if (reason === 'budget') {
            // Counts toward the consecutive-failure threshold (2), so one slow
            // query never opens a circuit, while persistently hanging networks
            // still trip and stop stalling subsequent searches.
            task.permit.recordTimeout();
            console.warn(`[search] ${task.id} timed out (budget cutoff)`);
          } else {
            // Cancel without tripping the circuit or leaving background timers
            // alive past the HTTP response (which would freeze/resume on Vercel
            // and falsely trip healthy networks).
            task.permit.cancel();
            console.warn(`[search] ${task.id} cut off (grace window)`);
          }
        }
        cutoffController.abort(new UpstreamTimeoutError(SEARCH_BUDGET_MS));
      }
      resolve();
    };

    const budgetTimer = setTimeout(() => finish('budget'), SEARCH_BUDGET_MS);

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
              finish('complete');
            } else if (!graceTimer && answeredCount >= quorum) {
              graceTimer = setTimeout(() => finish('grace'), STRAGGLER_GRACE_MS);
            }
          },
          (err: unknown) => {
            if (finished || task.settled) return;
            task.settled = true;
            if (isHafasError(err) && err.code === 'NOT_FOUND') {
              // HAFAS maps "no results found" (NO_MATCH) to NOT_FOUND: the
              // server answered cleanly with an empty list.
              task.commitEmpty();
              task.permit.recordSuccess();
              answeredCount += 1;
            } else if (isClientHafasError(err)) {
              task.permit.recordSuccess();
            } else if (isRequestCausedHafasError(err) || isClientEfaError(err)) {
              task.permit.cancel();
              console.warn(`[search] ${task.id} failed:`, err instanceof Error ? err.message : err);
            } else {
              task.permit.recordFailure(err);
              console.warn(`[search] ${task.id} failed:`, err instanceof Error ? err.message : err);
            }
            settledCount += 1;
            if (settledCount === dispatched.length) {
              finish('complete');
            } else if (!graceTimer && answeredCount >= quorum) {
              graceTimer = setTimeout(() => finish('grace'), STRAGGLER_GRACE_MS);
            }
          },
        );
    }
  });

  return {
    hafas: resolveHafasCandidates(hafasResults),
    efa: EFA_NETWORKS.flatMap((network) => efaResults.get(network.id) ?? []),
    answeredCount,
    partial: answeredCount < totalNetworks,
  };
}

export type StopSearchOutcome = {
  results: StationSearchResult[];
  partial: boolean;
};

export async function searchStopsDetailed(query: string): Promise<StopSearchOutcome> {
  const tokens = tokenize(query);
  const { hafas, efa, answeredCount, partial } = await gatherCandidates(query, tokens);

  if (answeredCount === 0) {
    throw new UpstreamTimeoutError(SEARCH_BUDGET_MS);
  }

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

  return {
    results: results.map((c) => ({
      evaNo: c.stopId,
      name: c.name,
      network: c.sourceLabel,
      latitude: c.coordinates.latitude,
      longitude: c.coordinates.longitude,
    })),
    partial,
  };
}
