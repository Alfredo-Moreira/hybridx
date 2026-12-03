import type { Db } from '@hybridx/db';

/** Who is acting, and on which database. Every service takes one. */
export interface Ctx {
  db: Db;
  userId: string;
}

/** A domain error with a stable code; the API maps codes to HTTP status, MCP returns them as values. */
export class AppError extends Error {
  constructor(
    public readonly code: 'not_found' | 'conflict' | 'invalid' | 'forbidden',
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}
