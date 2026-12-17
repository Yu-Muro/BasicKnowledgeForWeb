import type { Env } from '@backend/src/db/connection';
import { AccessCodeRepository } from '@backend/src/infrastructure/repositories/access-code/AccessCodeRepository';
import type { IAccessCodeRepository } from '@backend/src/infrastructure/repositories/access-code/IAccessCodeRepository';
import {
    ADMIN_ROLES,
    STAFF_ROLES,
} from '@backend/src/infrastructure/validators/rolePolicy';
import {
    createAccessCode,
    deleteAccessCode,
    getAccessCode,
    getAccessCodes,
    getEvents,
    verifyAccessCode,
} from '@backend/src/presentation/controllers/accessCodeController';
import { CreateAccessCodeUseCase } from '@backend/src/use-cases/access-code/CreateAccessCodeUseCase';
import { DeleteAccessCodeUseCase } from '@backend/src/use-cases/access-code/DeleteAccessCodeUseCase';
import { GetAccessCodesUseCase } from '@backend/src/use-cases/access-code/GetAccessCodesUseCase';
import { GetAccessCodeUseCase } from '@backend/src/use-cases/access-code/GetAccessCodeUseCase';
import { VerifyAccessCodeUseCase } from '@backend/src/use-cases/access-code/VerifyAccessCodeUseCase';
import { Hono } from 'hono';
import {
    type AuthVariables,
    authMiddleware,
} from '../middleware/authMiddleware';
import { contentAccessMiddleware } from '../middleware/contentAccessMiddleware';
import { roleGuard } from '../middleware/roleGuard';
import { publicAuthRateLimitGuard } from './publicAuthRateLimitGuard';
import type { RepositoryFactory } from './requestDatabase';

export function createAccessCodeRoutes(
    repositoryFactory: RepositoryFactory<IAccessCodeRepository> = (
        _env,
        database,
    ) => new AccessCodeRepository(database()),
) {
    return (
        new Hono<{ Bindings: Env; Variables: AuthVariables }>()
            // GET /api/events — ログイン済みスタッフ・管理者向け会期選択
            .get(
                '/events',
                authMiddleware,
                roleGuard(STAFF_ROLES),
                async (c) => {
                    const repository = repositoryFactory(
                        c.env,
                        c.get('databaseClient'),
                    );
                    return getEvents(c, new GetAccessCodesUseCase(repository));
                },
            )
            // GET /api/access-codes/:id — contentAccessMiddleware（閲覧者: access_token、管理者・部署スタッフ: auth_token）
            .get('/access-codes/:id', contentAccessMiddleware, async (c) => {
                const repository = repositoryFactory(
                    c.env,
                    c.get('databaseClient'),
                );
                const useCase = new GetAccessCodeUseCase(repository);
                return getAccessCode(c, useCase);
            })
            // POST /api/access-codes/verify — 誰でも可
            .post('/access-codes/verify', async (c) => {
                const limited = await publicAuthRateLimitGuard(c, 'verify');
                if (limited) return limited;
                const repository = repositoryFactory(
                    c.env,
                    c.get('databaseClient'),
                );
                const useCase = new VerifyAccessCodeUseCase(repository);
                return verifyAccessCode(c, useCase);
            })
            // GET /api/access-codes — admin のみ
            .get(
                '/access-codes',
                authMiddleware,
                roleGuard(ADMIN_ROLES),
                async (c) => {
                    const repository = repositoryFactory(
                        c.env,
                        c.get('databaseClient'),
                    );
                    const useCase = new GetAccessCodesUseCase(repository);
                    return getAccessCodes(c, useCase);
                },
            )
            // POST /api/access-codes — admin のみ
            .post(
                '/access-codes',
                authMiddleware,
                roleGuard(ADMIN_ROLES),
                async (c) => {
                    const repository = repositoryFactory(
                        c.env,
                        c.get('databaseClient'),
                    );
                    const useCase = new CreateAccessCodeUseCase(repository);
                    return createAccessCode(c, useCase);
                },
            )
            // DELETE /api/access-codes/:id — admin のみ
            .delete(
                '/access-codes/:id',
                authMiddleware,
                roleGuard(ADMIN_ROLES),
                async (c) => {
                    const repository = repositoryFactory(
                        c.env,
                        c.get('databaseClient'),
                    );
                    const useCase = new DeleteAccessCodeUseCase(repository);
                    return deleteAccessCode(c, useCase);
                },
            )
    );
}
