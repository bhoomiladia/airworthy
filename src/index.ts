/**
 * Forge entry point. Exports one handler per `function` module in manifest.yml.
 */
import { buildResolver } from './resolvers';

export const resolver = buildResolver();

export { extractConsumer } from './extract/consumer';

// Implemented in M4. Safe no-ops until then.
export const validator = async () => ({ result: true });
export const daily = async () => undefined;

