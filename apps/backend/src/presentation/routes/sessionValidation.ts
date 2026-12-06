import type { Env } from '@backend/src/db/connection';
import type { IUserRepository } from '@backend/src/infrastructure/repositories/user/IUserRepository';
import { UserRepository } from '@backend/src/infrastructure/repositories/user/UserRepository';
import { getCookie } from 'hono/cookie';
import { createMiddleware } from 'hono/factory';
import type { AuthVariables } from '../middleware/authMiddleware';
import {
    type AuthenticationFactory,
    createAuthenticationRepository,
} from './authenticationFactory';
import type { RepositoryFactory } from './requestDatabase';

export function createSessionValidation(
    repositoryFactory: RepositoryFactory<IUserRepository> = (_env, database) =>
        new UserRepository(database()),
    authenticationFactory: AuthenticationFactory = createAuthenticationRepository,
) {
    return createMiddleware<{ Bindings: Env; Variables: AuthVariables }>(
        async (c, next) => {
            c.header('Cache-Control', 'no-store');
            // Account lookup is lazy: event-token reads and public routes do not
            // depend on account validity or availability of the authentication DB.
            const resolve = async (): Promise<Response | undefined> => {
                if (!getCookie(c, 'auth_token')) return undefined;
                let id: string;
                try {
                    const sessionUserId = await (
                        await authenticationFactory(
                            c.env,
                            c.get('databaseClient'),
                        )
                    ).getSessionUserId(new Headers(c.req.raw.headers));
                    if (!sessionUserId)
                        return c.json({ error: 'Unauthorized' }, 401);
                    id = sessionUserId;
                } catch {
                    return c.json(
                        { error: '認証情報の確認に失敗しました' },
                        503,
                    );
                }
                try {
                    const user = await repositoryFactory(
                        c.env,
                        c.get('databaseClient'),
                    ).findById(id);
                    if (!user || user.deletedAt)
                        return c.json({ error: 'Unauthorized' }, 401);
                    if (user.role !== 'admin' && !user.departmentId)
                        return c.json(
                            {
                                error: '所属部署が未設定です。管理者に設定を依頼してください',
                            },
                            403,
                        );
                    c.set('user', {
                        id: user.id,
                        name: user.name,
                        email: user.email,
                        role: user.role,
                        departmentId: user.departmentId,
                    });
                } catch {
                    return c.json(
                        { error: '認証情報の確認に失敗しました' },
                        503,
                    );
                }
                return undefined;
            };
            let pending: Promise<Response | undefined> | undefined;
            c.set('resolveAccount', () => (pending ??= resolve()));
            return next();
        },
    );
}
