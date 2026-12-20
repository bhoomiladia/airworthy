/** Display helpers shared by engine reason strings. */
import type { ComponentKind } from './dsl';

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function h(n: number): string {
  return `${round1(n).toFixed(1)} h`;
}

/** "1,500 h", "2,518.7 h": for reason strings that quote a deadline. */
export function hoursText(n: number): string {
  const r = round1(n);
  const [int, dec] = (Number.isInteger(r) ? String(r) : r.toFixed(1)).split('.');
  return `${int!.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${dec ? `.${dec}` : ''} h`;
}

export function componentLabel(c: { kind: ComponentKind; serial: string }): string {
  return `${c.kind.charAt(0).toUpperCase()}${c.kind.slice(1)} ${c.serial}`;
}

/** "g1" → "(g)(1)", "h" → "(h)", "p1i" → "(p)(1)(i)". */
export function paragraph(actionId: string): string {
  const m = /^([a-z]+)(\d*)([a-z]*)$/.exec(actionId);
  if (!m) return `(${actionId})`;
  return [m[1], m[2], m[3]].filter((x) => x).map((x) => `(${x})`).join('');
}

export function days(n: number): string {
  return `${n} day${n === 1 ? '' : 's'}`;
}
