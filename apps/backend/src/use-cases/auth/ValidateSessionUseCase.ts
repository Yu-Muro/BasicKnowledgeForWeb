import type { IUserRepository } from '@backend/src/infrastructure/repositories/user/IUserRepository';
import { accountAccessError } from '@backend/src/infrastructure/validators/rolePolicy';
import type {
    IValidateSessionUseCase,
    SessionResult,
} from './IValidateSessionUseCase';
export class ValidateSessionUseCase implements IValidateSessionUseCase {
    constructor(private readonly users: IUserRepository) {}
    async execute(userId: string): Promise<SessionResult> {
        try {
            const user = await this.users.findById(userId);
            if (!user)
                return { success: false, error: 'Unauthorized', status: 401 };
            const error = accountAccessError(user);
            if (error) return { success: false, ...error };
            return {
                success: true,
                data: {
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    role: user.role,
                    departmentId: user.departmentId,
                },
            };
        } catch {
            return {
                success: false,
                error: '認証情報の確認に失敗しました',
                status: 503,
            };
        }
    }
}
