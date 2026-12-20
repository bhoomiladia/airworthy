import type { Contract, ResolverName } from '../../shared/contract';

export type Caller = { accountId: string | null };
export type Handler<K extends ResolverName> = (payload: Contract[K][0], caller: Caller) => Promise<Contract[K][1]>;
export type Handlers<K extends ResolverName = ResolverName> = { [N in K]: Handler<N> };
