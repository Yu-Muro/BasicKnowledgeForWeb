import { compare } from 'bcryptjs';
import { getCookie } from 'hono/cookie';
import { createMiddleware } from 'hono/factory';
import { sign, verify } from 'hono/jwt';
import type { Env } from '../../src/db/connection';
import type { IAuthenticationRepository } from '../../src/infrastructure/repositories/auth/IAuthenticationRepository';
import type { IUserRepository } from '../../src/infrastructure/repositories/user/IUserRepository';
import { accountAccessError } from '../../src/infrastructure/validators/rolePolicy';
import type {
    AuthUser,
    AuthVariables,
} from '../../src/presentation/middleware/authMiddleware';

// Domain feature tests inject a session provider; only access_token is a JWT in production.
export const testSessionMiddleware = createMiddleware<{
    Bindings: Env;
    Variables: AuthVariables;
}>(async (c, next) => {
    const token = getCookie(c, 'auth_token');
    if (token) {
        try {
            c.set(
                'user',
                (await verify(token, c.env.JWT_SECRET, 'HS256')) as AuthUser,
            );
        } catch {
            /* invalid fixture */
        }
    }
    await next();
});

export function testAuthentication(
    env: Env,
    users?: IUserRepository,
): IAuthenticationRepository {
    return {
        async getSessionUserId(headers) {
            const token = /(?:^|;\s*)auth_token=([^;]+)/.exec(
                headers.get('Cookie') ?? '',
            )?.[1];
            if (!token) return null;
            const claims = await verify(token, env.JWT_SECRET, 'HS256').catch(() => null);
            if (!claims) return null;
            if (users) {
                const current = await users.findById(claims.id as string);
                if (current && (claims.sessionVersion ?? 0) !== current.sessionVersion) return null;
            }
            return claims.id as string;
        },
        async signIn(email, password) {
            const user = await users?.findByEmail(email);
            if (!user || !(await compare(password, user.password)))
                return Response.json(
                    { message: 'invalid credentials' },
                    { status: 401 },
                );
            // 本番ではBetter Authのセッション作成フックが同じ判定を行う。
            const denied = accountAccessError(user);
            if (denied)
                return Response.json(
                    {
                        message:
                            denied.status === 401
                                ? 'invalid credentials'
                                : denied.error,
                    },
                    { status: denied.status },
                );
            return Response.json(
                {},
                {
                    headers: {
                        'Set-Cookie':
                            `auth_token=${await sign({ id: user.id, sessionVersion: user.sessionVersion, exp: Math.floor(Date.now() / 1000) + 3600 }, env.JWT_SECRET)}; HttpOnly; Path=/`,
                    },
                },
            );
        },
        async signOut() {
            return Response.json(
                {},
                { headers: { 'Set-Cookie': 'auth_token=; Max-Age=0; Path=/' } },
            );
        },
    };
}
