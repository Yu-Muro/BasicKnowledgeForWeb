import type { IAuthenticationRepository } from '@backend/src/infrastructure/repositories/auth/IAuthenticationRepository';
import {
    DEPARTMENT_REQUIRED_MESSAGE,
    PENDING_APPROVAL_MESSAGE,
} from '@backend/src/infrastructure/validators/rolePolicy';
import { LoginUseCase } from '@backend/src/use-cases/auth/LoginUseCase';
import { describe, expect, it, jest } from '@jest/globals';

const INVALID_CREDENTIALS = 'メールアドレスまたはパスワードが正しくありません';

function login(response: Response) {
    const authentication: IAuthenticationRepository = {
        signIn: jest
            .fn<IAuthenticationRepository['signIn']>()
            .mockResolvedValue(response),
        signOut: jest.fn<IAuthenticationRepository['signOut']>(),
        getSessionUserId:
            jest.fn<IAuthenticationRepository['getSessionUserId']>(),
    };
    return new LoginUseCase(authentication).execute({
        email: 'user@example.com',
        password: 'password123',
        headers: new Headers(),
    });
}

describe('LoginUseCase', () => {
    it('認証サービスの障害をパスワード不一致として返さない', async () => {
        expect(await login(new Response('unavailable', { status: 500 }))).toEqual({
            success: false,
            status: 503,
            error: 'ログイン処理中にエラーが発生しました',
        });
    });
    it.each([PENDING_APPROVAL_MESSAGE, DEPARTMENT_REQUIRED_MESSAGE])(
        'アカウント制限の理由「%s」はそのまま返す',
        async (message) => {
            expect(
                await login(Response.json({ message }, { status: 403 })),
            ).toEqual({ success: false, status: 403, error: message });
        },
    );
    it.each([
        [403, { message: 'Invalid origin' }],
        [401, { message: PENDING_APPROVAL_MESSAGE }],
        [401, { message: 'Invalid email or password' }],
    ])(
        '制限理由以外の%iの本文は認証失敗の文言に置き換える',
        async (status, body) => {
            expect(await login(Response.json(body, { status }))).toEqual({
                success: false,
                status,
                error: INVALID_CREDENTIALS,
            });
        },
    );
    it('JSONでない4xxも障害ではなく認証失敗として返す', async () => {
        expect(
            await login(new Response('Unauthorized', { status: 401 })),
        ).toEqual({ success: false, status: 401, error: INVALID_CREDENTIALS });
    });
    it('試行回数の超過を429で返す', async () => {
        expect(
            await login(Response.json({ message: 'Too many' }, { status: 429 })),
        ).toEqual({
            success: false,
            status: 429,
            error: '試行回数が多すぎます。しばらくしてから再試行してください',
        });
    });
});
