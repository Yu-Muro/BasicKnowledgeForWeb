import type { Env } from '../../db/connection';
import type { IAuthenticationRepository } from '../../infrastructure/repositories/auth/IAuthenticationRepository';
import type { DatabaseProvider } from './requestDatabase';

export type AuthenticationFactory = (
    env: Env,
    database: DatabaseProvider,
) => Promise<IAuthenticationRepository>;

// Keep the ESM-only library outside Jest's repository-mocked feature tests.
export const createAuthenticationRepository: AuthenticationFactory = async (
    env,
    database,
) => {
    const { BetterAuthRepository } = await import(
        '../../infrastructure/repositories/auth/BetterAuthRepository'
    );
    return new BetterAuthRepository(database(), {
        secret: env.BETTER_AUTH_SECRET,
        baseURL: env.BETTER_AUTH_URL,
    });
};
