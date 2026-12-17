import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

const mockRouter = {
    refresh: jest.fn(),
    prefetch: jest.fn(),
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    forward: jest.fn(),
};
jest.mock('next/navigation', () => ({
    useRouter: () => mockRouter,
}));

jest.mock('@frontend/app/actions/dashboard', () => ({
    changePasswordAction: jest.fn(),
    updateUserRoleAction: jest.fn(),
    updateUserDepartmentAction: jest.fn(),
    deleteUserAction: jest.fn(),
}));

const actions =
    require('@frontend/app/actions/dashboard') as typeof import('@frontend/app/actions/dashboard');
const UserRolePanel =
    require('@frontend/app/(authenticated)/dashboard/UserRolePanel')
        .default as typeof import('@frontend/app/(authenticated)/dashboard/UserRolePanel').default;

const mockUpdateRole = jest.mocked(actions.updateUserRoleAction);

const MOCK_USERS = [
    {
        id: 'user-1',
        name: '山田太郎',
        email: 'yamada@example.com',
        departmentId: 'dept-1',
        role: 'staff' as const,
    },
    {
        id: 'user-2',
        name: '管理者A',
        email: 'admin@example.com',
        role: 'admin' as const,
    },
];

beforeEach(() => {
    jest.resetAllMocks();
});

describe('UserRolePanel', () => {
    it('ユーザー一覧を表示する', () => {
        render(
            <UserRolePanel
                departments={[{ id: 'dept-1', name: '企画部' }]}
                currentUserId='admin-1'
                initialUsers={MOCK_USERS}
            />,
        );

        expect(screen.getAllByText('山田太郎').length).toBeGreaterThan(0);
        expect(screen.getAllByText('管理者A').length).toBeGreaterThan(0);
        expect(
            screen.getAllByText('yamada@example.com').length,
        ).toBeGreaterThan(0);
    });

    it('各ユーザーに変更ボタンを表示する', () => {
        render(
            <UserRolePanel
                departments={[{ id: 'dept-1', name: '企画部' }]}
                currentUserId='admin-1'
                initialUsers={MOCK_USERS}
            />,
        );

        expect(screen.getAllByRole('button', { name: '変更' })).toHaveLength(4);
    });

    it('ユーザーがいない場合に空メッセージを表示する', () => {
        render(
            <UserRolePanel
                departments={[{ id: 'dept-1', name: '企画部' }]}
                currentUserId='admin-1'
                initialUsers={[]}
            />,
        );

        expect(
            screen.getByText('登録されているユーザーはありません'),
        ).toBeInTheDocument();
    });

    it('変更ボタンクリックで updateUserRoleAction を呼ぶ', async () => {
        const user = userEvent.setup();
        mockUpdateRole.mockResolvedValue({
            success: true,
            data: Array.from(MOCK_USERS),
        });
        render(
            <UserRolePanel
                departments={[{ id: 'dept-1', name: '企画部' }]}
                currentUserId='admin-1'
                initialUsers={MOCK_USERS}
            />,
        );

        const changeButtons = screen.getAllByRole('button', { name: '変更' });
        await act(async () => {
            await user.click(changeButtons[0]);
        });

        await waitFor(() => {
            expect(mockUpdateRole).toHaveBeenCalledWith(
                'user-1',
                'staff',
                'dept-1',
            );
        });
    });

    it('ロールを選択して変更ボタンを押すと新しいロールで呼ばれる', async () => {
        const user = userEvent.setup();
        mockUpdateRole.mockResolvedValue({
            success: true,
            data: [{ ...MOCK_USERS[0], role: 'admin' }, MOCK_USERS[1]],
        });
        render(
            <UserRolePanel
                departments={[{ id: 'dept-1', name: '企画部' }]}
                currentUserId='admin-1'
                initialUsers={MOCK_USERS}
            />,
        );

        const selects = screen.getAllByRole('combobox', {
            name: '山田太郎のロール',
        });
        await user.selectOptions(selects[0], 'admin');

        const changeButtons = screen.getAllByRole('button', { name: '変更' });
        await act(async () => {
            await user.click(changeButtons[0]);
        });

        await waitFor(() => {
            expect(mockUpdateRole).toHaveBeenCalledWith(
                'user-1',
                'admin',
                undefined,
            );
        });
    });

    it('スナップショットが古くても更新対象ユーザーの表示ロールは新しい値を維持する', async () => {
        const user = userEvent.setup();
        // あえて古い一覧（user-1 が staff のまま）を返す
        mockUpdateRole.mockResolvedValue({
            success: true,
            data: Array.from(MOCK_USERS),
        });
        render(
            <UserRolePanel
                departments={[{ id: 'dept-1', name: '企画部' }]}
                currentUserId='admin-1'
                initialUsers={MOCK_USERS}
            />,
        );

        const selects = screen.getAllByRole('combobox', {
            name: '山田太郎のロール',
        });
        await user.selectOptions(selects[0], 'admin');

        const changeButtons = screen.getAllByRole('button', { name: '変更' });
        await act(async () => {
            await user.click(changeButtons[0]);
        });

        await waitFor(() => {
            expect(mockUpdateRole).toHaveBeenCalledWith(
                'user-1',
                'admin',
                undefined,
            );
        });
        expect(selects[0]).toHaveValue('admin');
    });

    it('ロールは承認待ち・スタッフ・管理者から選べる', () => {
        render(
            <UserRolePanel
                departments={[{ id: 'dept-1', name: '企画部' }]}
                currentUserId='admin-1'
                initialUsers={MOCK_USERS}
            />,
        );

        const [roleSelect] = screen.getAllByRole('combobox', {
            name: '山田太郎のロール',
        });
        expect(
            within(roleSelect)
                .getAllByRole('option')
                .map((option) => option.textContent),
        ).toEqual(['承認待ち', 'スタッフ', '管理者']);
        expect(roleSelect).toHaveDisplayValue('スタッフ');
    });

    it('承認待ちのユーザーを所属部署のスタッフとして承認する', async () => {
        const actor = userEvent.setup();
        const pendingUser = {
            id: 'pending-1',
            name: '佐藤花子',
            email: 'sato@example.com',
            departmentId: 'dept-1',
            role: 'user' as const,
        };
        mockUpdateRole.mockResolvedValue({
            success: true,
            data: [{ ...pendingUser, role: 'staff' }],
        });
        render(
            <UserRolePanel
                departments={[{ id: 'dept-1', name: '企画部' }]}
                currentUserId='admin-1'
                initialUsers={[pendingUser]}
            />,
        );

        const [roleSelect] = screen.getAllByRole('combobox', {
            name: '佐藤花子のロール',
        });
        expect(roleSelect).toHaveDisplayValue('承認待ち');
        expect(screen.getByTestId('role-pending-1')).toHaveTextContent(
            '承認待ち',
        );
        await actor.selectOptions(roleSelect, 'staff');
        await actor.click(screen.getAllByRole('button', { name: '変更' })[0]);

        await waitFor(() =>
            expect(mockUpdateRole).toHaveBeenCalledWith(
                'pending-1',
                'staff',
                'dept-1',
            ),
        );
        expect(await screen.findByRole('status')).toHaveTextContent(
            'ユーザーのロールを更新しました',
        );
        expect(screen.getByTestId('role-pending-1')).toHaveTextContent(
            'スタッフ',
        );
    });

    it('自分の管理者権限を外した場合はログイン画面へ移動する', async () => {
        const actor = userEvent.setup();
        mockUpdateRole.mockResolvedValue({ success: true });
        render(
            <UserRolePanel
                departments={[{ id: 'dept-1', name: '企画部' }]}
                currentUserId='admin-1'
                initialUsers={[
                    {
                        id: 'admin-1',
                        name: '管理者B',
                        email: 'admin-b@example.com',
                        departmentId: 'dept-1',
                        role: 'admin',
                    },
                ]}
            />,
        );

        await actor.selectOptions(
            screen.getAllByRole('combobox', { name: '管理者Bのロール' })[0],
            'staff',
        );
        await actor.click(screen.getAllByRole('button', { name: '変更' })[0]);

        await waitFor(() =>
            expect(mockRouter.replace).toHaveBeenCalledWith('/login'),
        );
        expect(mockUpdateRole).toHaveBeenCalledWith(
            'admin-1',
            'staff',
            'dept-1',
        );
        expect(mockRouter.refresh).not.toHaveBeenCalled();
    });

    it('アクション失敗時にエラーメッセージを表示する', async () => {
        const user = userEvent.setup();
        mockUpdateRole.mockResolvedValue({
            success: false,
            error: 'ロールの変更に失敗しました',
        });
        render(
            <UserRolePanel
                departments={[{ id: 'dept-1', name: '企画部' }]}
                currentUserId='admin-1'
                initialUsers={MOCK_USERS}
            />,
        );

        const changeButtons = screen.getAllByRole('button', { name: '変更' });
        await act(async () => {
            await user.click(changeButtons[0]);
        });

        await waitFor(() => {
            expect(screen.getByRole('alert')).toHaveTextContent(
                'ロールの変更に失敗しました',
            );
        });
    });
});

describe('所属部署とユーザー削除', () => {
    const departments = [{ id: 'dept-1', name: '企画部' }];
    it('既存の所属未設定ユーザーを表示する', () => {
        render(
            <UserRolePanel
                initialUsers={[{ ...MOCK_USERS[0], departmentId: null }]}
                departments={departments}
                currentUserId='user-2'
            />,
        );
        expect(screen.getAllByText('所属未設定')).toHaveLength(2);
    });
    it('部署を選択して管理者が保存する', async () => {
        const user = userEvent.setup();
        jest.mocked(actions.updateUserDepartmentAction).mockResolvedValue({
            success: true,
            data: MOCK_USERS,
        });
        render(
            <UserRolePanel
                initialUsers={[{ ...MOCK_USERS[0], departmentId: null }]}
                departments={departments}
                currentUserId='user-2'
            />,
        );
        await user.selectOptions(
            screen.getAllByRole('combobox', { name: '山田太郎の部署' })[0],
            'dept-1',
        );
        await user.click(
            screen.getAllByRole('button', { name: '部署を保存' })[0],
        );
        await waitFor(() =>
            expect(actions.updateUserDepartmentAction).toHaveBeenCalledWith(
                'user-1',
                'dept-1',
            ),
        );
        expect(screen.getByRole('status')).toHaveTextContent(
            '所属部署を更新しました',
        );
    });
    it.each([
        ['承認待ち', 'user'],
        ['スタッフ', 'staff'],
    ] as const)(
        '部署未選択のまま%sへ変更しようとすると拒否する',
        async (_label, role) => {
            const user = userEvent.setup();
            render(
                <UserRolePanel
                    initialUsers={[{ ...MOCK_USERS[0], departmentId: null }]}
                    departments={departments}
                    currentUserId='user-2'
                />,
            );
            await user.selectOptions(
                screen.getAllByRole('combobox', {
                    name: '山田太郎のロール',
                })[0],
                role,
            );
            await user.click(
                screen.getAllByRole('button', { name: '変更' })[0],
            );
            expect(mockUpdateRole).not.toHaveBeenCalled();
            expect(screen.getByRole('alert')).toHaveTextContent(
                '管理者以外には部署を選択してください',
            );
        },
    );
    it('確認後にユーザーを削除し一覧から除く', async () => {
        const user = userEvent.setup();
        global.confirm = jest.fn<typeof confirm>().mockReturnValue(true);
        jest.mocked(actions.deleteUserAction).mockResolvedValue({
            success: true,
            data: [],
        });
        render(
            <UserRolePanel
                initialUsers={[MOCK_USERS[0]]}
                departments={departments}
                currentUserId='user-2'
            />,
        );
        await user.click(screen.getAllByRole('button', { name: '削除' })[0]);
        await waitFor(() =>
            expect(actions.deleteUserAction).toHaveBeenCalledWith('user-1'),
        );
        expect(screen.queryByText('山田太郎')).not.toBeInTheDocument();
    });
    it('確認を取り消した場合は削除しない', async () => {
        const user = userEvent.setup();
        global.confirm = jest.fn<typeof confirm>().mockReturnValue(false);
        render(
            <UserRolePanel
                initialUsers={[MOCK_USERS[0]]}
                departments={departments}
                currentUserId='user-2'
            />,
        );
        await user.click(screen.getAllByRole('button', { name: '削除' })[0]);
        expect(actions.deleteUserAction).not.toHaveBeenCalled();
    });
    it('自分自身の削除ボタンは無効になる', () => {
        render(
            <UserRolePanel
                initialUsers={[MOCK_USERS[0]]}
                departments={departments}
                currentUserId='user-1'
            />,
        );
        for (const button of screen.getAllByRole('button', { name: '削除' }))
            expect(button).toBeDisabled();
    });
});

describe('部署一覧とユーザー所属が一致しない場合', () => {
    it('空白や未設定表示にせず、不明な部署を表示する', () => {
        render(
            <UserRolePanel
                departments={[]}
                currentUserId='admin-1'
                initialUsers={[
                    { ...MOCK_USERS[0], departmentId: 'missing-department' },
                ]}
            />,
        );
        expect(screen.getAllByText('不明な部署')).toHaveLength(2);
        const selectors = screen.getAllByRole('combobox', {
            name: `${MOCK_USERS[0].name}の部署`,
        });
        for (const selector of selectors)
            expect(selector).toHaveValue('missing-department');
        for (const button of screen.getAllByRole('button', {
            name: '部署を保存',
        }))
            expect(button).toBeDisabled();
    });
});

describe('更新成功後の一覧取得失敗', () => {
    it('削除成功を表示し対象を消して一覧再取得だけを案内する', async () => {
        global.confirm = jest.fn<typeof confirm>().mockReturnValue(true);
        jest.mocked(actions.deleteUserAction).mockResolvedValue({
            success: true,
            warning: '一覧を再取得してください',
        });
        render(
            <UserRolePanel
                initialUsers={[MOCK_USERS[0]]}
                departments={[{ id: 'dept-1', name: '企画部' }]}
                currentUserId='admin-1'
            />,
        );
        await userEvent
            .setup()
            .click(screen.getAllByRole('button', { name: '削除' })[0]);
        expect(await screen.findByRole('status')).toHaveTextContent(
            'ユーザーを削除しました',
        );
        expect(screen.queryByText('山田太郎')).not.toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: '一覧を再取得' }),
        ).toBeInTheDocument();
    });
    it('昇格で解除された所属を選択欄にも反映する', async () => {
        mockUpdateRole.mockResolvedValue({
            success: true,
            warning: '一覧を再取得してください',
        });
        render(
            <UserRolePanel
                initialUsers={[MOCK_USERS[0]]}
                departments={[{ id: 'dept-1', name: '企画部' }]}
                currentUserId='admin-1'
            />,
        );
        const actor = userEvent.setup();
        await actor.selectOptions(
            screen.getAllByRole('combobox', { name: '山田太郎のロール' })[0],
            'admin',
        );
        await actor.click(screen.getAllByRole('button', { name: '変更' })[0]);
        expect(await screen.findByRole('status')).toHaveTextContent(
            'ユーザーのロールを更新しました',
        );
        for (const select of screen.getAllByRole('combobox', {
            name: '山田太郎の部署',
        }))
            expect(select).toHaveValue('');
    });
});
