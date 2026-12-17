import type { UserRole } from '@backend/src/infrastructure/validators/rolePolicy';

export interface UpdateUserRoleInput {
    id: string;
    role: UserRole;
    departmentId?: string;
}

export type UpdateUserRoleResult =
    | { success: true }
    | { success: false; error: string; status: number };

export interface IUpdateUserRoleUseCase {
    execute(input: UpdateUserRoleInput): Promise<UpdateUserRoleResult>;
}
