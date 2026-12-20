/**
 * Extraction prompt: instructions, the rule schema, two worked examples from the fixture set, then the AD.
 * The model only transcribes; it never computes a deadline. Examples are skipped when they are the AD itself.
 */
import examples from './examples.generated.json';
import { adSections } from './sections';

export const LLM_MODEL = 'claude-sonnet-5-5';

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

const SCHEMA = `G<T> = { "value": T, "quote": string | null, "source": "llm" }

Rule = {
  "adNumber": G<string>,                    // "2010-04-05"
  "effectiveDate": G<string>,               // "YYYY-MM-DD"
  "applicability": [{                       // one entry per make/kind group in the Applicability paragraph
    "componentKind": "engine" | "propeller" | "airframe" | "appliance",
    "make": G<string>,                      // manufacturer in capitals, e.g. "LYCOMING", "HARTZELL"
    "models": G<string[]>,                  // exact model strings from the AD; ["*"] = all models of the make;
                                            // a trailing "*" is a prefix ("1A103/TCM*" for "1A103/TCM series")
    "serials"?: G<{ "ranges": [{ "from": string, "to": string }], "list": string[], "allSerials": boolean,
                    "suffixIn"?: string[] }>,  // suffixIn: allowed serial suffix letters; "" = no suffix
    "excludes"?: G<{ "ranges": [{ "from": string, "to": string }], "list": string[] }>,
    "conditionsNote"?: G<string>            // anything else that limits applicability (part numbers, service
                                            // bulletin tables, dates of manufacture, configurations)
  }],
  "actions": [{                             // one per required action paragraph with its own compliance time
    "id": string,                           // paragraph id in lowercase: "g" for (g), "g1" for (g)(1)
    "description": G<string>,               // short plain description of the work
    "initial": G<{ "thresholds": Threshold[], "logic": "first" | "later" }>,
    "repeat"?: G<{ "hours"?: number, "months"?: number, "event"?: string, "logic": "first" | "later" }>,
    "terminatingActionNote"?: G<string>,    // an action that ends the repetitive requirement
    "condition"?: G<string>                 // the action applies only to some configurations
  }]
}

Threshold =
  | { "kind": "hoursAfterEffective", "hours": number }    // "within 50 hours time-in-service after the effective date"
  | { "kind": "monthsAfterEffective", "months": number }  // "within 12 months after the effective date"
  | { "kind": "daysAfterEffective", "days": number }
  | { "kind": "componentTotalHours", "hours": number }    // "before reaching 1,500 hours time-since-new"
  | { "kind": "calendarDate", "date": "YYYY-MM-DD" }
  | { "kind": "nextAnnual" }                              // "at the next annual inspection"
  | { "kind": "beforeFurtherFlight" }
  | { "kind": "event", "event": string }                  // "at the next engine overhaul", "next oil change"`;

const INSTRUCTIONS = `You convert FAA Airworthiness Directive (AD) text into JSON that matches the schema below.

Rules:
1. Every leaf object is {"value": ..., "quote": ..., "source": "llm"}. "quote" must be an exact, contiguous substring of the AD text you are given: copy it character for character (you may start and end anywhere, but never change, join or paraphrase words). If no such text exists, use null.
2. Never infer numbers, serial numbers, models or dates that are not literally in the text. Do not use outside knowledge.
3. Anything the schema cannot express goes into "conditionsNote" (or an action's "condition"), quoted, so a human reviews it.
4. "whichever occurs first" → logic "first"; "whichever occurs later" → "later". With a single threshold use "first".
5. Never compute a date or a deadline. Transcribe the compliance times exactly as the AD states them.
6. Output only the JSON object: no prose, no code fences.

Schema:
${SCHEMA}`;

type Example = { frDocumentNumber: string; adNumber: string; sections: string; rule: unknown };

/** The two worked examples to show, skipping any that is the AD being extracted. */
export function pickExamples(adText: string, frDocumentNumber: string | null, all: Example[] = examples as Example[]): Example[] {
  return all.filter((e) => e.frDocumentNumber !== frDocumentNumber && !adText.includes(e.sections.slice(0, 400))).slice(0, 2);
}

const userTurn = (text: string, title: string | null) => `${title ? `Title: ${title}\n` : ''}AD text:\n<<<\n${text}\n>>>`;

export function buildMessages(adText: string, opts: { title?: string | null; frDocumentNumber?: string | null } = {}): ChatMessage[] {
  const messages: ChatMessage[] = [{ role: 'system', content: INSTRUCTIONS }];
  for (const e of pickExamples(adText, opts.frDocumentNumber ?? null)) {
    messages.push({ role: 'user', content: userTurn(e.sections, null) }, { role: 'assistant', content: JSON.stringify(e.rule) });
  }
  messages.push({ role: 'user', content: userTurn(adSections(adText).text, opts.title ?? null) });
  return messages;
}
