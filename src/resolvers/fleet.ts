/** Fleet and aircraft resolvers. */
import { z } from 'zod';
import { insertAircraft, insertFlights } from '../db/repo';
import { AppError } from '../service/errors';
import { aircraftDetail, aircraftRec, aircraftSummary, loadCtx } from '../service/context';
import { hours, id, isoDate, parse } from '../service/validate';
import type { Handlers } from './types';

const registration = z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{2,16}$/, 'must be 2–16 letters, digits or dashes, e.g. N734AW');
const optionalText = z.string().trim().max(64).optional();

export const fleetHandlers: Handlers<'getFleet' | 'getAircraft' | 'createAircraft' | 'logFlight'> = {
  async getFleet() {
    const ctx = await loadCtx();
    return ctx.s.aircraft.map((a) => aircraftSummary(ctx, a.id));
  },

  async getAircraft(payload) {
    const p = parse(z.object({ id }), payload);
    return aircraftDetail(await loadCtx(), p.id);
  },

  async createAircraft(payload) {
    const p = parse(z.object({ registration, make: optionalText, model: optionalText, serial: optionalText, __devDemo: z.boolean().optional() }), payload);
    const ctx = await loadCtx();
    if (ctx.s.aircraft.some((a) => a.registration === p.registration)) throw new AppError('CONFLICT', `Aircraft ${p.registration} already exists`);
    const newId = await insertAircraft({ registration: p.registration, make: p.make || null, model: p.model || null, serial: p.serial || null, isDemo: p.__devDemo ?? false });
    return aircraftSummary(await loadCtx(), newId);
  },

  async logFlight(payload) {
    const p = parse(z.object({ aircraftId: id, date: isoDate, hours: hours.positive().max(24) }), payload);
    const ctx = await loadCtx();
    const a = aircraftRec(ctx, p.aircraftId);
    if (p.date > ctx.asOf) throw new AppError('VALIDATION', `date ${p.date} is in the future (today is ${ctx.asOf})`);
    await insertFlights([{ aircraftId: a.id, date: p.date, hours: Math.round(p.hours * 10) / 10, isDemo: a.isDemo }]);
    return aircraftSummary(await loadCtx(), a.id);
  },
};
