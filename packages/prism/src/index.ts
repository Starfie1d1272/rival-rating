import model from '../spec/prism-2.0/model.json' with { type: 'json' };
import { validate, type PrismFacts, type ZipFacts } from './facts.js';
import {
  adjustedFirepower,
  calibrate,
  clutchStats,
  defaultReference,
  type Reference,
  type Axis,
} from './reference.js';

export { mergePrismFacts, type PrismFacts, type Condition, type ZipFacts } from './facts.js';
export type { Reference, Axis } from './reference.js';
export type PrismResult = ReturnType<typeof computePrism>;

type Count = number | undefined | null;
function rate(numerator: Count, denominator: Count, scale = 1) {
  return numerator == null || !denominator ? null : (scale * numerator) / denominator;
}
function zipDetails(z: Readonly<ZipFacts>) {
  return {
    maps: z.maps,
    rounds: z.rounds,
    tRounds: z.tRounds,
    gunAdr: rate(z.gunDamage, z.rounds),
    netGunAdr: rate(z.gunDamage - z.gunDamageTaken, z.rounds),
    tEarlyContactRate: rate(z.tEarlyContacts, z.tRounds),
    responsesPerRound: rate(z.responses, z.rounds),
    meanContactSeconds: rate(z.contactSeconds, z.contactRounds),
    lateDamageRate: rate(z.lateDamageRounds, z.rounds),
    sniperHeldRate: rate(z.sniperHeldRounds, z.rounds),
    effectiveFlashRate: rate(z.effectiveFlashes, z.flashesThrown),
  };
}

export function computePrism(f: PrismFacts, reference: Reference = defaultReference) {
  if (reference !== 'NJU' && reference !== 'PRO') throw new RangeError('Invalid PRISM reference');
  validate(f);
  const rounds = f.rounds;
  const perRound = (value: Count, scale = 1) => rate(value, rounds, scale);
  const utilityDamage =
    f.heDamage === undefined || f.fireDamage === undefined ? null : f.heDamage + f.fireDamage;
  const proxy = f.damage === undefined || utilityDamage === null ? null : f.damage - utilityDamage;
  const adjusted = adjustedFirepower(f, reference, proxy);

  const firepower = {
    gunKpr: perRound(f.gunKills),
    estimatedGunAdr: perRound(proxy),
    killRate: perRound(f.gunKillRounds),
    multiRate: perRound(f.gunMultiRounds),
    netKillsPer24:
      f.gunKills === undefined || f.gunDeaths === undefined
        ? null
        : perRound(f.gunKills - f.gunDeaths, 24),
    tripleRate: perRound(f.gunTripleRounds),
  };
  const entrying = {
    earlyRate: rate(f.tEarly, f.tRounds),
    openingExchangeRate:
      f.tFirstKills === undefined || f.tTradedFirstDeaths === undefined
        ? null
        : rate(f.tFirstKills + f.tTradedFirstDeaths, f.tRounds),
    otherTradedRate:
      f.tTradedDeaths === undefined || f.tTradedFirstDeaths === undefined
        ? null
        : rate(f.tTradedDeaths - f.tTradedFirstDeaths, f.tRounds),
    tradedFirstDeathRate: rate(f.tTradedFirstDeaths, f.tFirstDeaths),
  };
  const trading = {
    killsPerRound: perRound(f.tradeKills),
    killShare: rate(f.tradeKills, f.kills),
    tradedPerRound: perRound(f.tradedDeaths),
    tradedShare: rate(f.tradedDeaths, f.deaths),
  };
  const duels =
    f.firstKills === undefined || f.firstDeaths === undefined ? null : f.firstKills + f.firstDeaths;
  const opening = {
    attemptRate: perRound(duels),
    successRate: rate(f.firstKills, duels),
    firstKillsPer24: perRound(f.firstKills, 24),
    roundWinRate: rate(f.firstKillWins, f.firstKills),
  };
  const smoothedWinRate = duels
    ? (f.firstKills! + model.openingPriorWins) / (duels + model.openingPriorAttempts)
    : null;
  const clutch = clutchStats(f, reference);
  const closing = {
    lastAliveRate: perRound(f.lastAliveRounds),
    aliveAtPlantRate: rate(f.aliveAtPlant, f.plantRounds),
    winsPer24: perRound(f.clutchWins, 24),
    ...clutch,
    wins: f.clutchWins ?? null,
    attemptRate: perRound(clutch.attempts),
  };
  const smoothedExcess =
    clutch.attempts && clutch.excess !== null
      ? clutch.excess / (clutch.attempts + model.clutchPriorAttempts)
      : null;
  const sniping = {
    killsPer24: perRound(f.sniperKills, 24),
    killShare: rate(f.sniperKills, f.kills),
    firstKillsPer24: perRound(f.sniperFirstKills, 24),
    killRate: perRound(f.sniperKillRounds),
    multiRate: perRound(f.sniperMultiRounds),
  };
  const utility = {
    smokesPerRound: perRound(f.smokesThrown),
    flashesPerRound: perRound(f.flashesThrown),
    damagePerRound: perRound(utilityDamage),
    blindSecondsPerRound: perRound(f.enemyBlindSeconds),
    flashAssistsPer100: perRound(f.flashAssists, 100),
  };

  const signals = {
    firepower: adjusted,
    entrying: [entrying.earlyRate, entrying.openingExchangeRate, entrying.otherTradedRate],
    trading: [trading.killsPerRound, trading.killShare],
    opening: [opening.attemptRate, smoothedWinRate],
    closing: [
      closing.lastAliveRate,
      closing.aliveAtPlantRate,
      closing.attemptRate,
      closing.winsPer24,
      smoothedExcess,
    ],
    sniping: [perRound(f.sniperKills), perRound(f.sniperFirstKills), sniping.multiRate],
    utility: [
      utility.smokesPerRound,
      utility.flashesPerRound,
      utility.damagePerRound,
      utility.blindSecondsPerRound,
      perRound(f.flashAssists),
    ],
  };

  const scores = {} as Record<Axis, number | null>;
  for (const axis of Object.keys(signals) as Axis[]) {
    scores[axis] = rounds ? calibrate(reference, axis, signals[axis]) : null;
  }
  if (scores.sniping !== null && f.sniperKills !== undefined) {
    scores.sniping = Math.min(
      scores.sniping,
      (model.snipingCapMultiplier * f.sniperKills) / Math.max(rounds, model.snipingRoundFloor),
    );
  }
  return {
    version: model.version,
    reference,
    maps: f.maps,
    rounds,
    smallSample: rounds > 0 && rounds < model.minimumReferenceRounds,
    scores,
    signals,
    details: { firepower, entrying, trading, opening, closing, sniping, utility },
    zip: f.zip ? zipDetails(f.zip) : null,
  };
}
