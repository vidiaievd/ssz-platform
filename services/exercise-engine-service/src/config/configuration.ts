import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3006),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

  DATABASE_URL: z.string().optional(),

  RABBITMQ_URL: z.string().optional(),
  RABBITMQ_EXCHANGE: z.string().default('exercise-engine.events'),

  REDIS_HOST: z.string().default('localhost'),
  REDIS_PORT: z.coerce.number().int().positive().default(6379),
  REDIS_PASSWORD: z.string().optional(),
  REDIS_DB: z.coerce.number().int().min(0).default(5),
  REDIS_KEY_PREFIX: z.string().default('exercise-engine:'),

  JWT_PUBLIC_KEY: z.string().optional(),
  JWT_PUBLIC_KEY_PATH: z.string().optional(),
  JWT_ISSUER: z.string().default('https://auth.ssz-platform.internal'),
  JWT_AUDIENCE: z.string().default('ssz-services'),

  CONTENT_SERVICE_BASE_URL: z.string().min(1, 'CONTENT_SERVICE_BASE_URL is required'),
  CONTENT_SERVICE_TIMEOUT_MS: z.coerce.number().int().positive().default(2000),
  CONTENT_SERVICE_RETRIES: z.coerce.number().int().min(0).default(2),

  ORGANIZATION_SERVICE_BASE_URL: z.string().min(1, 'ORGANIZATION_SERVICE_BASE_URL is required'),
  ORGANIZATION_SERVICE_TIMEOUT_MS: z.coerce.number().int().positive().default(2000),
  ORGANIZATION_SERVICE_RETRIES: z.coerce.number().int().min(0).default(2),

  // Plan 70: the submit of a `read_aloud` asks media-service what the recordings are.
  MEDIA_SERVICE_BASE_URL: z.string().min(1, 'MEDIA_SERVICE_BASE_URL is required'),
  MEDIA_SERVICE_TIMEOUT_MS: z.coerce.number().int().positive().default(2000),

  // Plan 79, step 2.1c: a free-form submit with no school asks whether the learner may
  // have a model review it.
  SUBSCRIPTION_SERVICE_BASE_URL: z.string().min(1, 'SUBSCRIPTION_SERVICE_BASE_URL is required'),
  SUBSCRIPTION_SERVICE_TIMEOUT_MS: z.coerce.number().int().positive().default(2000),

  // Plan 84, step 5: a learner's check before hand-in asks ai-service while they wait. A
  // reading is one speech call per passage, so the timeout is the gateway's 120 s less a margin.
  AI_SERVICE_BASE_URL: z.string().min(1, 'AI_SERVICE_BASE_URL is required'),
  AI_SERVICE_TIMEOUT_MS: z.coerce.number().int().positive().default(110_000),

  // Plan 86, step 13.4b: a pronunciation session reads the learner's weak sounds. Same secret as
  // INTERNAL_SERVICE_TOKEN, sent as `x-service-token` — learning's header.
  LEARNING_SERVICE_BASE_URL: z.string().min(1, 'LEARNING_SERVICE_BASE_URL is required'),
  LEARNING_SERVICE_TIMEOUT_MS: z.coerce.number().int().positive().default(2000),

  INTERNAL_SERVICE_TOKEN: z.string().min(1, 'INTERNAL_SERVICE_TOKEN is required'),

  EXERCISE_DEFINITION_CACHE_TTL_SECONDS: z.coerce.number().int().positive().default(300),
  EXERCISE_PLACEMENT_CACHE_TTL_SECONDS: z.coerce.number().int().positive().default(300),

  // Plan 63 phase 9 — how long a disposable task is worth answering. Six hours by
  // default: long enough to cover a lesson and the evening after it, short enough that a
  // learner never meets a question chosen for a memory they no longer have. The ceiling
  // is what a caller asking for its own TTL is clamped to.
  PROBE_DEFAULT_TTL_SECONDS: z.coerce.number().int().positive().default(21_600),
  PROBE_MAX_TTL_SECONDS: z.coerce.number().int().positive().default(604_800),
  // How many expired probes one sweep clears. Bounded so that a sweep is a short
  // statement rather than a long lock on the table.
  PROBE_SWEEP_BATCH: z.coerce.number().int().positive().default(500),

  // Plan 80, step 4 — how often school work whose model verdict ran out of term is
  // closed by it, and how many in one pass. Terms are hours long; five minutes late is
  // nothing to anyone waiting on them.
  REVIEW_TERM_INTERVAL_MS: z.coerce.number().int().positive().default(300_000),
  REVIEW_TERM_BATCH: z.coerce.number().int().positive().default(100),

  // Plan 96, step 6 — how often open pronunciation sessions whose probe is about to run out
  // are handed in, how far ahead of the expiry they are taken, and how many in one pass. Keep
  // the window wider than the interval, or a session can expire between two passes.
  SOUND_SESSION_SWEEP_INTERVAL_MS: z.coerce.number().int().positive().default(600_000),
  SOUND_SESSION_SWEEP_AHEAD_MS: z.coerce.number().int().positive().default(900_000),
  SOUND_SESSION_SWEEP_BATCH: z.coerce.number().int().positive().default(100),

  // Plan 91, 1.8-122 — keep a pronunciation session's takes in media instead of deleting them
  // once measured, so a toneme that would not measure can be heard and tracked again. Dev only:
  // a kept take is the learner's voice, left to the orphan sweep.
  SOUND_SESSION_KEEP_TAKES: z
    .enum(['true', 'false'])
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
  app: {
    port: number;
    nodeEnv: string;
    logLevel: string;
  };
  database: {
    url: string | undefined;
  };
  rabbitmq: {
    url: string | undefined;
    exchange: string;
  };
  redis: {
    host: string;
    port: number;
    password: string | undefined;
    db: number;
    keyPrefix: string;
  };
  jwt: {
    publicKey: string | undefined;
    publicKeyPath: string | undefined;
    issuer: string;
    audience: string;
  };
  content: {
    baseUrl: string;
    timeoutMs: number;
    retries: number;
  };
  organization: {
    baseUrl: string;
    timeoutMs: number;
    retries: number;
  };
  media: {
    baseUrl: string;
    timeoutMs: number;
  };
  subscription: {
    baseUrl: string;
    timeoutMs: number;
  };
  ai: {
    baseUrl: string;
    timeoutMs: number;
  };
  learning: {
    baseUrl: string;
    timeoutMs: number;
  };
  cache: {
    exerciseDefinitionTtlSeconds: number;
    exercisePlacementTtlSeconds: number;
  };
  probes: {
    defaultTtlSeconds: number;
    maxTtlSeconds: number;
    sweepBatch: number;
  };
  reviewTerms: {
    intervalMs: number;
    batch: number;
  };
  soundSessionSweep: {
    intervalMs: number;
    aheadMs: number;
    batch: number;
    /** Plan 91, 1.8-122: takes stay in media after their measure (dev analysis only). */
    keepTakes: boolean;
  };
  internalServiceToken: string;
}

export default (): AppConfig => {
  const env = envSchema.parse(process.env);

  return {
    app: {
      port: env.PORT,
      nodeEnv: env.NODE_ENV,
      logLevel: env.LOG_LEVEL,
    },
    database: {
      url: env.DATABASE_URL,
    },
    rabbitmq: {
      url: env.RABBITMQ_URL,
      exchange: env.RABBITMQ_EXCHANGE,
    },
    redis: {
      host: env.REDIS_HOST,
      port: env.REDIS_PORT,
      password: env.REDIS_PASSWORD,
      db: env.REDIS_DB,
      keyPrefix: env.REDIS_KEY_PREFIX,
    },
    jwt: {
      publicKey: env.JWT_PUBLIC_KEY,
      publicKeyPath: env.JWT_PUBLIC_KEY_PATH,
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
    },
    content: {
      baseUrl: env.CONTENT_SERVICE_BASE_URL,
      timeoutMs: env.CONTENT_SERVICE_TIMEOUT_MS,
      retries: env.CONTENT_SERVICE_RETRIES,
    },
    organization: {
      baseUrl: env.ORGANIZATION_SERVICE_BASE_URL,
      timeoutMs: env.ORGANIZATION_SERVICE_TIMEOUT_MS,
      retries: env.ORGANIZATION_SERVICE_RETRIES,
    },
    media: {
      baseUrl: env.MEDIA_SERVICE_BASE_URL,
      timeoutMs: env.MEDIA_SERVICE_TIMEOUT_MS,
    },
    subscription: {
      baseUrl: env.SUBSCRIPTION_SERVICE_BASE_URL,
      timeoutMs: env.SUBSCRIPTION_SERVICE_TIMEOUT_MS,
    },
    ai: {
      baseUrl: env.AI_SERVICE_BASE_URL,
      timeoutMs: env.AI_SERVICE_TIMEOUT_MS,
    },
    learning: {
      baseUrl: env.LEARNING_SERVICE_BASE_URL,
      timeoutMs: env.LEARNING_SERVICE_TIMEOUT_MS,
    },
    cache: {
      exerciseDefinitionTtlSeconds: env.EXERCISE_DEFINITION_CACHE_TTL_SECONDS,
      exercisePlacementTtlSeconds: env.EXERCISE_PLACEMENT_CACHE_TTL_SECONDS,
    },
    probes: {
      defaultTtlSeconds: env.PROBE_DEFAULT_TTL_SECONDS,
      maxTtlSeconds: env.PROBE_MAX_TTL_SECONDS,
      sweepBatch: env.PROBE_SWEEP_BATCH,
    },
    reviewTerms: {
      intervalMs: env.REVIEW_TERM_INTERVAL_MS,
      batch: env.REVIEW_TERM_BATCH,
    },
    soundSessionSweep: {
      intervalMs: env.SOUND_SESSION_SWEEP_INTERVAL_MS,
      aheadMs: env.SOUND_SESSION_SWEEP_AHEAD_MS,
      batch: env.SOUND_SESSION_SWEEP_BATCH,
      keepTakes: env.SOUND_SESSION_KEEP_TAKES,
    },
    internalServiceToken: env.INTERNAL_SERVICE_TOKEN,
  };
};
