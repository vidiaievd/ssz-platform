import { z } from 'zod';
import type { UserDataService } from '@ssz/contracts';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3012),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('debug'),

  DATABASE_URL: z.string().optional(),

  RABBITMQ_URL: z.string().optional(),

  JWT_PUBLIC_KEY: z.string().optional(),
  JWT_PUBLIC_KEY_PATH: z.string().optional(),
  JWT_ISSUER: z.string().default('https://auth.ssz-platform.internal'),
  JWT_AUDIENCE: z.string().default('ssz-services'),

  INTERNAL_SERVICE_TOKEN: z.string().default('internal-dev-token'),

  // ── The learner's data export (plan 96, step 15) ─────────────────────────────
  // Base URLs of the twelve services the collector asks (`USER_DATA_SERVICES`); a missing one fails
  // every export with that section missing, so a forgotten variable shows on the first request.
  AUTH_SERVICE_URL: z.string().optional(),
  PROFILE_SERVICE_URL: z.string().optional(),
  ORGANIZATION_SERVICE_URL: z.string().optional(),
  CONTENT_SERVICE_URL: z.string().optional(),
  LEARNING_SERVICE_URL: z.string().optional(),
  EXERCISE_ENGINE_SERVICE_URL: z.string().optional(),
  MEDIA_SERVICE_URL: z.string().optional(),
  NOTIFICATION_SERVICE_URL: z.string().optional(),
  ANALYTICS_SERVICE_URL: z.string().optional(),
  SCHEDULING_SERVICE_URL: z.string().optional(),
  AI_SERVICE_URL: z.string().optional(),
  SUBSCRIPTION_SERVICE_URL: z.string().optional(),
  /** One try of one section; a section gets two tries. */
  DATA_EXPORT_SECTION_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
  /** How often the collector looks for a waiting request. */
  DATA_EXPORT_POLL_INTERVAL_MS: z.coerce.number().int().positive().default(5_000),
  /** The web app the archive's file links point at (its BFF signs them with the reader's session). */
  DATA_EXPORT_LINK_BASE_URL: z.string().default('http://localhost:3000'),

  // ── The erasure ledger (plan 96, step 16) ────────────────────────────────────
  /** A deletion some service has not confirmed this many hours after it is shown as overdue. */
  OPS_ERASURE_OVERDUE_HOURS: z.coerce.number().positive().default(24),
});

export type Env = z.infer<typeof envSchema>;

export function validate(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    const formatted = result.error.issues
      .map((issue) => `  [${issue.path.join('.')}] ${issue.message}`)
      .join('\n');
    throw new Error(`Configuration validation failed:\n${formatted}`);
  }
  return result.data;
}

export interface AppConfig {
  app: { port: number; nodeEnv: string; logLevel: string };
  database: { url: string | undefined };
  rabbitmq: { url: string | undefined };
  jwt: { publicKey: string | undefined; publicKeyPath: string | undefined; issuer: string; audience: string };
  /**
   * Shared secret for service-to-service calls. Sent as `x-internal-token` to every service except
   * learning-service, which reads it as `x-service-token`; also checked on this service's own `internal/*`.
   */
  internalServiceToken: string;
  dataExport: {
    /** `null` where the variable is not set. */
    serviceUrls: Record<UserDataService, string | null>;
    sectionTimeoutMs: number;
    pollIntervalMs: number;
    linkBaseUrl: string;
  };
  erasure: { overdueHours: number };
}

export default (): AppConfig => {
  const env = envSchema.parse(process.env);
  return {
    app: { port: env.PORT, nodeEnv: env.NODE_ENV, logLevel: env.LOG_LEVEL },
    database: { url: env.DATABASE_URL },
    rabbitmq: { url: env.RABBITMQ_URL },
    jwt: {
      publicKey: env.JWT_PUBLIC_KEY,
      publicKeyPath: env.JWT_PUBLIC_KEY_PATH,
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
    },
    internalServiceToken: env.INTERNAL_SERVICE_TOKEN,
    dataExport: {
      serviceUrls: {
        auth: env.AUTH_SERVICE_URL ?? null,
        'user-profile': env.PROFILE_SERVICE_URL ?? null,
        organization: env.ORGANIZATION_SERVICE_URL ?? null,
        content: env.CONTENT_SERVICE_URL ?? null,
        learning: env.LEARNING_SERVICE_URL ?? null,
        'exercise-engine': env.EXERCISE_ENGINE_SERVICE_URL ?? null,
        media: env.MEDIA_SERVICE_URL ?? null,
        notification: env.NOTIFICATION_SERVICE_URL ?? null,
        analytics: env.ANALYTICS_SERVICE_URL ?? null,
        scheduling: env.SCHEDULING_SERVICE_URL ?? null,
        ai: env.AI_SERVICE_URL ?? null,
        subscription: env.SUBSCRIPTION_SERVICE_URL ?? null,
      },
      sectionTimeoutMs: env.DATA_EXPORT_SECTION_TIMEOUT_MS,
      pollIntervalMs: env.DATA_EXPORT_POLL_INTERVAL_MS,
      linkBaseUrl: env.DATA_EXPORT_LINK_BASE_URL,
    },
    erasure: { overdueHours: env.OPS_ERASURE_OVERDUE_HOURS },
  };
};
