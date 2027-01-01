import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3005),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('debug'),

  DATABASE_URL: z.string().optional(),

  RABBITMQ_URL: z.string().optional(),
  RABBITMQ_EXCHANGE: z.string().default('notification.events'),

  REDIS_HOST: z.string().default('localhost'),
  REDIS_PORT: z.coerce.number().int().positive().default(6379),
  REDIS_PASSWORD: z.string().optional(),

  JWT_PUBLIC_KEY: z.string().optional(),
  JWT_PUBLIC_KEY_PATH: z.string().optional(),
  JWT_ISSUER: z.string().default('https://auth.ssz-platform.internal'),
  JWT_AUDIENCE: z.string().default('ssz-services'),

  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().int().positive().default(1025),
  SMTP_SECURE: z
    .string()
    .default('false')
    .transform((v) => v === 'true'),
  SMTP_USER: z.string().default(''),
  SMTP_PASS: z.string().default(''),

  EMAIL_FROM_NAME: z.string().default('Voxamica'),
  EMAIL_FROM_ADDRESS: z.string().default('noreply@ssz.local'),
  /** Product name inside letters (plan 97, R9); one setting until the brand is settled (OQ-23). */
  BRAND_NAME: z.string().default('Voxamica'),

  APP_BASE_URL: z.string().default('http://localhost:3000'),

  // ── The review digest (plan 47.5) ────────────────────────────────────────────
  // Two neighbours and one shared secret: the engine knows what is waiting, the
  // organization service knows who reviews it, and every internal route on the platform
  // is gated by `x-internal-token` rather than a borrowed user token.
  EXERCISE_SERVICE_URL: z.string().optional(),
  ORGANIZATION_SERVICE_URL: z.string().optional(),
  INTERNAL_SERVICE_TOKEN: z.string().optional(),
  /**
   * How often teachers hear about their queue. A platform constant rather than a school
   * setting, until somebody asks otherwise (plan 47 §4.2): another field in a school's
   * settings costs more than this flexibility is worth today.
   */
  REVIEW_DIGEST_INTERVAL_HOURS: z.coerce.number().int().positive().max(24).default(6),
  /** Off by default: a job that writes to people should be turned on deliberately. */
  REVIEW_DIGEST_ENABLED: z
    .string()
    .default('false')
    .transform((v) => v === 'true'),

  /**
   * How long before a model's verdict counts by itself a teacher is warned (plan 80, R3).
   * Rides on `REVIEW_DIGEST_ENABLED`: it is the same conversation with the same people.
   */
  REVIEW_TERM_WARNING_HOURS: z.coerce.number().int().positive().max(168).default(24),

  // ── Lesson reminders (plan 62, open question 2) ──────────────────────────────
  // The schedule knows when a lesson is; this service decides whether to tell the
  // learner about it the evening before.
  SCHEDULING_SERVICE_URL: z.string().optional(),
  /** Where a school owner's address and language come from (plan 90, phase 5, step 9). */
  PROFILE_SERVICE_URL: z.string().optional(),
  /** The hour, in UTC, at which tomorrow's lessons are announced. */
  LESSON_REMINDER_HOUR: z.coerce.number().int().min(0).max(23).default(18),
  /** Off by default, like every other job that writes to people. */
  LESSON_REMINDER_ENABLED: z
    .string()
    .default('false')
    .transform((v) => v === 'true'),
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
  app: { port: number; nodeEnv: string; logLevel: string; baseUrl: string };
  database: { url: string | undefined };
  rabbitmq: { url: string | undefined; exchange: string };
  redis: { host: string; port: number; password: string | undefined };
  jwt: { publicKey: string | undefined; publicKeyPath: string | undefined; issuer: string; audience: string };
  review: {
    exerciseServiceUrl: string | undefined;
    organizationServiceUrl: string | undefined;
    internalToken: string | undefined;
    digestIntervalHours: number;
    digestEnabled: boolean;
    termWarningHours: number;
  };
  lessonReminder: {
    schedulingServiceUrl: string | undefined;
    organizationServiceUrl: string | undefined;
    internalToken: string | undefined;
    hour: number;
    enabled: boolean;
  };
  profile: { serviceUrl: string | undefined; internalToken: string | undefined };
  /** What other services send in `x-internal-token` to this service's own `internal/*` routes. */
  internal: { token: string | undefined };
  email: {
    host: string;
    port: number;
    secure: boolean;
    user: string;
    pass: string;
    fromName: string;
    fromAddress: string;
    brandName: string;
  };
}

export default (): AppConfig => {
  const env = envSchema.parse(process.env);
  return {
    app: { port: env.PORT, nodeEnv: env.NODE_ENV, logLevel: env.LOG_LEVEL, baseUrl: env.APP_BASE_URL },
    database: { url: env.DATABASE_URL },
    rabbitmq: { url: env.RABBITMQ_URL, exchange: env.RABBITMQ_EXCHANGE },
    redis: { host: env.REDIS_HOST, port: env.REDIS_PORT, password: env.REDIS_PASSWORD },
    jwt: {
      publicKey: env.JWT_PUBLIC_KEY,
      publicKeyPath: env.JWT_PUBLIC_KEY_PATH,
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
    },
    review: {
      exerciseServiceUrl: env.EXERCISE_SERVICE_URL,
      organizationServiceUrl: env.ORGANIZATION_SERVICE_URL,
      internalToken: env.INTERNAL_SERVICE_TOKEN,
      digestIntervalHours: env.REVIEW_DIGEST_INTERVAL_HOURS,
      digestEnabled: env.REVIEW_DIGEST_ENABLED,
      termWarningHours: env.REVIEW_TERM_WARNING_HOURS,
    },
    lessonReminder: {
      schedulingServiceUrl: env.SCHEDULING_SERVICE_URL,
      organizationServiceUrl: env.ORGANIZATION_SERVICE_URL,
      internalToken: env.INTERNAL_SERVICE_TOKEN,
      hour: env.LESSON_REMINDER_HOUR,
      enabled: env.LESSON_REMINDER_ENABLED,
    },
    profile: { serviceUrl: env.PROFILE_SERVICE_URL, internalToken: env.INTERNAL_SERVICE_TOKEN },
    internal: { token: env.INTERNAL_SERVICE_TOKEN },
    email: {
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      user: env.SMTP_USER,
      pass: env.SMTP_PASS,
      fromName: env.EMAIL_FROM_NAME,
      fromAddress: env.EMAIL_FROM_ADDRESS,
      brandName: env.BRAND_NAME,
    },
  };
};
