import type { Env } from '@backend/src/db/connection';
import type { IRoomRepository } from '@backend/src/infrastructure/repositories/room/IRoomRepository';
import { RoomRepository } from '@backend/src/infrastructure/repositories/room/RoomRepository';
import { STAFF_ROLES } from '@backend/src/infrastructure/validators/rolePolicy';
import {
    createRoom,
    deleteRoom,
    getRooms,
    updateRoom,
} from '@backend/src/presentation/controllers/roomController';
import { contentAccessMiddleware } from '@backend/src/presentation/middleware/contentAccessMiddleware';
import { contentEditMiddleware } from '@backend/src/presentation/middleware/contentEditMiddleware';
import { roleGuard } from '@backend/src/presentation/middleware/roleGuard';
import { CreateRoomUseCase } from '@backend/src/use-cases/room/CreateRoomUseCase';
import { DeleteRoomUseCase } from '@backend/src/use-cases/room/DeleteRoomUseCase';
import { GetRoomsUseCase } from '@backend/src/use-cases/room/GetRoomsUseCase';
import { UpdateRoomUseCase } from '@backend/src/use-cases/room/UpdateRoomUseCase';
import { Hono } from 'hono';
import { authMiddleware } from '../middleware/authMiddleware';
import type { ContentEditVariables } from '../middleware/contentEditMiddleware';
import { departmentWriteMiddleware } from '../middleware/departmentWriteMiddleware';
import type { RepositoryFactory } from './requestDatabase';

export function createRoomRoutes(
    repositoryFactory: RepositoryFactory<IRoomRepository> = (_env, database) =>
        new RoomRepository(database()),
) {
    const app = new Hono<{ Bindings: Env; Variables: ContentEditVariables }>();

    app.get('/rooms', contentAccessMiddleware, async (c) => {
        const repository = repositoryFactory(c.env, c.get('databaseClient'));
        const useCase = new GetRoomsUseCase(repository);
        return getRooms(c, useCase);
    });

    app.post(
        '/rooms',
        authMiddleware,
        contentEditMiddleware,
        roleGuard(STAFF_ROLES),
        departmentWriteMiddleware,
        async (c) => {
            const repository = repositoryFactory(
                c.env,
                c.get('databaseClient'),
            );
            const useCase = new CreateRoomUseCase(repository);
            return createRoom(c, useCase);
        },
    );

    app.put(
        '/rooms/:id',
        authMiddleware,
        contentEditMiddleware,
        roleGuard(STAFF_ROLES),
        departmentWriteMiddleware,
        async (c) => {
            const repository = repositoryFactory(
                c.env,
                c.get('databaseClient'),
            );
            const useCase = new UpdateRoomUseCase(repository);
            return updateRoom(c, useCase);
        },
    );

    app.delete(
        '/rooms/:id',
        authMiddleware,
        contentEditMiddleware,
        roleGuard(STAFF_ROLES),
        departmentWriteMiddleware,
        async (c) => {
            const repository = repositoryFactory(
                c.env,
                c.get('databaseClient'),
            );
            const useCase = new DeleteRoomUseCase(repository);
            return deleteRoom(c, useCase);
        },
    );

    return app;
}
