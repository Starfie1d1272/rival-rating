import model from '../spec/prism-2.0/model.json' with { type: 'json' };
import nju from '../spec/prism-2.0/nju.json' with { type: 'json' };
import pro from '../spec/prism-2.0/pro.json' with { type: 'json' };
import type { PrismFacts } from './facts.js';

const references = { NJU: nju, PRO: pro };
export type Reference = 'NJU' | 'PRO';
export type Axis =
  'firepower' | 'entrying' | 'trading' | 'opening' | 'closing' | 'sniping' | 'utility';
export const defaultReference = model.defaultReference as Reference;
type Metric = number | null;

// Lower and upper insertion points sum to twice the midrank, including ties.
function rank2(sorted: number[], key: number) {
  function bound(upper: boolean) {
    let lo = 0,
      hi = sorted.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      const value = sorted[mid]!;
      if (value < key || (upper && value === key)) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
  return bound(false) + bound(true);
}

export function calibrate(reference: Reference, axis: Axis, metrics: Metric[]) {
  if (metrics.includes(null)) return null;
  const { samples, axes } = references[reference];
  const { weights, inputs, composite } = axes[axis];
  const key = weights.reduce((sum, weight, i) => {
    const signal = Math.floor(metrics[i]! * model.keyScale + 0.5);
    return sum + weight * rank2(inputs[i]!, signal);
  }, 0);
  return (100 * rank2(composite, key)) / (2 * samples);
}

export function adjustedFirepower(
  f: PrismFacts,
  reference: Reference,
  proxy: number | null,
): [Metric, Metric] {
  if (!f.rounds || !f.economy) return [null, null];
  const economy: Record<string, number[]> = references[reference].economy;
  const all = economy.all!;
  let damage = 0,
    kills = 0;
  // Deterministic accumulation even if consumers serialized keys in different orders.
  for (const [key, count] of Object.entries(f.economy).sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0,
  )) {
    const row = economy[key] ?? economy[key.split('/')[0]!]!;
    damage += (count * row[1]!) / row[0]!;
    kills += (count * row[2]!) / row[0]!;
  }
  return [
    proxy === null ? null : all[1]! / all[0]! + (proxy - damage) / f.rounds,
    f.gunKills === undefined ? null : all[2]! / all[0]! + (f.gunKills - kills) / f.rounds,
  ];
}

export function clutchStats(f: PrismFacts, reference: Reference) {
  const counts = [f.clutch1, f.clutch2, f.clutch3, f.clutch4, f.clutch5];
  let attempts = 0,
    expectedWins = 0;
  for (const [i, count] of counts.entries()) {
    if (count === undefined) return { attempts: null, expectedWins: null, excess: null };
    const prior = references[reference].clutch[i]!;
    attempts += count;
    expectedWins += (count * prior[0]!) / prior[1]!;
  }
  const excess = f.clutchWins === undefined ? null : f.clutchWins - expectedWins;
  return { attempts, expectedWins, excess };
}
