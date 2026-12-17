import type { IAuthenticationRepository } from '../../infrastructure/repositories/auth/IAuthenticationRepository';
import { ACCOUNT_RESTRICTION_MESSAGES } from '../../infrastructure/validators/rolePolicy';
import type { ILoginUseCase, LoginInput, LoginResult } from './ILoginUseCase';

export class LoginUseCase implements ILoginUseCase {
    constructor(private readonly authentication: IAuthenticationRepository) {}
    async execute(input: LoginInput): Promise<LoginResult> {
        try {
            const response = await this.authentication.signIn(
                input.email,
                input.password,
                input.headers,
            );
            if (!response.ok) {
                if (response.status >= 500) {
                    return {
                        success: false,
                        status: 503,
                        error: 'ログイン処理中にエラーが発生しました',
                    };
                }
                // 4xxの本文が壊れていても利用者の誤りを障害として扱わない。
                const { message = '' } = (await response
                    .json()
                    .catch(() => ({}))) as { message?: string };
                return {
                    success: false,
                    status:
                        response.status === 429
                            ? 429
                            : response.status === 403
                              ? 403
                              : 401,
                    error:
                        response.status === 429
                            ? '試行回数が多すぎます。しばらくしてから再試行してください'
                            : response.status === 403 &&
                                ACCOUNT_RESTRICTION_MESSAGES.includes(message)
                              ? message
                              : 'メールアドレスまたはパスワードが正しくありません',
                };
            }
            return {
                success: true,
                data: { cookies: response.headers.getSetCookie() },
            };
        } catch {
            return {
                success: false,
                error: 'ログイン処理中にエラーが発生しました',
                status: 503,
            };
        }
    }
}
