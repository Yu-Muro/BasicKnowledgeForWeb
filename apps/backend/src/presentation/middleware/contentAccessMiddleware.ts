import type { Env } from '@backend/src/db/connection';
import { isStaffRole } from '@backend/src/infrastructure/validators/rolePolicy';
import { getCookie } from 'hono/cookie';
import { createMiddleware } from 'hono/factory';
import { verify } from 'hono/jwt';
import { type AuthVariables, authMiddleware } from './authMiddleware';

/**
 * コンテンツ閲覧用ミドルウェア。
 *
 * 以下のいずれかを満たす場合にリクエストを通過させる:
 * - access_token が有効、かつ JWT 内の event_id が x-event-id ヘッダーと一致する
 * - DBセッションが有効で、管理者または部署スタッフである
 *
 * 閲覧のみの利用者と承認待ちアカウントは access_token が必要。
 */
export const contentAccessMiddleware = createMiddleware<{
    Bindings: Env;
    Variables: AuthVariables;
}>(async (c, next) => {
    const token = getCookie(c, 'access_token');
    const eventId = c.req.header('x-event-id');
    if (token && eventId) {
        try {
            const payload = await verify(token, c.get('jwtSecret'), 'HS256');
            if (payload.event_id === eventId) return next();
        } catch {
            /* Try the account session. */
        }
    }

    return authMiddleware(c, async () => {
        if (!isStaffRole(c.get('user').role)) {
            c.res = c.json({ error: 'Unauthorized' }, 401);
            return;
        }
        await next();
    });
});
