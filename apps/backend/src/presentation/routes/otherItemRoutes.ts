import type { Env } from '@backend/src/db/connection';
import type { IOtherItemRepository } from '@backend/src/infrastructure/repositories/other-item/IOtherItemRepository';
import { OtherItemRepository } from '@backend/src/infrastructure/repositories/other-item/OtherItemRepository';
import { STAFF_ROLES } from '@backend/src/infrastructure/validators/rolePolicy';
import {
    createOtherItem,
    deleteOtherItem,
    getOtherItems,
    updateOtherItem,
    uploadOtherItemImage,
} from '@backend/src/presentation/controllers/otherItemController';
import { contentAccessMiddleware } from '@backend/src/presentation/middleware/contentAccessMiddleware';
import { contentEditMiddleware } from '@backend/src/presentation/middleware/contentEditMiddleware';
import { roleGuard } from '@backend/src/presentation/middleware/roleGuard';
import { CreateOtherItemUseCase } from '@backend/src/use-cases/other-item/CreateOtherItemUseCase';
import { DeleteOtherItemUseCase } from '@backend/src/use-cases/other-item/DeleteOtherItemUseCase';
import { GetOtherItemsUseCase } from '@backend/src/use-cases/other-item/GetOtherItemsUseCase';
import { UpdateOtherItemUseCase } from '@backend/src/use-cases/other-item/UpdateOtherItemUseCase';
import { UploadOtherItemImageUseCase } from '@backend/src/use-cases/other-item/UploadOtherItemImageUseCase';
import { Hono } from 'hono';
import { authMiddleware } from '../middleware/authMiddleware';
import type { ContentEditVariables } from '../middleware/contentEditMiddleware';
import type { RepositoryFactory } from './requestDatabase';

export function createOtherItemRoutes(
    repositoryFactory: RepositoryFactory<IOtherItemRepository> = (
        _env,
        database,
    ) => new OtherItemRepository(database()),
) {
    const app = new Hono<{ Bindings: Env; Variables: ContentEditVariables }>();

    app.get('/others', contentAccessMiddleware, async (c) => {
        const repository = repositoryFactory(c.env, c.get('databaseClient'));
        const useCase = new GetOtherItemsUseCase(repository);
        return getOtherItems(c, useCase);
    });

    app.post(
        '/others',
        authMiddleware,
        contentEditMiddleware,
        roleGuard(STAFF_ROLES),
        async (c) => {
            const repository = repositoryFactory(
                c.env,
                c.get('databaseClient'),
            );
            const useCase = new CreateOtherItemUseCase(
                repository,
                c.env.SHOP_ITEM_ASSET_BASE_URL,
            );
            return createOtherItem(c, useCase);
        },
    );

    app.put(
        '/others/:id',
        authMiddleware,
        contentEditMiddleware,
        roleGuard(STAFF_ROLES),
        async (c) => {
            const repository = repositoryFactory(
                c.env,
                c.get('databaseClient'),
            );
            const useCase = new UpdateOtherItemUseCase(
                repository,
                c.env.SHOP_ITEM_ASSET_BASE_URL,
            );
            return updateOtherItem(c, useCase);
        },
    );

    app.delete(
        '/others/:id',
        authMiddleware,
        contentEditMiddleware,
        roleGuard(STAFF_ROLES),
        async (c) => {
            const repository = repositoryFactory(
                c.env,
                c.get('databaseClient'),
            );
            const useCase = new DeleteOtherItemUseCase(repository);
            return deleteOtherItem(c, useCase);
        },
    );

    app.post(
        '/others/upload',
        authMiddleware,
        contentEditMiddleware,
        roleGuard(STAFF_ROLES),
        async (c) => {
            const useCase = new UploadOtherItemImageUseCase(
                c.env.SHOP_ITEM_ASSET_BUCKET,
            );
            return uploadOtherItemImage(c, useCase);
        },
    );

    return app;
}
