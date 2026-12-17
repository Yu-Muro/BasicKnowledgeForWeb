import { describe, expect, it } from '@jest/globals';
import {
    ROLE_OPTIONS,
    roleLabel,
    toUserRole,
} from '@frontend/app/(authenticated)/dashboard/roleLabels';

describe('ダッシュボードのロール表示', () => {
    it('BackendのロールをUIの選択肢として同じ順序で並べる', () => {
        expect(ROLE_OPTIONS).toEqual([
            { value: 'user', label: '承認待ち' },
            { value: 'staff', label: 'スタッフ' },
            { value: 'admin', label: '管理者' },
        ]);
    });

    it.each(['viewer', '', 'ADMIN'])(
        '未知のロール「%s」は権限のない承認待ちとして扱う',
        (role) => {
            expect(toUserRole(role)).toBe('user');
            expect(roleLabel(role)).toBe('承認待ち');
        },
    );
});
