import type { createDatabaseClient } from '@backend/src/db/connection';
import { authAccounts, authSessions, users } from '@backend/src/db/schema';
import { and, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import type { IUserRepository, NewUser, User } from './IUserRepository';

type DatabaseClient = Pick<
    ReturnType<typeof createDatabaseClient>,
    'select' | 'insert' | 'update' | 'delete' | 'transaction' | 'execute'
>;

export class UserRepository implements IUserRepository {
    constructor(private readonly db: DatabaseClient) {}

    async findAll(deleted = false): Promise<User[]> {
        return this.db
            .select()
            .from(users)
            .where(
                deleted ? isNotNull(users.deletedAt) : isNull(users.deletedAt),
            )
            .orderBy(desc(users.createdAt));
    }

    async findById(id: string, includeDeleted = false): Promise<User | null> {
        const [user] = await this.db
            .select()
            .from(users)
            .where(
                and(
                    eq(users.id, id),
                    includeDeleted ? undefined : isNull(users.deletedAt),
                ),
            )
            .limit(1);
        return user ?? null;
    }

    /** 旧Workerが保存した大文字混在のアドレスも、users_email_lower_idx で同一視する。 */
    async findByEmail(email: string): Promise<User | null> {
        const [user] = await this.db
            .select()
            .from(users)
            .where(sql`lower(${users.email}) = ${email.toLowerCase()}`)
            .limit(1);
        return user ?? null;
    }

    async create(input: NewUser): Promise<User> {
        return this.db.transaction(async (tx) => {
            const [newUser] = await tx.insert(users).values(input).returning();
            await tx.insert(authAccounts).values({
                userId: newUser.id,
                accountId: newUser.id,
                providerId: 'credential',
                password: input.password,
            });
            return newUser;
        });
    }

    /**
     * 段階移行中に旧Workerが書いた登録・パスワード変更をBetter Authの資格情報へ反映する。
     * 同期済みなら読み取りだけで終え、失敗が続くログイン試行でも行を書き換えない。
     */
    async ensureCredentialAccount(email: string): Promise<void> {
        const normalized = email.toLowerCase();
        const [current] = await this.db
            .select({
                email: users.email,
                password: users.password,
                credentialPassword: authAccounts.password,
            })
            .from(users)
            .leftJoin(
                authAccounts,
                and(
                    eq(authAccounts.userId, users.id),
                    eq(authAccounts.providerId, 'credential'),
                    eq(authAccounts.accountId, sql`${users.id}::string`),
                ),
            )
            .where(
                and(
                    sql`lower(${users.email}) = ${normalized}`,
                    isNull(users.deletedAt),
                ),
            )
            .limit(1);
        if (
            !current ||
            (current.email === normalized &&
                current.credentialPassword === current.password)
        )
            return;
        await this.db.transaction(async (tx) => {
            // Better Authは小文字化したアドレスで完全一致検索する。
            await tx.execute(sql`
                UPDATE users SET email = lower(email)
                WHERE lower(email) = ${normalized} AND email <> lower(email)
            `);
            await tx.execute(sql`
                INSERT INTO auth_accounts (user_id, account_id, provider_id, password)
                SELECT id, id::string, 'credential', password FROM users
                WHERE email = ${normalized} AND deleted_at IS NULL
                ON CONFLICT (provider_id, account_id) DO UPDATE SET password = excluded.password,
                    updated_at = now()
                WHERE auth_accounts.password IS DISTINCT FROM excluded.password
            `);
        });
    }

    async updateRole(
        id: string,
        role: string,
        departmentId?: string | null,
    ): Promise<User | null> {
        const [updated] = await this.db
            .update(users)
            .set({
                role,
                ...(departmentId !== undefined ? { departmentId } : {}),
                updatedAt: new Date(),
            })
            .where(and(eq(users.id, id), isNull(users.deletedAt)))
            .returning();
        return updated ?? null;
    }

    async updateDepartment(
        id: string,
        departmentId: string,
    ): Promise<User | null> {
        const [row] = await this.db
            .update(users)
            .set({ departmentId, updatedAt: new Date() })
            .where(and(eq(users.id, id), isNull(users.deletedAt)))
            .returning();
        return row ?? null;
    }
    async restore(
        id: string,
        departmentId: string | null,
        expectedSessionVersion: number,
    ): Promise<User | null> {
        const [row] = await this.db
            .update(users)
            .set({
                deletedAt: null,
                departmentId,
                updatedAt: new Date(),
                sessionVersion: sql`${users.sessionVersion} + 1`,
            })
            .where(
                and(
                    eq(users.id, id),
                    isNotNull(users.deletedAt),
                    eq(users.sessionVersion, expectedSessionVersion),
                ),
            )
            .returning();
        return row ?? null;
    }
    async softDelete(id: string): Promise<boolean> {
        return this.db.transaction(async (tx) => {
            const now = new Date();
            const rows = await tx
                .update(users)
                .set({ deletedAt: now, updatedAt: now, departmentId: null })
                .where(and(eq(users.id, id), isNull(users.deletedAt)))
                .returning({ id: users.id });
            if (rows.length === 0) return false;
            await tx.delete(authSessions).where(eq(authSessions.userId, id));
            return true;
        });
    }
    async updatePassword(id: string, hashedPassword: string): Promise<void> {
        await this.db.transaction(async (tx) => {
            const now = new Date();
            const changed = await tx
                .update(users)
                .set({ password: hashedPassword, updatedAt: now })
                .where(and(eq(users.id, id), isNull(users.deletedAt)))
                .returning({ id: users.id });
            if (changed.length === 0)
                throw new Error('ユーザーが見つかりません');
            await tx
                .update(authAccounts)
                .set({ password: hashedPassword, updatedAt: now })
                .where(
                    and(
                        eq(authAccounts.userId, id),
                        eq(authAccounts.providerId, 'credential'),
                    ),
                );
            await tx.delete(authSessions).where(eq(authSessions.userId, id));
        });
    }
}
