import { EngineInputError } from '../../packages/engine/src';
import type { ErrorCode, Result } from '../../shared/contract';

/** An error with a contract error code; its message is shown to the user. */
export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

/** Never throw to the client: every resolver result goes through here. */
export function toResult<T>(fn: () => Promise<T>): Promise<Result<T>> {
  return fn().then(
    (data) => ({ ok: true as const, data }),
    (e: unknown) => {
      if (e instanceof AppError) return { ok: false as const, error: e.message, code: e.code };
      if (e instanceof EngineInputError) {
        const code = /already installed|not installed/.test(e.message) ? 'CONFLICT' : /must be/.test(e.message) ? 'VALIDATION' : 'NOT_FOUND';
        return { ok: false as const, error: e.message, code };
      }
      console.error('Resolver failed', e);
      return { ok: false as const, error: 'Something went wrong on the Airworthy backend. Check the app logs.', code: 'INTERNAL' as const };
    },
  );
}
