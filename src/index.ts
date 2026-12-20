/**
 * Forge entry point. Exports one handler per `function` module in manifest.yml.
 */
import { buildResolver } from './resolvers';

export const resolver = buildResolver();

export { extractConsumer } from './extract/consumer';
// TEMPORARY (dev-only eval web trigger); removed before the backend-handoff tag.
export { evalTrigger } from './eval/trigger';

export { validatorHandler as validator, dailyHandler as daily } from './triggers/handlers';

