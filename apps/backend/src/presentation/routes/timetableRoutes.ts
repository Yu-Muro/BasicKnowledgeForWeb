import type { Env } from '@backend/src/db/connection';
import type { ITimetableRepository } from '@backend/src/infrastructure/repositories/timetable/ITimetableRepository';
import { TimetableRepository } from '@backend/src/infrastructure/repositories/timetable/TimetableRepository';
import { STAFF_ROLES } from '@backend/src/infrastructure/validators/rolePolicy';
import {
    createTimetableItem,
    deleteTimetableItem,
    getTimetableItems,
    updateTimetableItem,
} from '@backend/src/presentation/controllers/timetableController';
import { contentAccessMiddleware } from '@backend/src/presentation/middleware/contentAccessMiddleware';
import { contentEditMiddleware } from '@backend/src/presentation/middleware/contentEditMiddleware';
import { roleGuard } from '@backend/src/presentation/middleware/roleGuard';
import { CreateTimetableItemUseCase } from '@backend/src/use-cases/timetable/CreateTimetableItemUseCase';
import { DeleteTimetableItemUseCase } from '@backend/src/use-cases/timetable/DeleteTimetableItemUseCase';
import { GetTimetableItemsUseCase } from '@backend/src/use-cases/timetable/GetTimetableItemsUseCase';
import { UpdateTimetableItemUseCase } from '@backend/src/use-cases/timetable/UpdateTimetableItemUseCase';
import { Hono } from 'hono';
import { authMiddleware } from '../middleware/authMiddleware';
import type { ContentEditVariables } from '../middleware/contentEditMiddleware';
import { departmentWriteMiddleware } from '../middleware/departmentWriteMiddleware';
import type { RepositoryFactory } from './requestDatabase';

export function createTimetableRoutes(
    repositoryFactory: RepositoryFactory<ITimetableRepository> = (
        _env,
        database,
    ) => new TimetableRepository(database()),
) {
    const app = new Hono<{ Bindings: Env; Variables: ContentEditVariables }>();

    app.get('/timetable', contentAccessMiddleware, async (c) => {
        const repository = repositoryFactory(c.env, c.get('databaseClient'));
        const useCase = new GetTimetableItemsUseCase(repository);
        return getTimetableItems(c, useCase);
    });

    app.post(
        '/timetable',
        authMiddleware,
        contentEditMiddleware,
        roleGuard(STAFF_ROLES),
        departmentWriteMiddleware,
        async (c) => {
            const repository = repositoryFactory(
                c.env,
                c.get('databaseClient'),
            );
            const useCase = new CreateTimetableItemUseCase(repository);
            return createTimetableItem(c, useCase);
        },
    );

    app.put(
        '/timetable/:id',
        authMiddleware,
        contentEditMiddleware,
        roleGuard(STAFF_ROLES),
        departmentWriteMiddleware,
        async (c) => {
            const repository = repositoryFactory(
                c.env,
                c.get('databaseClient'),
            );
            const useCase = new UpdateTimetableItemUseCase(repository);
            return updateTimetableItem(c, useCase);
        },
    );

    app.delete(
        '/timetable/:id',
        authMiddleware,
        contentEditMiddleware,
        roleGuard(STAFF_ROLES),
        departmentWriteMiddleware,
        async (c) => {
            const repository = repositoryFactory(
                c.env,
                c.get('databaseClient'),
            );
            const useCase = new DeleteTimetableItemUseCase(repository);
            return deleteTimetableItem(c, useCase);
        },
    );

    return app;
}
