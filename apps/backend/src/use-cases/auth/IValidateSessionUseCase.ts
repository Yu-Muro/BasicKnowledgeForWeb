export type SessionUser = {
    id: string;
    name: string;
    email: string;
    role: string;
    departmentId?: string | null;
};
export type SessionResult =
    | { success: true; data: SessionUser }
    | { success: false; error: string; status: 401 | 403 | 503 };
export interface IValidateSessionUseCase {
    /** Better Authのセッションが指す利用者を、DBの現在のロール・所属・削除状態で検証する。 */
    execute(userId: string): Promise<SessionResult>;
}
