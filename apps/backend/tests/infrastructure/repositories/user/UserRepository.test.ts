import { CockroachDialect } from 'drizzle-orm/cockroach-core';
import type { SQL } from 'drizzle-orm';
import type { createDatabaseClient } from '@backend/src/db/connection';
import type { User } from '@backend/src/infrastructure/repositories/user/IUserRepository';
import { UserRepository } from '@backend/src/infrastructure/repositories/user/UserRepository';
import { describe, expect, it, jest } from '@jest/globals';

type DatabaseClient = ReturnType<typeof createDatabaseClient>;

const mockUser: User = {
    id: '00000000-0000-0000-0000-000000000001',
    name: 'テストユーザー',
    email: 'test@example.com',
    password: 'hashedPassword',
    role: 'user',
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-01-01'),
    departmentId: '60000000-0000-4000-8000-000000000001',
    deletedAt: null,
    sessionVersion: 0,
};

describe('UserRepository', () => {
    describe('findAll', () => {
        it('全ユーザーを created_at DESC 順で返す', async () => {
            const orderByMock = jest
                .fn()
                .mockImplementation(() => Promise.resolve([mockUser]));
            const db = {
                select: jest.fn().mockReturnValue({
                    from: jest.fn().mockReturnValue({
                        where: jest
                            .fn()
                            .mockReturnValue({ orderBy: orderByMock }),
                    }),
                }),
            } as unknown as DatabaseClient;
            const repository = new UserRepository(db);

            const result = await repository.findAll();

            expect(result).toEqual([mockUser]);
            expect(orderByMock).toHaveBeenCalledTimes(1);
        });

        it('ユーザーが存在しない場合、空配列を返す', async () => {
            const db = {
                select: jest.fn().mockReturnValue({
                    from: jest.fn().mockReturnValue({
                        where: jest.fn().mockReturnValue({
                            orderBy: jest
                                .fn()
                                .mockImplementation(() => Promise.resolve([])),
                        }),
                    }),
                }),
            } as unknown as DatabaseClient;
            const repository = new UserRepository(db);

            const result = await repository.findAll();

            expect(result).toEqual([]);
        });
    });

    describe('findById', () => {
        it('ID が一致するユーザーを返す', async () => {
            const limitMock = jest
                .fn()
                .mockImplementation(() => Promise.resolve([mockUser]));
            const db = {
                select: jest.fn().mockReturnValue({
                    from: jest.fn().mockReturnValue({
                        where: jest.fn().mockReturnValue({ limit: limitMock }),
                    }),
                }),
            } as unknown as DatabaseClient;
            const repository = new UserRepository(db);

            const result = await repository.findById(mockUser.id);

            expect(result).toEqual(mockUser);
            expect(limitMock).toHaveBeenCalledWith(1);
        });

        it('ユーザーが存在しない場合、null を返す', async () => {
            const db = {
                select: jest.fn().mockReturnValue({
                    from: jest.fn().mockReturnValue({
                        where: jest.fn().mockReturnValue({
                            limit: jest
                                .fn()
                                .mockImplementation(() => Promise.resolve([])),
                        }),
                    }),
                }),
            } as unknown as DatabaseClient;
            const repository = new UserRepository(db);

            const result = await repository.findById('nonexistent-id');

            expect(result).toBeNull();
        });
    });

    describe('findByEmail', () => {
        it('メールアドレスが一致するユーザーを返す', async () => {
            const limitMock = jest
                .fn()
                .mockImplementation(() => Promise.resolve([mockUser]));
            const db = {
                select: jest.fn().mockReturnValue({
                    from: jest.fn().mockReturnValue({
                        where: jest.fn().mockReturnValue({ limit: limitMock }),
                    }),
                }),
            } as unknown as DatabaseClient;
            const repository = new UserRepository(db);

            const result = await repository.findByEmail('test@example.com');

            expect(result).toEqual(mockUser);
            expect(limitMock).toHaveBeenCalledWith(1);
        });

        it('ユーザーが存在しない場合、nullを返す', async () => {
            const db = {
                select: jest.fn().mockReturnValue({
                    from: jest.fn().mockReturnValue({
                        where: jest.fn().mockReturnValue({
                            limit: jest
                                .fn()
                                .mockImplementation(() => Promise.resolve([])),
                        }),
                    }),
                }),
            } as unknown as DatabaseClient;
            const repository = new UserRepository(db);

            const result = await repository.findByEmail('notfound@example.com');

            expect(result).toBeNull();
        });

        it('大文字小文字を区別せずに照合する', async () => {
            const where = jest.fn().mockReturnValue({
                limit: jest
                    .fn()
                    .mockImplementation(() => Promise.resolve([mockUser])),
            });
            const db = {
                select: jest.fn().mockReturnValue({
                    from: jest.fn().mockReturnValue({ where }),
                }),
            } as unknown as DatabaseClient;

            await new UserRepository(db).findByEmail('Test@Example.COM');

            const query = new CockroachDialect().sqlToQuery(
                where.mock.calls[0][0] as SQL,
            );
            expect(query.sql).toMatch(/lower\(("users"\.)?"email"\) =/);
            expect(query.params).toEqual(['test@example.com']);
        });
    });

    describe('ensureCredentialAccount', () => {
        function credentialChain(
            rows: {
                email: string;
                password: string;
                credentialPassword: string | null;
            }[],
        ) {
            const where = jest.fn().mockReturnValue({
                limit: jest.fn().mockImplementation(() => Promise.resolve(rows)),
            });
            const execute = jest
                .fn()
                .mockImplementation(() => Promise.resolve([]));
            const transaction = jest
                .fn<
                    (
                        callback: (tx: { execute: typeof execute }) => Promise<void>,
                    ) => Promise<void>
                >()
                .mockImplementation((callback) => callback({ execute }));
            const db = {
                select: jest.fn().mockReturnValue({
                    from: jest.fn().mockReturnValue({
                        leftJoin: jest.fn().mockReturnValue({ where }),
                    }),
                }),
                transaction,
            } as unknown as DatabaseClient;
            return { db, where, execute, transaction };
        }

        it('同期済みなら読み取りだけで終える', async () => {
            const { db, where, transaction } = credentialChain([
                {
                    email: 'test@example.com',
                    password: 'hash',
                    credentialPassword: 'hash',
                },
            ]);

            await new UserRepository(db).ensureCredentialAccount(
                'TEST@example.com',
            );

            expect(transaction).not.toHaveBeenCalled();
            const query = new CockroachDialect().sqlToQuery(
                where.mock.calls[0][0] as SQL,
            );
            expect(query.sql).toMatch(/lower\(("users"\.)?"email"\) =/);
            expect(query.sql).toContain('"deleted_at" is null');
            expect(query.params).toContain('test@example.com');
        });

        it('該当する利用者がいなければ何も書き込まない', async () => {
            const { db, transaction } = credentialChain([]);

            await new UserRepository(db).ensureCredentialAccount(
                'missing@example.com',
            );

            expect(transaction).not.toHaveBeenCalled();
        });

        it.each([
            [
                '大文字を含むメールアドレス',
                {
                    email: 'Test@Example.com',
                    password: 'hash',
                    credentialPassword: 'hash',
                },
            ],
            [
                '資格情報の未作成',
                {
                    email: 'test@example.com',
                    password: 'hash',
                    credentialPassword: null,
                },
            ],
            [
                '旧Workerでのパスワード変更',
                {
                    email: 'test@example.com',
                    password: 'new-hash',
                    credentialPassword: 'old-hash',
                },
            ],
        ])('%sは小文字化と資格情報の同期を行う', async (_, row) => {
            const { db, execute, transaction } = credentialChain([row]);

            await new UserRepository(db).ensureCredentialAccount(
                'Test@Example.com',
            );

            expect(transaction).toHaveBeenCalledTimes(1);
            expect(execute).toHaveBeenCalledTimes(2);
            const [normalize, upsert] = execute.mock.calls.map(([statement]) =>
                new CockroachDialect().sqlToQuery(statement as SQL),
            );
            expect(normalize.sql).toContain('SET email = lower(email)');
            expect(normalize.params).toEqual(['test@example.com']);
            expect(upsert.sql).toContain('ON CONFLICT (provider_id, account_id)');
            expect(upsert.params).toEqual(['test@example.com']);
        });
    });

    describe('create', () => {
        it('ユーザーとcredentialアカウントを同一トランザクションで保存する', async () => {
            const values = jest
                .fn()
                .mockReturnValue({
                    returning: jest
                        .fn()
                        .mockImplementation(() => Promise.resolve([mockUser])),
                });
            const tx = { insert: jest.fn().mockReturnValue({ values }) };
            const db = {
                transaction: jest
                    .fn<
                        (
                            callback: (transaction: typeof tx) => Promise<User>,
                        ) => Promise<User>
                    >()
                    .mockImplementation((callback) => callback(tx)),
            } as unknown as DatabaseClient;
            const input = {
                name: mockUser.name,
                email: mockUser.email,
                password: mockUser.password,
                role: 'user',
                departmentId: mockUser.departmentId!,
            };
            await new UserRepository(db).create(input);
            expect(values).toHaveBeenNthCalledWith(1, input);
            expect(values).toHaveBeenNthCalledWith(2, {
                userId: mockUser.id,
                accountId: mockUser.id,
                providerId: 'credential',
                password: mockUser.password,
            });
        });
    });

    describe('updateRole', () => {
        it('ロールを更新して返す', async () => {
            const updatedUser = { ...mockUser, role: 'admin' };
            const returningMock = jest
                .fn()
                .mockImplementation(() => Promise.resolve([updatedUser]));
            const db = {
                update: jest.fn().mockReturnValue({
                    set: jest.fn().mockReturnValue({
                        where: jest
                            .fn()
                            .mockReturnValue({ returning: returningMock }),
                    }),
                }),
            } as unknown as DatabaseClient;
            const repository = new UserRepository(db);

            const result = await repository.updateRole(mockUser.id, 'admin');

            expect(result).toEqual(updatedUser);
            expect(returningMock).toHaveBeenCalledTimes(1);
        });

        it('対象ユーザーが存在しない場合、null を返す', async () => {
            const db = {
                update: jest.fn().mockReturnValue({
                    set: jest.fn().mockReturnValue({
                        where: jest.fn().mockReturnValue({
                            returning: jest
                                .fn()
                                .mockImplementation(() => Promise.resolve([])),
                        }),
                    }),
                }),
            } as unknown as DatabaseClient;
            const repository = new UserRepository(db);

            const result = await repository.updateRole('nonexistent', 'admin');

            expect(result).toBeNull();
        });
    });

    describe('updatePassword', () => {
        it('両方のハッシュ更新と全セッション失効を同一トランザクションで行う', async () => {
            const where = jest
                .fn()
                .mockReturnValue({
                    returning: jest
                        .fn()
                        .mockImplementation(() =>
                            Promise.resolve([{ id: mockUser.id }]),
                        ),
                });
            const deletion = jest
                .fn()
                .mockImplementation(() => Promise.resolve([]));
            const set = jest.fn().mockReturnValue({ where });
            const tx = {
                update: jest.fn().mockReturnValue({ set }),
                delete: jest.fn().mockReturnValue({ where: deletion }),
            };
            const db = {
                transaction: jest
                    .fn<
                        (
                            callback: (transaction: typeof tx) => Promise<void>,
                        ) => Promise<void>
                    >()
                    .mockImplementation((callback) => callback(tx)),
            } as unknown as DatabaseClient;
            await new UserRepository(db).updatePassword(
                mockUser.id,
                'hashedpassword',
            );
            expect(set).toHaveBeenCalledTimes(2);
            expect(set).toHaveBeenCalledWith(
                expect.objectContaining({ password: 'hashedpassword' }),
            );
            expect(deletion).toHaveBeenCalledTimes(1);
        });
    });
});

describe('削除・所属更新のクエリ', () => {
    function updateChain(rows: User[]) {
        const returning = jest
            .fn()
            .mockImplementation(() => Promise.resolve(rows));
        const where = jest.fn().mockReturnValue({ returning });
        const set = jest.fn().mockReturnValue({ where });
        const deletion = jest.fn().mockReturnValue({ where: jest.fn<() => Promise<void>>().mockResolvedValue(undefined) });
        const transaction = jest.fn<(callback: (db: DatabaseClient) => Promise<boolean>) => Promise<boolean>>();
        const db = {
            update: jest.fn().mockReturnValue({ set }),
            delete: deletion,
            transaction,
        } as unknown as DatabaseClient;
        transaction.mockImplementation((callback) => callback(db));
        return { db, set, where, deletion };
    }
    it('論理削除時に所属を解除し、削除済みユーザーは更新対象から除外する', async () => {
        const { db, set, where, deletion } = updateChain([mockUser]);
        expect(await new UserRepository(db).softDelete(mockUser.id)).toBe(true);
        expect(deletion).toHaveBeenCalledTimes(1);
        expect(set).toHaveBeenCalledWith(
            expect.objectContaining({
                departmentId: null,
                deletedAt: expect.any(Date),
            }),
        );
        const query = new CockroachDialect().sqlToQuery(
            where.mock.calls[0][0] as SQL,
        );
        expect(query.sql).toContain('"deleted_at" is null');
        expect(query.params).toContain(mockUser.id);
    });
    it('削除済み・存在しない対象ではfalseを返す', async () => {
        expect(
            await new UserRepository(updateChain([]).db).softDelete(
                mockUser.id,
            ),
        ).toBe(false);
    });
    it('所属更新は削除済みユーザーを除外する', async () => {
        const { db, set, where } = updateChain([mockUser]);
        expect(
            await new UserRepository(db).updateDepartment(
                mockUser.id,
                mockUser.departmentId!,
            ),
        ).toEqual(mockUser);
        expect(set).toHaveBeenCalledWith(
            expect.objectContaining({ departmentId: mockUser.departmentId }),
        );
        const query = new CockroachDialect().sqlToQuery(
            where.mock.calls[0][0] as SQL,
        );
        expect(query.sql).toContain('"deleted_at" is null');
        expect(query.params).toContain(mockUser.id);
    });
    it('削除済み・存在しない対象の所属更新ではnullを返す', async () => {
        expect(
            await new UserRepository(updateChain([]).db).updateDepartment(
                mockUser.id,
                mockUser.departmentId!,
            ),
        ).toBeNull();
    });
    it('復元は削除済み行だけを更新しセッション世代を進める', async () => {
        const { db, set, where } = updateChain([mockUser]);
        expect(
            await new UserRepository(db).restore(
                mockUser.id,
                mockUser.departmentId,
                0,
            ),
        ).toEqual(mockUser);
        expect(set).toHaveBeenCalledWith(
            expect.objectContaining({
                deletedAt: null,
                departmentId: mockUser.departmentId,
            }),
        );
        const condition = new CockroachDialect().sqlToQuery(
            where.mock.calls[0][0] as SQL,
        );
        expect(condition.sql).toContain('"deleted_at" is not null');
        expect(condition.sql).toContain('"session_version" =');
        expect(condition.params).toContain(0);
        expect(condition.params).toContain(mockUser.id);
        const values = set.mock.calls[0][0] as { sessionVersion: SQL };
        expect(
            new CockroachDialect().sqlToQuery(values.sessionVersion).sql,
        ).toContain('"session_version" + 1');
        expect(
            await new UserRepository(updateChain([]).db).restore(
                mockUser.id,
                null,
                0,
            ),
        ).toBeNull();
    });
});
