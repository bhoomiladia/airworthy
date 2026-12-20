/**
 * Airworthy rule DSL — the typed form of an FAA Airworthiness Directive.
 *
 * Every leaf value is `Grounded`: it carries the verbatim AD text (`quote`) that justifies it,
 * and who produced it. The LLM fills these in; a verifier checks each quote against the AD text;
 * the engine (pure code) computes every deadline from the structure.
 *
 * Additions vs. BACKEND.md §6.2 (made before the M1 freeze, driven by the real fixtures in
 * test/fixtures/raw — see HANDOFF.md "Contract deviations"):
 *  - Threshold `beforeFurtherFlight` ("before further flight") and `event` ("at the next oil change").
 *  - Repeat `event` ("thereafter at every oil change").
 *  - Serial filter `suffixIn` ("non-suffix serial number hubs and hubs with suffix E").
 *  - Action `condition` (an action that applies only to some configurations, e.g. "For engines with
 *    an affected cylinder assembly installed") → the obligation is `unknown` until a human confirms.
 */
import { z } from 'zod';

/**
 * FROZEN at the end of M1 (2026-12-20). Do not change the shape of these types.
 * Anything the DSL cannot represent goes into `conditionsNote` / `condition` and human review.
 * A change after the freeze needs a version bump and an entry under "Contract deviations" in HANDOFF.md.
 */
export const DSL_VERSION = '1.0.0';

export const groundedSchema = <T extends z.ZodTypeAny>(value: T) =>
  z.object({
    value,
    quote: z.string().nullable(),
    source: z.enum(['llm', 'human']),
  });

export type Grounded<T> = { value: T; quote: string | null; source: 'llm' | 'human' };

export const componentKindSchema = z.enum(['airframe', 'engine', 'propeller', 'appliance']);
export type ComponentKind = z.infer<typeof componentKindSchema>;

export const serialRangeSchema = z.object({ from: z.string().min(1), to: z.string().min(1) });
/** Inclusive on both ends. */
export type SerialRange = z.infer<typeof serialRangeSchema>;

export const serialFilterSchema = z.object({
  ranges: z.array(serialRangeSchema),
  list: z.array(z.string()),
  allSerials: z.boolean(),
  /** Allowed serial suffix letters; '' means "no suffix". Absent = any suffix. */
  suffixIn: z.array(z.string()).optional(),
});
export type SerialFilter = z.infer<typeof serialFilterSchema>;

export const excludeFilterSchema = z.object({
  ranges: z.array(serialRangeSchema),
  list: z.array(z.string()),
});
export type ExcludeFilter = z.infer<typeof excludeFilterSchema>;

export const applicabilitySchema = z.object({
  componentKind: componentKindSchema,
  /** Normalized uppercase, e.g. "HARTZELL". */
  make: groundedSchema(z.string().min(1)),
  /** "*" = all models of the make. A trailing "*" is a prefix wildcard ("O-360*"). */
  models: groundedSchema(z.array(z.string().min(1)).min(1)),
  serials: groundedSchema(serialFilterSchema).optional(),
  excludes: groundedSchema(excludeFilterSchema).optional(),
  /** Anything the engine cannot check (part numbers, SB tables, dates of manufacture) → forces review, match = 'unknown'. */
  conditionsNote: groundedSchema(z.string().min(1)).optional(),
});
export type Applicability = z.infer<typeof applicabilitySchema>;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'expected YYYY-MM-DD');

export const thresholdSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('hoursAfterEffective'), hours: z.number().nonnegative() }),
  z.object({ kind: z.literal('monthsAfterEffective'), months: z.number().int().nonnegative() }),
  z.object({ kind: z.literal('daysAfterEffective'), days: z.number().int().nonnegative() }),
  z.object({ kind: z.literal('componentTotalHours'), hours: z.number().nonnegative() }),
  z.object({ kind: z.literal('calendarDate'), date: isoDate }),
  /** effective + settings.nextAnnualMonths; always flagged for review. */
  z.object({ kind: z.literal('nextAnnual') }),
  /** Due on the effective date at the hours accrued by then. */
  z.object({ kind: z.literal('beforeFurtherFlight') }),
  /** An event the engine cannot date ("next oil change", "next engine overhaul"). */
  z.object({ kind: z.literal('event'), event: z.string().min(1) }),
]);
export type Threshold = z.infer<typeof thresholdSchema>;

export const logicSchema = z.enum(['first', 'later']);
export type Logic = z.infer<typeof logicSchema>;

export const repeatSchema = z
  .object({
    hours: z.number().positive().optional(),
    months: z.number().int().positive().optional(),
    /** Event-driven recurrence the engine cannot date ("at every oil change"). */
    event: z.string().min(1).optional(),
    logic: logicSchema,
  })
  .refine((r) => r.hours !== undefined || r.months !== undefined || r.event !== undefined, {
    message: 'repeat needs hours, months or event',
  });
export type Repeat = z.infer<typeof repeatSchema>;

export const actionSchema = z.object({
  /** Paragraph-derived id, e.g. "g1" for (g)(1). Unique within the rule. */
  id: z.string().regex(/^[a-z0-9]+$/, 'lowercase paragraph id, e.g. "g1"'),
  description: groundedSchema(z.string().min(1)),
  initial: groundedSchema(z.object({ thresholds: z.array(thresholdSchema).min(1), logic: logicSchema })),
  repeat: groundedSchema(repeatSchema).optional(),
  terminatingActionNote: groundedSchema(z.string().min(1)).optional(),
  /** The action applies only to some configurations → obligation 'unknown' until confirmed. */
  condition: groundedSchema(z.string().min(1)).optional(),
});
export type Action = z.infer<typeof actionSchema>;

export const ruleSchema = z
  .object({
    adNumber: groundedSchema(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'AD number like 2008-13-28')),
    effectiveDate: groundedSchema(isoDate),
    applicability: z.array(applicabilitySchema).min(1),
    actions: z.array(actionSchema).min(1),
  })
  .refine((r) => new Set(r.actions.map((a) => a.id)).size === r.actions.length, {
    message: 'action ids must be unique',
    path: ['actions'],
  });
export type Rule = z.infer<typeof ruleSchema>;

/** Parse untrusted JSON (LLM output, human edits, DB rows) into a Rule. */
export function parseRule(input: unknown): { ok: true; rule: Rule } | { ok: false; issues: string[] } {
  const r = ruleSchema.safeParse(input);
  if (r.success) return { ok: true, rule: r.data };
  return { ok: false, issues: r.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`) };
}
