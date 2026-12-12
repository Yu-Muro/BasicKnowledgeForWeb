import { fetchFromBackend } from '@frontend/app/lib/backendFetch';
import { middleware } from '@frontend/middleware';
import { verify } from 'hono/jwt';
import { NextRequest } from 'next/server';

jest.mock('@frontend/app/lib/backendFetch', () => ({
    fetchFromBackend: jest.fn(),
}));
const mockBackendFetch = jest.mocked(fetchFromBackend);

// hono/jwt の verify をモック化し、JWT の実署名検証をテストから分離する
jest.mock('hono/jwt', () => ({
    verify: jest.fn(),
}));

const mockVerify = verify as jest.Mock;

/**
 * テスト用 NextRequest を生成するヘルパー。
 * cookies は Cookie ヘッダーとして渡す (NextRequest のクッキーパーサーが参照する)。
 */
function createRequest(
    pathname: string,
    cookies: Record<string, string> = {},
): NextRequest {
    const cookieStr = Object.entries(cookies)
        .map(([k, v]) => `${k}=${v}`)
        .join('; ');
    const init: RequestInit = cookieStr
        ? { headers: { cookie: cookieStr } }
        : {};
    return new NextRequest(`http://localhost${pathname}`, init);
}

const adminPayload = {
    id: 'admin-id',
    role: 'admin',
    exp: 9_999_999_999,
};
const accessPayload = { event_id: 'event-1', exp: 9_999_999_999 };

beforeEach(() => {
    mockVerify.mockReset();
    mockBackendFetch.mockReset();
    mockBackendFetch.mockImplementation(async (_path, init) => {
        const cookie = (init?.headers as Record<string, string>)?.Cookie ?? '';
        if (cookie.includes('tampered'))
            return new Response('{}', { status: 401 });
        const user = cookie.includes('staff.token')
            ? { ...adminPayload, id: 'staff-id', role: 'staff' }
            : adminPayload;
        return new Response(JSON.stringify(user));
    });
});

// ─── 公開ページ ───────────────────────────────────────────────────────────────

describe('公開ページ', () => {
    it('/login は認証なしで通過できること', async () => {
        const res = await middleware(createRequest('/login'));
        expect(res.headers.get('location')).toBeNull();
    });

    it('/register は認証なしで通過できること', async () => {
        const res = await middleware(createRequest('/register'));
        expect(res.headers.get('location')).toBeNull();
    });

    it('/access は認証なしで通過できること', async () => {
        const res = await middleware(createRequest('/access'));
        expect(res.headers.get('location')).toBeNull();
    });

    it('有効な auth_token がある場合 /login から /dashboard にリダイレクトされること', async () => {
        mockVerify.mockResolvedValue(adminPayload);
        const res = await middleware(
            createRequest('/login', { auth_token: 'valid.admin.token' }),
        );
        expect(res.status).toBe(307);
        expect(res.headers.get('location')).toContain('/dashboard');
    });

    it('部署スタッフは/dashboardへ移動すること', async () => {
        mockVerify.mockResolvedValue({
            id: 'staff-id',
            role: 'staff',
            exp: 9_999_999_999,
        });
        const res = await middleware(
            createRequest('/login', { auth_token: 'staff.token' }),
        );
        expect(res.headers.get('location')).toContain('/dashboard');
    });

    it('有効な access_token がある場合 /access から / にリダイレクトされること', async () => {
        mockVerify.mockResolvedValue(accessPayload);
        const res = await middleware(
            createRequest('/access', { access_token: 'valid.access.token' }),
        );
        expect(res.status).toBe(307);
        expect(res.headers.get('location')).toContain('/');
    });

    it('admin の auth_token がある場合 /access から / にリダイレクトされること', async () => {
        mockVerify.mockResolvedValue(adminPayload);
        const res = await middleware(
            createRequest('/access', { auth_token: 'valid.admin.token' }),
        );
        expect(res.status).toBe(307);
        expect(res.headers.get('location')).toContain('/');
    });

    it('部署スタッフは/へ移動すること', async () => {
        mockVerify.mockResolvedValue({
            id: 'staff-id',
            role: 'staff',
            exp: 9_999_999_999,
        });
        const res = await middleware(
            createRequest('/access', { auth_token: 'staff.token' }),
        );
        expect(res.headers.get('location')).toContain('/');
    });
});

// ─── /admin/* 保護 ────────────────────────────────────────────────────────────

describe('/admin/* 保護', () => {
    it('admin ロールの auth_token があれば通過できること', async () => {
        mockVerify.mockResolvedValue(adminPayload);
        const res = await middleware(
            createRequest('/admin/dashboard', {
                auth_token: 'valid.admin.token',
            }),
        );
        expect(res.headers.get('location')).toBeNull();
    });

    it('auth_token がない場合は /login にリダイレクトされること', async () => {
        const res = await middleware(createRequest('/admin/dashboard'));
        expect(res.status).toBe(307);
        expect(res.headers.get('location')).toContain('/login');
    });

    it('staff ロールのトークンは /login にリダイレクトされること', async () => {
        mockVerify.mockResolvedValue({
            id: 'staff-id',
            role: 'staff',
            exp: 9_999_999_999,
        });
        const res = await middleware(
            createRequest('/admin/dashboard', { auth_token: 'staff.token' }),
        );
        expect(res.status).toBe(307);
        expect(res.headers.get('location')).toContain('/login');
    });
});

// ─── /dashboard 保護 ──────────────────────────────────────────────────────────

describe('/dashboard 保護', () => {
    it('admin ロールの auth_token があれば通過できること', async () => {
        mockVerify.mockResolvedValue(adminPayload);
        const res = await middleware(
            createRequest('/dashboard', { auth_token: 'valid.admin.token' }),
        );
        expect(res.headers.get('location')).toBeNull();
    });

    it('auth_token がない場合は /login にリダイレクトされること', async () => {
        const res = await middleware(createRequest('/dashboard'));
        expect(res.status).toBe(307);
        expect(res.headers.get('location')).toContain('/login');
    });

    it('部署スタッフはダッシュボードにアクセスできること', async () => {
        mockVerify.mockResolvedValue({
            id: 'staff-id',
            role: 'staff',
            exp: 9_999_999_999,
        });
        const res = await middleware(
            createRequest('/dashboard', { auth_token: 'staff.token' }),
        );
        expect(res.status).toBe(200);
        expect(res.headers.get('location')).toBeNull();
    });
});

// ─── コンテンツページ保護 ─────────────────────────────────────────────────────

describe('コンテンツページ保護', () => {
    it('admin の auth_token があればコンテンツページを通過できること', async () => {
        mockVerify.mockResolvedValue(adminPayload);
        const res = await middleware(
            createRequest('/', { auth_token: 'valid.admin.token' }),
        );
        expect(res.headers.get('location')).toBeNull();
    });

    it('有効な access_token があれば一般ユーザーはコンテンツページを通過できること', async () => {
        mockVerify.mockResolvedValue(accessPayload);
        const res = await middleware(
            createRequest('/events', { access_token: 'valid.access.token' }),
        );
        expect(res.headers.get('location')).toBeNull();
    });

    it('認証なしでは /access にリダイレクトされること', async () => {
        const res = await middleware(createRequest('/'));
        expect(res.status).toBe(307);
        expect(res.headers.get('location')).toContain('/access');
    });

    it('認証なしで /rooms, /shop サブパスでも /access にリダイレクトされること', async () => {
        const paths = ['/rooms', '/shop', '/search'];
        for (const path of paths) {
            const res = await middleware(createRequest(path));
            expect(res.status).toBe(307);
            expect(res.headers.get('location')).toContain('/access');
        }
    });
});

// ─── fail-closed: JWT_SECRET 未設定 / 不正署名 ────────────────────────────────

describe('fail-closed: verify エラー時はアクセス拒否', () => {
    it('/admin/* へのアクセスは verify エラーで /login にリダイレクトされること', async () => {
        mockVerify.mockRejectedValue(
            new Error('signature verification failed'),
        );
        const res = await middleware(
            createRequest('/admin/dashboard', {
                auth_token: 'tampered.token',
            }),
        );
        expect(res.status).toBe(307);
        expect(res.headers.get('location')).toContain('/login');
    });

    it('コンテンツページへのアクセスは verify エラーで /access にリダイレクトされること', async () => {
        // auth_token・access_token 両方を渡しても両方 verify が失敗する場合
        mockVerify.mockRejectedValue(new Error('invalid secret'));
        const res = await middleware(
            createRequest('/', {
                auth_token: 'tampered.token',
                access_token: 'tampered.access',
            }),
        );
        expect(res.status).toBe(307);
        expect(res.headers.get('location')).toContain('/access');
    });
});

describe('現在のアカウント状態による保護', () => {
    it('古い管理者トークンでも降格後は管理画面へ入れない', async () => {
        mockVerify.mockResolvedValue(adminPayload);
        mockBackendFetch.mockResolvedValue(
            new Response(JSON.stringify({ ...adminPayload, role: 'staff' })),
        );
        const res = await middleware(
            createRequest('/admin/access-codes', {
                auth_token: 'old.admin.token',
            }),
        );
        expect(res.headers.get('location')).toContain('/login');
    });
    it('削除後は古い管理者トークンでログイン画面から転送されない', async () => {
        mockVerify.mockResolvedValue(adminPayload);
        mockBackendFetch.mockResolvedValue(new Response('{}', { status: 401 }));
        const res = await middleware(
            createRequest('/login', { auth_token: 'deleted.admin.token' }),
        );
        expect(res.headers.get('location')).toBeNull();
    });
    it('認証情報の確認が失敗した場合は管理画面へ入れない', async () => {
        mockVerify.mockResolvedValue(adminPayload);
        mockBackendFetch.mockRejectedValue(new Error('offline'));
        const res = await middleware(
            createRequest('/dashboard', { auth_token: 'old.admin.token' }),
        );
        expect(res.status).toBe(503);
        expect(res.headers.get('location')).toBeNull();
        expect(await res.text()).toContain('もう一度試す');
    });
});

describe('認証の一時障害と会期閲覧', () => {
    it.each(['/', '/rooms', '/timetable'])(
        '%sで所属未設定なら会期コードの入力へ誘導する',
        async (path) => {
            mockVerify.mockResolvedValue(adminPayload);
            mockBackendFetch.mockResolvedValue(
                new Response('{}', { status: 403 }),
            );
            const response = await middleware(
                createRequest(path, { auth_token: 'old.token' }),
            );
            expect(response.status).toBe(307);
            expect(response.headers.get('location')).toContain('/access');
        },
    );
    it.each([403, 503])(
        '/departmentsは認証エラー%sを専用の案内で表示する',
        async (status) => {
            mockVerify.mockResolvedValue(adminPayload);
            mockBackendFetch.mockResolvedValue(new Response('{}', { status }));
            const response = await middleware(
                createRequest('/departments', { auth_token: 'old.token' }),
            );
            expect(response.status).toBe(status);
            expect(await response.text()).toContain(
                status === 403 ? '管理者に' : '再試行',
            );
        },
    );
    it('/departmentsは部署スタッフを管理画面へ通さない', async () => {
        mockVerify.mockResolvedValue({ ...adminPayload, role: 'staff' });
        mockBackendFetch.mockResolvedValue(
            new Response(JSON.stringify({ ...adminPayload, role: 'staff' })),
        );
        const response = await middleware(
            createRequest('/departments', { auth_token: 'staff.token' }),
        );
        expect(response.status).toBe(307);
        expect(response.headers.get('location')).toContain('/login');
    });
    it.each(['/dashboard', '/admin/access-codes', '/rooms'])(
        '%sで503ならログイン画面へ転送せず再試行を案内する',
        async (path) => {
            mockVerify.mockResolvedValue(adminPayload);
            mockBackendFetch.mockResolvedValue(
                new Response('{}', { status: 503 }),
            );
            const response = await middleware(
                createRequest(path, { auth_token: 'admin.token' }),
            );
            expect(response.status).toBe(503);
            expect(response.headers.get('location')).toBeNull();
            expect(response.headers.get('Retry-After')).toBe('30');
            expect(response.headers.get('Cache-Control')).toBe('no-store');
            expect(await response.text()).toContain('再試行');
        },
    );
    it('403は所属確認の案内を表示し未認証と混同しない', async () => {
        mockVerify.mockResolvedValue(adminPayload);
        mockBackendFetch.mockResolvedValue(new Response('{}', { status: 403 }));
        const response = await middleware(
            createRequest('/dashboard', { auth_token: 'admin.token' }),
        );
        expect(response.status).toBe(403);
        expect(response.headers.get('location')).toBeNull();
        expect(await response.text()).toContain('管理者に');
    });
    it('有効な会期トークンで閲覧できる場合は認証DBを照会しない', async () => {
        mockVerify.mockImplementation(async (token) =>
            token === 'access.token' ? accessPayload : adminPayload,
        );
        mockBackendFetch.mockRejectedValue(new Error('offline'));
        const response = await middleware(
            createRequest('/rooms', {
                auth_token: 'admin.token',
                access_token: 'access.token',
            }),
        );
        expect(response.status).toBe(200);
        expect(response.headers.get('location')).toBeNull();
        expect(mockBackendFetch).not.toHaveBeenCalled();
    });
});

describe('公開画面のアカウント確認は入力経路を阻害しない', () => {
    it.each(
        ['/login', '/access'].flatMap((path) =>
            [403, 503, 'offline'].map((status) => ({ path, status })),
        ),
    )('$path / $status でも入力画面を表示する', async ({ path, status }) => {
        mockVerify.mockResolvedValue(adminPayload);
        if (status === 'offline')
            mockBackendFetch.mockRejectedValue(new Error('offline'));
        else
            mockBackendFetch.mockResolvedValue(
                new Response('{}', { status: Number(status) }),
            );
        const response = await middleware(
            createRequest(path, { auth_token: 'old.token' }),
        );
        expect(response.status).toBe(200);
        expect(response.headers.get('location')).toBeNull();
    });
});

it('管理者セッションはBackendで検証しJWTとして検証しない', async () => {
    const response = await middleware(
        createRequest('/admin/dashboard', {
            auth_token: 'opaque-admin-session',
        }),
    );
    expect(response.status).toBe(200);
    expect(mockVerify).not.toHaveBeenCalled();
    expect(mockBackendFetch).toHaveBeenCalledWith(
        '/api/auth/me',
        expect.objectContaining({
            headers: { Cookie: 'auth_token=opaque-admin-session' },
            cache: 'no-store',
        }),
    );
});

it.each([
    '/',
    '/timetable',
    '/rooms',
    '/events',
    '/shop',
    '/others',
    '/search',
])('部署スタッフはアクセスコードなしで%sを利用できる', async (path) => {
    const res = await middleware(
        createRequest(path, { auth_token: 'staff.token' }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('location')).toBeNull();
});
it('部署管理画面への部署スタッフの直接アクセスを拒否する', async () => {
    const res = await middleware(
        createRequest('/departments', { auth_token: 'staff.token' }),
    );
    expect(res.headers.get('location')).toContain('/login');
});

describe('承認待ちのユーザー', () => {
    const pendingUser = { ...adminPayload, id: 'pending-id', role: 'user' };

    it('ログイン画面からダッシュボードへ転送しない', async () => {
        mockBackendFetch.mockResolvedValue(
            new Response(JSON.stringify(pendingUser)),
        );
        const res = await middleware(
            createRequest('/login', { auth_token: 'pending.token' }),
        );
        expect(res.status).toBe(200);
        expect(res.headers.get('location')).toBeNull();
    });

    it.each(['/dashboard', '/rooms', '/admin/access-codes'])(
        '%sを利用できない',
        async (path) => {
            mockBackendFetch.mockResolvedValue(
                new Response(JSON.stringify(pendingUser)),
            );
            const res = await middleware(
                createRequest(path, { auth_token: 'pending.token' }),
            );
            expect(res.status).not.toBe(200);
        },
    );
});
