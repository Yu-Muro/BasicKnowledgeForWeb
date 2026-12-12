import {
    DEPARTMENT_REQUIRED_MESSAGE,
    PENDING_APPROVAL_MESSAGE,
} from '@backend/src/infrastructure/validators/rolePolicy';
import { ValidateSessionUseCase } from '@backend/src/use-cases/auth/ValidateSessionUseCase';
import { describe, expect, it } from '@jest/globals';
import { user, userRepository } from '../../helpers/userRepository';

const staff = { ...user, role: 'staff' };

describe('ValidateSessionUseCase', () => {
    it('DBの現在のロール・所属を返し、パスワードを含めない', async () => {
        let requestedId: string | undefined;
        const result = await new ValidateSessionUseCase(
            userRepository({
                findById: async (id) => {
                    requestedId = id;
                    return staff;
                },
            }),
        ).execute(user.id);
        expect(requestedId).toBe(user.id);
        expect(result).toEqual({
            success: true,
            data: {
                id: staff.id,
                name: staff.name,
                email: staff.email,
                role: 'staff',
                departmentId: staff.departmentId,
            },
        });
    });
    it.each([null, { ...staff, deletedAt: new Date() }])(
        '存在しない・削除済みユーザーを拒否する',
        async (current) => {
            expect(
                await new ValidateSessionUseCase(
                    userRepository({ findById: async () => current }),
                ).execute(user.id),
            ).toEqual({ success: false, status: 401, error: 'Unauthorized' });
        },
    );
    it.each([
        user,
        { ...user, departmentId: null },
        { ...user, role: 'unknown' },
    ])('承認前・未知のロールを拒否する (%#)', async (current) => {
        expect(
            await new ValidateSessionUseCase(
                userRepository({ findById: async () => current }),
            ).execute(user.id),
        ).toEqual({
            success: false,
            status: 403,
            error: PENDING_APPROVAL_MESSAGE,
        });
    });
    it('所属のない部署スタッフを拒否する', async () => {
        expect(
            await new ValidateSessionUseCase(
                userRepository({
                    findById: async () => ({ ...staff, departmentId: null }),
                }),
            ).execute(user.id),
        ).toEqual({
            success: false,
            status: 403,
            error: DEPARTMENT_REQUIRED_MESSAGE,
        });
    });
    it('管理者は所属なしで利用できる', async () => {
        expect(
            await new ValidateSessionUseCase(
                userRepository({
                    findById: async () => ({
                        ...user,
                        role: 'admin',
                        departmentId: null,
                    }),
                }),
            ).execute(user.id),
        ).toMatchObject({
            success: true,
            data: { role: 'admin', departmentId: null },
        });
    });
    it('DB例外時は認証を通さない', async () => {
        expect(
            await new ValidateSessionUseCase(
                userRepository({
                    findById: async () => {
                        throw new Error('offline');
                    },
                }),
            ).execute(user.id),
        ).toMatchObject({ success: false, status: 503 });
    });
});
