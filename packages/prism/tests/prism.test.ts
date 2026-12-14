import { expect, it } from 'vitest';
import example from '../spec/example.json' with { type: 'json' };
import { computePrism, mergePrismFacts, type PrismFacts } from '../src/index.js';

const { facts, expected } = example;

it('reproduces both complete profiles, including display values and ZIP coverage', () => {
  expect(computePrism(facts)).toStrictEqual(expected.NJU);
  expect(computePrism(facts, 'PRO')).toStrictEqual(expected.PRO);
});

it('keeps partial ZIP details but never fills a missing map counter with zero', () => {
  const partial = { maps: 1, rounds: 20, tradeKills: 0, kills: 10 };
  for (const rows of [
    [facts, partial],
    [partial, facts],
  ]) {
    const merged = mergePrismFacts(rows);
    expect(merged).toStrictEqual({
      maps: 6,
      rounds: 128,
      kills: 85,
      tradeKills: 15,
      zip: facts.zip,
    });
    const result = computePrism(merged);
    expect(result.zip).toStrictEqual(expected.NJU.zip);
    expect(result.scores.firepower).toBeNull();
    expect(result.scores.sniping).toBeNull();
  }
  const { zip, ...core } = facts;
  expect(computePrism(core).scores).toStrictEqual(expected.NJU.scores);
});

it('leaves zero-denominator scores unavailable even when smoothing is defined', () => {
  const empty = computePrism(mergePrismFacts([]));
  expect(Object.values(empty.scores)).toEqual(Array(7).fill(null));
  const base = { maps: 1, rounds: 20 };
  const result = computePrism({
    ...base,
    tRounds: 0,
    tEarly: 0,
    tFirstKills: 0,
    tTradedFirstDeaths: 0,
    tTradedDeaths: 0,
    kills: 0,
    tradeKills: 0,
    firstKills: 0,
    firstDeaths: 0,
  });
  expect(result.scores).toMatchObject({ entrying: null, opening: null, trading: null });
  const clutch = {
    ...base,
    lastAliveRounds: 2,
    aliveAtPlant: 0,
    plantRounds: 4,
    clutch1: 0,
    clutch2: 0,
    clutch3: 0,
    clutch4: 0,
    clutch5: 0,
    clutchWins: 0,
  };
  expect(computePrism(clutch).scores.closing).toBeNull();
  expect(computePrism({ ...clutch, clutch1: 1, plantRounds: 0 }).scores.closing).toBeNull();
  expect(computePrism({ ...clutch, clutch1: 1 }).scores.closing).toBeTypeOf('number');
});

it('distinguishes absent sniper data, zero production and capped production', () => {
  const base = { maps: 1, rounds: 24, sniperFirstKills: 0, sniperMultiRounds: 0 };
  expect(computePrism(base).scores.sniping).toBeNull();
  expect(computePrism({ ...base, sniperKills: 0 }).scores.sniping).toBe(0);
  const small = computePrism({
    ...base,
    sniperKills: 6,
    sniperFirstKills: 2,
    sniperMultiRounds: 2,
  });
  expect(small.smallSample).toBe(true);
  expect(small.scores.sniping).toBe(60);
  expect(computePrism({ ...base, rounds: 200, sniperKills: 3 }).scores.sniping).toBe(15);
});

it('rejects contradictory facts before merging but tolerates incomplete totals', () => {
  const invalid: Partial<PrismFacts>[] = [
    { damage: 401 },
    { tTradedDeaths: 1 },
    { firstKillWins: 14 },
    { clutchWins: 9 },
    { sniperFirstKills: 4 },
    { economy: { 'ct/full/full': 1 } },
    { zip: { ...facts.zip, effectiveFlashes: 20 } },
  ];
  for (const patch of invalid) {
    expect(() => mergePrismFacts([{ ...facts, ...patch }, facts])).toThrow(RangeError);
  }
  const { responses, ...rest } = facts.zip;
  const invalidZip = { ...rest, unexpected: responses };
  expect(() => computePrism({ ...facts, zip: invalidZip } as unknown as PrismFacts)).toThrow(
    TypeError,
  );
  expect(
    computePrism({ maps: 1, rounds: 20, clutch1: 0, clutchWins: 1 }).scores.closing,
  ).toBeNull();
});
