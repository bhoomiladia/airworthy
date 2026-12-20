/**
 * Typed resolver client for Custom UI code.
 *
 *   const res = await call('getAircraft', { id });
 *   if (res.ok) render(res.data); else showError(res.error);
 */
import { invoke } from '@forge/bridge';
import type { Contract, ResolverName, Result } from './contract';

export async function call<K extends ResolverName>(
  name: K,
  ...args: Contract[K][0] extends void ? [] : [Contract[K][0]]
): Promise<Result<Contract[K][1]>> {
  try {
    return (await invoke(name, (args[0] ?? {}) as Record<string, unknown>)) as Result<Contract[K][1]>;
  } catch (e) {
    // Transport failure (network, Forge platform). Resolvers themselves never throw.
    return { ok: false, error: e instanceof Error ? e.message : String(e), code: 'UNAVAILABLE' };
  }
}
