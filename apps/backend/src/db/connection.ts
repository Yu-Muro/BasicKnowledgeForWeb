import { drizzle } from 'drizzle-orm/cockroach';
import { accessCodes, users } from './schema';

interface Hyperdrive {
    connectionString: string;
}

export interface ServiceBinding {
    fetch(input: Request | URL | string, init?: RequestInit): Promise<Response>;
}

export interface R2ObjectBody {
    body: ReadableStream;
    httpMetadata?: { contentType?: string };
}

export interface R2Bucket {
    put(
        key: string,
        value:
            | ReadableStream
            | ArrayBuffer
            | ArrayBufferView
            | string
            | null
            | Blob,
        options?: object,
    ): Promise<object>;
    get(key: string): Promise<R2ObjectBody | null>;
    delete(key: string): Promise<void>;
}

export interface PublicAuthRateLimiter {
    limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Env {
    PUBLIC_AUTH_RATE_LIMIT_ENABLED?: string;
    PUBLIC_AUTH_RATE_LIMITER?: PublicAuthRateLimiter;
    HYPERDRIVE: Hyperdrive;
    JWT_SECRET: string;
    BETTER_AUTH_SECRET: string;
    BETTER_AUTH_URL: string;
    SHOP_ITEM_ASSET_BUCKET: R2Bucket;
    SHOP_ITEM_ASSET_BASE_URL: string;
    EMAIL_WORKER?: ServiceBinding;
}

export function createDatabaseClient(env: Env) {
    return drizzle({
        connection: {
            connectionString: env.HYPERDRIVE.connectionString,
            max: 5,
            connectionTimeoutMillis: 5_000,
        },
    });
}

// Export tables for use in other files
export { accessCodes, users };
