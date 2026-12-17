import { Client } from 'pg';

const client = new Client({ connectionString: process.env.DATABASE_URL });
try {
    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
    await client.connect();
    const result = await client.query<{ ready: boolean }>(`
        SELECT
            to_regclass('public.auth_sessions') IS NOT NULL
            AND to_regclass('public.auth_accounts') IS NOT NULL
            AND to_regclass('public.auth_verifications') IS NOT NULL
            AND to_regclass('public.auth_rate_limits') IS NOT NULL
            AND EXISTS (SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = 'users'
                AND column_name = 'email_verified')
            AND EXISTS (SELECT 1 FROM pg_indexes
                WHERE schemaname = 'public' AND tablename = 'users'
                AND indexname = 'users_email_lower_idx')
            AND NOT EXISTS (SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = 'departments'
                AND column_name = 'event_id') AS ready
    `);
    if (result.rows[0]?.ready !== true) throw new Error('migration not ready');
    console.log('認証migrationの適用を確認しました');
} catch {
    console.error(
        '認証migrationが未完了、またはDBを確認できません。部署移行の完了、大文字小文字だけが異なるメールアドレスの重複、DB状態を確認してください。',
    );
    process.exitCode = 1;
} finally {
    await client.end();
}
