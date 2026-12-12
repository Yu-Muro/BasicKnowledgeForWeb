import {
    USER_ROLES,
    type UserRole,
} from '@backend/src/infrastructure/validators/rolePolicy';

/** ダッシュボードに表示するロール名。値はBackendのUSER_ROLESと一致させる。 */
export const ROLE_LABELS: Record<UserRole, string> = {
    user: '承認待ち',
    staff: 'スタッフ',
    admin: '管理者',
};

export const ROLE_OPTIONS = USER_ROLES.map((role) => ({
    value: role,
    label: ROLE_LABELS[role],
}));

/** 未知のロールは権限を持たない承認待ちとして扱う。 */
export function toUserRole(role: string): UserRole {
    return USER_ROLES.find((known) => known === role) ?? 'user';
}

export function roleLabel(role: string): string {
    return ROLE_LABELS[toUserRole(role)];
}
