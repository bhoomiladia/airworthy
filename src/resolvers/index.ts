/**
 * Registers every resolver in shared/contract.ts. The `Handlers` type makes a missing resolver a compile error.
 * Every call returns Result<T> and never throws to the client.
 */
import Resolver from '@forge/resolver';
import type { ResolverName } from '../../shared/contract';
import { toResult } from '../service/errors';
import { adminHandlers } from './admin';
import { componentHandlers } from './components';
import { dispatchHandlers } from './dispatch';
import { fleetHandlers } from './fleet';
import { ruleHandlers } from './rules';
import { taskHandlers } from './tasks';
import type { Handlers } from './types';

export const handlers: Handlers = {
  ...adminHandlers,
  ...fleetHandlers,
  ...componentHandlers,
  ...dispatchHandlers,
  ...ruleHandlers,
  ...taskHandlers,
};

export function buildResolver() {
  const r = new Resolver();
  for (const name of Object.keys(handlers) as ResolverName[]) {
    r.define(name, (req) => {
      const started = Date.now();
      return toResult(() => (handlers[name] as (p: unknown, c: { accountId: string | null }) => Promise<unknown>)(req.payload, { accountId: req.context?.accountId ?? null })).then((res) => {
        console.log(`resolver ${name} ${res.ok ? 'ok' : `error ${res.code}`} in ${Date.now() - started} ms`);
        return res;
      });
    });
  }
  return r.getDefinitions();
}
