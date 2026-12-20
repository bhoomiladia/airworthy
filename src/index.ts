/**
 * Forge entry point. Exports one handler per `function` module in manifest.yml.
 */
import { buildResolver } from './resolvers';

export const resolver = buildResolver();

export { extractConsumer } from './extract/consumer';

export { validatorHandler as validator, dailyHandler as daily } from './triggers/handlers';

