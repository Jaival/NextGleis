import type { JourneyPage } from '../../types/index.js';
import { locateEfa } from '../efa/resolve.js';
import type { EfaStopRef } from '../efa/stopId.js';
import { beginNetworkCall, isNetworkAvailable } from '../health.js';
import { isClientHafasError, isHafasError, isRequestCausedHafasError } from '../http.js';
import type { Coordinates } from './geo.js';
import {
  clientFor,
  isNetworkId,
  networkById,
  NETWORKS,
  ownerOf,
  UpstreamTimeoutError,
  withoutLongDistance,
  withTimeout,
  type NetworkId,
} from './networks.js';
import { toJourney } from './normalize.js';
import {
  EndpointLocateError,
  findEfaInNetwork,
  findInNetwork,
  StopNotFoundError,
} from './resolve.js';
import type { StopRef } from './stopId.js';

const JOURNEY_RESULTS = 5;
// Long cross-country searches are slow upstream: RMV took ~7.6s for
// Frankfurt → Kiel.
const JOURNEYS_TIMEOUT_MS = 12_000;
// If the first cross-network candidate hasn't answered within this window,
// launch the second candidate in parallel so a stalled upstream never stalls
// routing for the full 12 s timeout.
const HEDGE_DELAY_MS = 1_200;
const MAX_CONCURRENT_HEDGES = 2;

const FALLBACK_NETWORKS: readonly NetworkId[] = NETWORKS.filter((n) => n.fallbackRank !== undefined)
  .sort((a, b) => (a.fallbackRank ?? 0) - (b.fallbackRank ?? 0))
  .map((n) => n.id);

export type JourneyEndpoint =
  | { kind: 'hafas'; ref: StopRef; coordinates?: Coordinates }
  | { kind: 'efa'; ref: EfaStopRef; coordinates?: Coordinates };

type ResolvedEndpoint =
  | { kind: 'hafas'; ref: StopRef; coordinates?: Coordinates }
  | { kind: 'efa'; ref: EfaStopRef; coordinates: Coordinates };

class HedgeAbortedError extends Error {
  constructor() {
    super('Hedged routing attempt cancelled');
    this.name = 'HedgeAbortedError';
  }
}

// A page ref only means something to the network that issued it (it's that
// server's own continuation context), so the network travels with it:
// "rmv:<hafas ref>".
export type PageRef = { network: NetworkId; ref: string };

export function parsePageRef(raw: string): PageRef | null {
  const separator = raw.indexOf(':');
  const network = raw.slice(0, separator);
  const ref = raw.slice(separator + 1);
  if (separator === -1 || !isNetworkId(network) || !ref) return null;
  return { network, ref };
}

function formatPageRef(network: NetworkId, ref: string | undefined): string | undefined {
  return ref ? `${network}:${ref}` : undefined;
}

// Either a point in time (leave after it, or arrive before it with
// `arrival`), or a step from a page already shown. Without either, HAFAS
// searches from now.
export type JourneyQuery =
  { when?: Date; arrival: boolean } | { earlier: PageRef } | { later: PageRef };

export type JourneyOptions = {
  // Leave out what the Deutschlandticket doesn't cover.
  regionalOnly: boolean;
  // The least time to change trains; 0 leaves it to the network.
  minChangeMinutes: number;
  // The most changes a connection may have; absent means no limit.
  maxChanges?: number;
};

function timeOptions(query: JourneyQuery) {
  if ('earlier' in query) return { earlierThan: query.earlier.ref };
  if ('later' in query) return { laterThan: query.later.ref };
  if (!query.when) return {};
  return query.arrival ? { arrival: query.when } : { departure: query.when };
}

async function ensureEfaCoordinates(endpoint: JourneyEndpoint): Promise<ResolvedEndpoint> {
  if (endpoint.kind === 'hafas') return endpoint;
  const coordinates = endpoint.coordinates ?? (await locateEfa(endpoint.ref));
  return { kind: 'efa', ref: endpoint.ref, coordinates };
}

function resolveInNetwork(endpoint: ResolvedEndpoint, target: NetworkId): Promise<StopRef> {
  return endpoint.kind === 'hafas'
    ? findInNetwork(endpoint.ref, target, endpoint.coordinates)
    : findEfaInNetwork(endpoint.ref, target, endpoint.coordinates);
}

function withAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    promise.catch(() => {});
    return Promise.reject(signal.reason instanceof Error ? signal.reason : new HedgeAbortedError());
  }
  let onAbort: (() => void) | undefined;
  const aborted = new Promise<never>((_, reject) => {
    onAbort = () =>
      reject(signal.reason instanceof Error ? signal.reason : new HedgeAbortedError());
    signal.addEventListener('abort', onAbort, { once: true });
  });
  promise.catch(() => {});
  return Promise.race([promise, aborted]).finally(() => {
    if (onAbort) signal.removeEventListener('abort', onAbort);
  });
}

type AttemptOutcome =
  | { kind: 'found'; page: JourneyPage }
  | { kind: 'empty' }
  | { kind: 'skip' }
  | { kind: 'aborted' }
  | { kind: 'error'; error: unknown };

async function attemptNetwork(
  network: NetworkId,
  from: ResolvedEndpoint,
  to: ResolvedEndpoint,
  query: JourneyQuery,
  options: JourneyOptions,
  isPage: boolean,
  signal?: AbortSignal,
): Promise<AttemptOutcome> {
  const client = clientFor(network);
  if (!client.journeys) return { kind: 'skip' };

  // Page refs (`earlier`/`later`) only work on the issuing network, so always
  // try it even if a stop-search circuit opened it; normal candidate routing
  // skips unavailable networks immediately.
  const permit = beginNetworkCall(network);
  if (!permit && !isPage) {
    return { kind: 'skip' };
  }

  try {
    const [origin, destination] = await withAbort(
      Promise.all([resolveInNetwork(from, network), resolveInNetwork(to, network)]),
      signal,
    );
    const result = await withTimeout(
      client.journeys(origin.id, destination.id, {
        ...timeOptions(query),
        ...(options.regionalOnly ? { products: withoutLongDistance(network) } : {}),
        transferTime: options.minChangeMinutes,
        ...(options.maxChanges !== undefined ? { transfers: options.maxChanges } : {}),
        results: JOURNEY_RESULTS,
        stopovers: false,
        remarks: true,
        tickets: false,
        polylines: false,
      }),
      JOURNEYS_TIMEOUT_MS,
      signal,
    );
    permit?.recordSuccess();
    const journeys = (result.journeys ?? []).flatMap(
      (journey, index) => toJourney(journey, index, network) ?? [],
    );
    if (journeys.length > 0 || isPage) {
      return {
        kind: 'found',
        page: {
          journeys,
          earlierRef: formatPageRef(network, result.earlierRef),
          laterRef: formatPageRef(network, result.laterRef),
        },
      };
    }
    return { kind: 'empty' };
  } catch (err) {
    if (err instanceof HedgeAbortedError || signal?.aborted) {
      permit?.cancel();
      return { kind: 'aborted' };
    }
    if (err instanceof EndpointLocateError) {
      // `locate()` already attributed the failure to the endpoint's own
      // network; never blame this routing candidate for it.
      permit?.cancel();
      return { kind: 'error', error: err.cause };
    }
    if (err instanceof StopNotFoundError) {
      // A missing stop does not mean the routing server is down; never trip
      // the circuit breaker on it.
      permit?.cancel();
      return { kind: 'error', error: err };
    }
    if (isClientHafasError(err)) {
      // HAFAS answered cleanly with a semantic error (e.g. H890 no connection,
      // H895 stops too close, H9380 same station) — the server is healthy.
      permit?.recordSuccess();
      // Some networks answer "no direct connection" with H890 instead of an
      // empty list. For the rider that is a result, not a failed search.
      if (options.maxChanges !== undefined && isHafasError(err) && err.hafasCode === 'H890') {
        return { kind: 'empty' };
      }
      return { kind: 'error', error: err };
    }
    if (isPage || isRequestCausedHafasError(err)) {
      // Caller-supplied page refs and request-caused HAFAS protocol errors
      // (e.g. PARSE, timetable-change codes, unmapped codes) must not trip the
      // shared circuit breaker; real server outages (S1, R0007, AUTH) still do.
      permit?.cancel();
      return { kind: 'error', error: err };
    }
    permit?.recordFailure(err);
    return { kind: 'error', error: err };
  }
}

function endpointHafasNetwork(endpoint: ResolvedEndpoint): NetworkId | undefined {
  return endpoint.kind === 'hafas' ? endpoint.ref.network : ownerOf(endpoint.coordinates);
}

function crossNetworkCandidates(from: ResolvedEndpoint, to: ResolvedEndpoint): NetworkId[] {
  const endpointHafas: NetworkId[] = [];
  const fromNetwork = endpointHafasNetwork(from);
  const toNetwork = endpointHafasNetwork(to);
  if (fromNetwork) endpointHafas.push(fromNetwork);
  if (toNetwork && !endpointHafas.includes(toNetwork)) {
    endpointHafas.push(toNetwork);
  }

  // Prioritize Germany-wide networks (`fallbackRank`) ahead of local-only
  // networks (`vbb`, `invg`, `rsag`, `sbahn-muenchen`, ...), keeping endpoint
  // networks first within the Germany-wide tier so natively known stops need
  // fewer lookups.
  const endpointFallback = endpointHafas.filter((id) => networkById(id).fallbackRank !== undefined);
  const endpointLocal = endpointHafas.filter((id) => networkById(id).fallbackRank === undefined);
  const otherFallback = FALLBACK_NETWORKS.filter((id) => !endpointFallback.includes(id));

  return [...endpointFallback, ...otherFallback, ...endpointLocal].filter(isNetworkAvailable);
}

function runHedged(
  networks: readonly NetworkId[],
  run: (network: NetworkId, signal: AbortSignal) => Promise<AttemptOutcome>,
): Promise<JourneyPage> {
  return new Promise<JourneyPage>((resolve, reject) => {
    let nextIndex = 0;
    const inFlight = new Set<AbortController>();
    let hedgeTimer: ReturnType<typeof setTimeout> | undefined;
    let done = false;
    let sawEmpty = false;
    let lastError: unknown;

    const clearHedgeTimer = () => {
      if (hedgeTimer !== undefined) {
        clearTimeout(hedgeTimer);
        hedgeTimer = undefined;
      }
    };

    const abortAll = () => {
      for (const controller of inFlight) controller.abort(new HedgeAbortedError());
      inFlight.clear();
    };

    const finishIfExhausted = () => {
      if (done || inFlight.size > 0 || nextIndex < networks.length) return;
      done = true;
      clearHedgeTimer();
      if (sawEmpty) {
        resolve({ journeys: [] });
      } else if (lastError !== undefined) {
        reject(lastError);
      } else {
        resolve({ journeys: [] });
      }
    };

    const scheduleHedge = () => {
      if (
        done ||
        hedgeTimer !== undefined ||
        inFlight.size === 0 ||
        inFlight.size >= MAX_CONCURRENT_HEDGES ||
        nextIndex >= networks.length
      ) {
        return;
      }
      hedgeTimer = setTimeout(() => {
        hedgeTimer = undefined;
        launchNext();
      }, HEDGE_DELAY_MS);
    };

    const launchNext = () => {
      while (!done && nextIndex < networks.length) {
        const network = networks[nextIndex++]!;
        if (!isNetworkAvailable(network)) continue;
        if (!clientFor(network).journeys) continue;

        const controller = new AbortController();
        inFlight.add(controller);

        Promise.resolve()
          .then(() => run(network, controller.signal))
          .then(
            (outcome) => {
              inFlight.delete(controller);
              if (done) return;
              if (outcome.kind === 'found') {
                done = true;
                clearHedgeTimer();
                abortAll();
                resolve(outcome.page);
                return;
              }
              if (outcome.kind === 'empty') {
                sawEmpty = true;
              } else if (outcome.kind === 'error') {
                lastError = outcome.error;
              }
              clearHedgeTimer();
              if (inFlight.size < MAX_CONCURRENT_HEDGES && nextIndex < networks.length) {
                launchNext();
              }
              finishIfExhausted();
            },
            (err: unknown) => {
              inFlight.delete(controller);
              if (done) return;
              lastError = err;
              clearHedgeTimer();
              if (inFlight.size < MAX_CONCURRENT_HEDGES && nextIndex < networks.length) {
                launchNext();
              }
              finishIfExhausted();
            },
          );

        scheduleHedge();
        return;
      }

      finishIfExhausted();
    };

    launchNext();
  });
}

// HAFAS only routes between stops of one network, so both ends are first
// expressed in the same one. A step to earlier or later connections has to go
// back to whichever network answered the first page.
// A page step has to repeat the options of the first search: HAFAS applies them
// per request, not from the continuation ref.
export async function findJourneys(
  from: JourneyEndpoint,
  to: JourneyEndpoint,
  query: JourneyQuery,
  options: JourneyOptions = { regionalOnly: false, minChangeMinutes: 0 },
): Promise<JourneyPage> {
  const [resolvedFrom, resolvedTo] = await Promise.all([
    ensureEfaCoordinates(from),
    ensureEfaCoordinates(to),
  ]);

  const page = 'earlier' in query ? query.earlier : 'later' in query ? query.later : null;
  if (page) {
    const outcome = await attemptNetwork(
      page.network,
      resolvedFrom,
      resolvedTo,
      query,
      options,
      true,
    );
    if (outcome.kind === 'found') return outcome.page;
    if (outcome.kind === 'error') throw outcome.error;
    return { journeys: [] };
  }

  // Same-network trip (including two EFA stops that share a HAFAS area owner,
  // e.g. Munich MVV stops covered by `sbahn-muenchen`): prefer that owning
  // network directly without racing a rail-only fallback against it so local
  // transit is preserved. If it is circuit-broken, fails, or returns empty,
  // fall back to available Germany-wide networks with hedging.
  const fromOwner = endpointHafasNetwork(resolvedFrom);
  const toOwner = endpointHafasNetwork(resolvedTo);
  const sharedOwner = fromOwner && fromOwner === toOwner ? fromOwner : undefined;

  if (sharedOwner) {
    const own = sharedOwner;
    let ownError: unknown;
    let ownEmpty = false;
    if (isNetworkAvailable(own)) {
      const outcome = await attemptNetwork(own, resolvedFrom, resolvedTo, query, options, false);
      if (outcome.kind === 'found') return outcome.page;
      if (outcome.kind === 'empty') ownEmpty = true;
      else if (outcome.kind === 'error') ownError = outcome.error;
    }

    const fallbacks = FALLBACK_NETWORKS.filter((id) => id !== own && isNetworkAvailable(id));
    if (fallbacks.length > 0) {
      try {
        const pageResult = await runHedged(fallbacks, (network, signal) =>
          attemptNetwork(network, resolvedFrom, resolvedTo, query, options, false, signal),
        );
        if (pageResult.journeys.length > 0 || ownEmpty) return pageResult;
      } catch (err) {
        if (!ownEmpty) throw ownError ?? err;
      }
    }
    if (ownEmpty) return { journeys: [] };
    if (ownError !== undefined) throw ownError;
    throw new UpstreamTimeoutError(JOURNEYS_TIMEOUT_MS);
  }

  const candidates = crossNetworkCandidates(resolvedFrom, resolvedTo);
  if (candidates.length === 0) {
    throw new UpstreamTimeoutError(JOURNEYS_TIMEOUT_MS);
  }
  return runHedged(candidates, (network, signal) =>
    attemptNetwork(network, resolvedFrom, resolvedTo, query, options, false, signal),
  );
}
