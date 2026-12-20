/**
 * Forge entry point. Exports one handler per `function` module in manifest.yml.
 * M0: spike resolvers only. Real resolvers are registered from src/resolvers/ in M2.
 */
import Resolver from '@forge/resolver';
import { spikeFedReg, spikeLlm } from './spike/m0';

const r = new Resolver();

r.define('spikeLlm', async () => ({ ok: true, data: await spikeLlm() }));
r.define('spikeFedReg', async () => ({ ok: true, data: await spikeFedReg() }));

export const resolver = r.getDefinitions();

// Placeholders so every manifest function resolves at deploy time (implemented in M4/M3).
export const validator = async () => ({ result: true });
export const daily = async () => undefined;
export const extractConsumer = async () => undefined;
