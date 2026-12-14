import schema from '../spec/facts.schema.json' with { type: 'json' };

type Economy = 'pistol' | 'eco' | 'semi' | 'force' | 'full';
export type Condition = `${'t' | 'ct'}/${Economy}/${Economy}`;
type Histogram = Partial<Record<Condition, number>>;
// Infer literal keys once so emitted declarations need no JSON module resolution.
function keys<T extends object>(record: T): (keyof T)[] {
  return Object.keys(record) as (keyof T)[];
}

const counters = keys(schema.properties).filter((key) => key !== 'economy' && key !== 'zip');
const zipCounters = keys(schema.properties.zip.properties);
type Counter = (typeof counters)[number];
export type ZipFacts = Record<(typeof zipCounters)[number], number>;
export type PrismFacts = Readonly<
  {
    maps: number;
    rounds: number;
    economy?: Readonly<Histogram>;
    zip?: Readonly<ZipFacts>;
  } & Partial<Record<Counter, number>>
>;

const conditionPattern = new RegExp(schema.properties.economy.propertyNames.pattern);

function checkSubset(field: string, part: number | undefined, total: number | undefined) {
  if (part !== undefined && total !== undefined && part > total) {
    throw new RangeError(`PRISM ${field} exceeds its total`);
  }
}

function checkCount(key: string, value: number) {
  if (
    !Number.isFinite(value) ||
    value < 0 ||
    (!key.endsWith('Seconds') && !Number.isSafeInteger(value))
  )
    throw new RangeError(`Invalid PRISM value for ${key}`);
}

export function validate(facts: PrismFacts) {
  if (facts.maps === undefined || facts.rounds === undefined) {
    throw new TypeError('PRISM requires maps and rounds');
  }
  for (const key of Object.keys(facts)) {
    if (!Object.hasOwn(schema.properties, key)) throw new TypeError(`Unknown PRISM field: ${key}`);
  }
  for (const key of counters) {
    const value = facts[key];
    if (value !== undefined) checkCount(key, value);
  }
  if (
    (facts.rounds > 0 && (!facts.maps || facts.maps > facts.rounds)) ||
    (facts.tRounds ?? 0) > facts.rounds
  ) {
    throw new RangeError('Invalid map or round coverage');
  }
  checkSubset('utility damage', (facts.heDamage ?? 0) + (facts.fireDamage ?? 0), facts.damage);
  checkSubset('tTradedFirstDeaths', facts.tTradedFirstDeaths, facts.tTradedDeaths);
  checkSubset('tTradedFirstDeaths', facts.tTradedFirstDeaths, facts.tFirstDeaths);
  checkSubset('firstKillWins', facts.firstKillWins, facts.firstKills);
  checkSubset('sniperFirstKills', facts.sniperFirstKills, facts.sniperKills);
  checkSubset('sniperKillRounds', facts.sniperKillRounds, facts.sniperKills);
  checkSubset('sniperMultiRounds', facts.sniperMultiRounds, facts.sniperKillRounds);
  checkSubset('tradeKills', facts.tradeKills, facts.kills);
  checkSubset('tradedDeaths', facts.tradedDeaths, facts.deaths);
  checkSubset('aliveAtPlant', facts.aliveAtPlant, facts.plantRounds);
  const attempts = [facts.clutch1, facts.clutch2, facts.clutch3, facts.clutch4, facts.clutch5];
  if (attempts.every((count) => count !== undefined)) {
    checkSubset(
      'clutchWins',
      facts.clutchWins,
      attempts.reduce((sum, count) => sum + count, 0),
    );
  }
  if (facts.economy !== undefined) {
    if (Array.isArray(facts.economy) || typeof facts.economy !== 'object' || !facts.economy) {
      throw new TypeError('Invalid economy histogram');
    }
    let total = 0;
    let t = 0;
    for (const [key, count] of Object.entries(facts.economy)) {
      if (!conditionPattern.test(key)) throw new RangeError(`Invalid economy condition: ${key}`);
      checkCount(key, count);
      total += count;
      if (key.startsWith('t/')) t += count;
    }
    if (total !== facts.rounds || (facts.tRounds !== undefined && t !== facts.tRounds))
      throw new RangeError('Economy coverage mismatch');
  }
  if (facts.zip !== undefined) {
    const z = facts.zip;
    if (
      Object.keys(z).length !== zipCounters.length ||
      !zipCounters.every((key) => Object.hasOwn(z, key))
    )
      throw new TypeError('Invalid ZIP fields');
    for (const key of zipCounters) checkCount(key, z[key]);
    if (
      !z.maps ||
      z.maps > z.rounds ||
      z.maps > facts.maps ||
      z.rounds > facts.rounds ||
      (facts.tRounds !== undefined && z.tRounds > facts.tRounds) ||
      z.tRounds > z.rounds ||
      z.effectiveFlashes > z.flashesThrown ||
      z.contactRounds > z.rounds ||
      z.tEarlyContacts > z.tRounds ||
      z.lateDamageRounds > z.rounds ||
      z.sniperHeldRounds > z.rounds
    )
      throw new RangeError('Invalid ZIP coverage');
  }
}

// An absent core counter on any observed map makes the combined counter unknown.
export function mergePrismFacts(records: readonly PrismFacts[]): PrismFacts {
  const totals: Partial<Record<Counter, number>> = {};
  let economy: Histogram | undefined = {};
  let zip: ZipFacts | undefined;
  let observed = false;
  for (const row of records) {
    validate(row);
    if (!row.rounds) continue;
    for (const key of counters) {
      const value = row[key];
      if (value === undefined) delete totals[key];
      else if (!observed || totals[key] !== undefined) totals[key] = (totals[key] ?? 0) + value;
    }
    observed = true;
    if (!row.economy) economy = undefined;
    else if (economy) {
      for (const key of Object.keys(row.economy) as Condition[]) {
        economy[key] = (economy[key] ?? 0) + (row.economy[key] ?? 0);
      }
    }
    if (row.zip) {
      if (!zip) zip = { ...row.zip };
      else for (const key of zipCounters) zip[key] += row.zip[key];
    }
  }
  return {
    maps: 0,
    rounds: 0,
    ...totals,
    ...(economy && observed ? { economy } : {}),
    ...(zip ? { zip } : {}),
  };
}
