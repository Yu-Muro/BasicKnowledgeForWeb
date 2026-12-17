import { describe, expect, it } from '@jest/globals';
import {
    ACCOUNT_RESTRICTION_MESSAGES,
    accountAccessError,
    DEPARTMENT_REQUIRED_MESSAGE,
    isStaffRole,
    PENDING_APPROVAL_MESSAGE,
} from '@backend/src/infrastructure/validators/rolePolicy';
import { updateUserRoleSchema } from '@backend/src/infrastructure/validators/userRoleValidator';

const departmentId = '60000000-0000-4000-8000-000000000001';

describe('isStaffRole', () => {
    it.each([
        ['admin', true],
        ['staff', true],
        ['user', false],
        ['Admin', false],
        ['', false],
        [null, false],
        [undefined, false],
    ])('%s は %s', (role, expected) => {
        expect(isStaffRole(role)).toBe(expected);
    });
});

describe('accountAccessError', () => {
    it.each([
        ['存在しない利用者', null],
        [
            '削除済みの利用者',
            { role: 'admin', departmentId, deletedAt: new Date() },
        ],
    ])('%sは401にする', (_, user) => {
        expect(accountAccessError(user)).toEqual({
            status: 401,
            error: 'Unauthorized',
        });
    });

    it.each([
        ['承認待ちの利用者', 'user'],
        ['未知のロール', 'owner'],
    ])('%sは承認待ちとして403にする', (_, role) => {
        expect(accountAccessError({ role, departmentId })).toEqual({
            status: 403,
            error: PENDING_APPROVAL_MESSAGE,
        });
    });

    it('所属部署のない部署スタッフは403にする', () => {
        expect(
            accountAccessError({ role: 'staff', departmentId: null }),
        ).toEqual({ status: 403, error: DEPARTMENT_REQUIRED_MESSAGE });
    });

    it.each([
        ['部署スタッフ', { role: 'staff', departmentId }],
        ['所属のない管理者', { role: 'admin', departmentId: null }],
    ])('%sは許可する', (_, user) => {
        expect(accountAccessError(user)).toBeNull();
    });

    it('ログイン画面へ表示する理由は403の2種類に限る', () => {
        expect(ACCOUNT_RESTRICTION_MESSAGES).toEqual([
            PENDING_APPROVAL_MESSAGE,
            DEPARTMENT_REQUIRED_MESSAGE,
        ]);
    });
});

describe('updateUserRoleSchema', () => {
    it.each(['user', 'staff'])('%sへの変更には部署が必要', (role) => {
        expect(updateUserRoleSchema.safeParse({ role }).success).toBe(false);
        expect(
            updateUserRoleSchema.safeParse({ role, departmentId }).success,
        ).toBe(true);
    });

    it('管理者への変更は部署を省略できる', () => {
        expect(updateUserRoleSchema.safeParse({ role: 'admin' }).success).toBe(
            true,
        );
    });

    it('未知のロールを拒否する', () => {
        expect(
            updateUserRoleSchema.safeParse({ role: 'owner', departmentId })
                .success,
        ).toBe(false);
    });
});
