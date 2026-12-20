/**
 * Forge entry point. Exports one handler per `function` module in manifest.yml.
 */
import { buildResolver } from './resolvers';

export const resolver = buildResolver();

// Implemented in M4 (validator, daily) and M3 (extraction consumer). Safe no-ops until then.
export const validator = async () => ({ result: true });
export const daily = async () => undefined;
export const extractConsumer = async () => undefined;
