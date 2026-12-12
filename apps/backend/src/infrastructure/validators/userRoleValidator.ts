import { z } from 'zod';
import { USER_ROLES } from './rolePolicy';
export const updateUserRoleSchema = z
    .object({
        role: z.enum(USER_ROLES),
        departmentId: z.string().uuid().optional(),
    })
    .refine((data) => data.role === 'admin' || !!data.departmentId, {
        message: '管理者以外には部署の指定が必要です',
        path: ['departmentId'],
    });
export const updateUserDepartmentSchema = z.object({
    departmentId: z.string().uuid(),
});
export type UpdateUserRoleBody = z.infer<typeof updateUserRoleSchema>;

export const restoreUserSchema = z.object({
    departmentId: z.string().uuid().optional(),
});
