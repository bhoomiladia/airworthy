/**
 * Extraction accuracy: compares an extracted rule with the fixture target, field by field.
 * Fields: adNumber, effectiveDate; per target applicability entry (matched by kind + make): models, serials,
 * excludes, conditionsNote present; per target action (matched by id): initial thresholds + logic, repeat,
 * condition present, terminatingActionNote present. Extra extracted entries are counted separately.
 */
import type { Rule } from '../../packages/engine/src';

export type FieldScore = { field: string; ok: boolean; expected: unknown; got: unknown };
export type RuleScore = { fields: FieldScore[]; correct: number; total: number; extraApplicability: number; extraActions: number };

const canon = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x));
const sortedUpper = (xs: string[]) => [...xs].map((x) => x.toUpperCase().trim()).sort();
const serialsCanon = (s: { value: { ranges: { from: string; to: string }[]; list: string[]; allSerials?: boolean; suffixIn?: string[] } } | undefined) =>
  s ? canon({ ranges: [...s.value.ranges].sort((a, b) => a.from.localeCompare(b.from)), list: [...s.value.list].sort(), allSerials: s.value.allSerials ?? false, suffixIn: s.value.suffixIn ? [...s.value.suffixIn].sort() : null }) : 'none';
const thresholdsCanon = (a: Rule['actions'][number]) => canon({ t: a.initial.value.thresholds.map((t) => canon(t)).sort(), logic: a.initial.value.thresholds.length > 1 ? a.initial.value.logic : 'single' });
const repeatCanon = (a: Rule['actions'][number]) => (a.repeat ? canon(a.repeat.value) : 'none');

export function scoreRule(target: Rule, got: Rule | null): RuleScore {
  const fields: FieldScore[] = [];
  const add = (field: string, expected: unknown, actual: unknown, ok = canon(expected) === canon(actual)) => fields.push({ field, ok, expected, got: actual });

  add('adNumber', target.adNumber.value, got?.adNumber.value ?? null);
  add('effectiveDate', target.effectiveDate.value, got?.effectiveDate.value ?? null);

  const usedApp = new Set<number>();
  target.applicability.forEach((t, i) => {
    const j = got ? got.applicability.findIndex((g, k) => !usedApp.has(k) && g.componentKind === t.componentKind && g.make.value.toUpperCase() === t.make.value.toUpperCase()) : -1;
    if (j >= 0) usedApp.add(j);
    const g = j >= 0 ? got!.applicability[j]! : null;
    const p = `applicability[${i}]`;
    add(`${p}.models`, sortedUpper(t.models.value), g ? sortedUpper(g.models.value) : null);
    add(`${p}.serials`, serialsCanon(t.serials), g ? serialsCanon(g.serials) : null);
    add(`${p}.excludes`, t.excludes ? canon(t.excludes.value) : 'none', g ? (g.excludes ? canon(g.excludes.value) : 'none') : null);
    add(`${p}.conditionsNote present`, Boolean(t.conditionsNote), g ? Boolean(g.conditionsNote) : null);
  });

  const usedAct = new Set<number>();
  target.actions.forEach((t, i) => {
    const j = got ? got.actions.findIndex((g, k) => !usedAct.has(k) && g.id === t.id) : -1;
    if (j >= 0) usedAct.add(j);
    const g = j >= 0 ? got!.actions[j]! : null;
    const p = `actions[${t.id}]`;
    add(`${p}.initial`, thresholdsCanon(t), g ? thresholdsCanon(g) : null);
    add(`${p}.repeat`, repeatCanon(t), g ? repeatCanon(g) : null);
    add(`${p}.condition present`, Boolean(t.condition), g ? Boolean(g.condition) : null);
    add(`${p}.terminatingActionNote present`, Boolean(t.terminatingActionNote), g ? Boolean(g.terminatingActionNote) : null);
  });

  const correct = fields.filter((f) => f.ok).length;
  return {
    fields,
    correct,
    total: fields.length,
    extraApplicability: got ? got.applicability.length - usedApp.size : 0,
    extraActions: got ? got.actions.length - usedAct.size : 0,
  };
}
