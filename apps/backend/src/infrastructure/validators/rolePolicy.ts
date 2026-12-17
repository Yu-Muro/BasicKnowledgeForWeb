/**
 * 利用者ロールとアカウント状態の判定。Frontendの表示制御も同じ定義を使う。
 *
 * - user: 自己登録直後の承認待ち。閲覧・編集の権限を持たない。
 * - staff: 管理者が承認した部署スタッフ。全会期のコンテンツを閲覧・編集できる。
 * - admin: 管理者。部署・アクセスコード・利用者も管理できる。
 */
export const USER_ROLES = ['user', 'staff', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

/** コンテンツの閲覧・編集を許可するロール。 */
export const STAFF_ROLES: readonly UserRole[] = ['admin', 'staff'];
/** 部署・アクセスコード・利用者の管理を許可するロール。 */
export const ADMIN_ROLES: readonly UserRole[] = ['admin'];

export function isStaffRole(role: string | null | undefined): boolean {
    return STAFF_ROLES.some((allowed) => allowed === role);
}

export const PENDING_APPROVAL_MESSAGE = '管理者の承認後にログインできます';
export const DEPARTMENT_REQUIRED_MESSAGE =
    '所属部署が未設定です。管理者に設定を依頼してください';
/** ログイン画面へそのまま表示してよい403の理由。 */
export const ACCOUNT_RESTRICTION_MESSAGES: readonly string[] = [
    PENDING_APPROVAL_MESSAGE,
    DEPARTMENT_REQUIRED_MESSAGE,
];

type AccountState = {
    role: string;
    departmentId?: string | null;
    deletedAt?: Date | null;
};

export type AccountAccessError =
    | { status: 401; error: 'Unauthorized' }
    | { status: 403; error: string };

/** DBの現在状態でログイン・セッション利用の可否を判定する。 */
export function accountAccessError(
    user: AccountState | null | undefined,
): AccountAccessError | null {
    if (!user || user.deletedAt) return { status: 401, error: 'Unauthorized' };
    if (!isStaffRole(user.role))
        return { status: 403, error: PENDING_APPROVAL_MESSAGE };
    if (user.role !== 'admin' && !user.departmentId)
        return { status: 403, error: DEPARTMENT_REQUIRED_MESSAGE };
    return null;
}
