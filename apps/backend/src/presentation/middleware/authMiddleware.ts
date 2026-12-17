import type { Env } from '@backend/src/db/connection';
import type { SessionUser } from '@backend/src/use-cases/auth/IValidateSessionUseCase';
import type { ICheckDepartmentWritesUseCase } from '@backend/src/use-cases/department/ICheckDepartmentWritesUseCase';
import { createMiddleware } from 'hono/factory';

export type AuthUser = SessionUser;

export type AuthVariables = {
    user: AuthUser;
    jwtSecret: string;
    departmentWriteCheck: ICheckDepartmentWritesUseCase;
    resolveAccount: () => Promise<Response | undefined>;
};
export const authMiddleware = createMiddleware<{
    Bindings: Env;
    Variables: AuthVariables;
}>(async (c, next) => {
    if (!c.get('user')) {
        const resolve = c.get('resolveAccount');
        const response = resolve ? await resolve() : undefined;
        if (response) return response;
    }
    if (!c.get('user')) return c.json({ error: 'Unauthorized' }, 401);
    await next();
});
