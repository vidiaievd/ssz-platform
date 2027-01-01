import { escapeHtml, pickEmailLocale, type EmailLocale } from './email-locale.js';

export interface EmailVerificationTemplateData {
  email: string;
  verificationUrl: string;
  /** How long the link is good for. */
  expiresInMinutes: number;
  /**
   * Six-digit code for the screen that registered (plan 97, step 5). `null` when auth's code store was
   * down — the letter then carries the link alone.
   */
  code?: string | null;
  /** How long the code is good for; falls back to 30 when the event left it out. */
  codeExpiresInMinutes?: number | null;
  /** Language of the letter (`uk` / `ru` / `nb` / `en`); anything else reads English. */
  locale?: string | null;
  /** Product name in the letter (`BRAND_NAME`). */
  brand?: string;
}

interface Copy {
  subject: string;
  codeIntro: (minutes: number) => string;
  linkIntro: (minutes: number) => string;
  linkOnlyIntro: (minutes: number) => string;
  button: string;
  copyLink: string;
  ignore: string;
}

/** Whole hours read as hours ("24 hours", not "1440 minutes"); anything else stays in minutes. */
const wholeHours = (m: number): number | null => (m >= 60 && m % 60 === 0 ? m / 60 : null);
const durUk = (m: number): string => {
  const h = wholeHours(m);
  return h === null ? `${m} хв` : `${h} ${h % 10 === 1 && h % 100 !== 11 ? 'годину' : h % 10 >= 2 && h % 10 <= 4 && (h % 100 < 12 || h % 100 > 14) ? 'години' : 'годин'}`;
};
const durRu = (m: number): string => {
  const h = wholeHours(m);
  return h === null ? `${m} мин` : `${h} ${h % 10 === 1 && h % 100 !== 11 ? 'час' : h % 10 >= 2 && h % 10 <= 4 && (h % 100 < 12 || h % 100 > 14) ? 'часа' : 'часов'}`;
};
const durNb = (m: number): string => {
  const h = wholeHours(m);
  return h === null ? `${m} minutter` : `${h} ${h === 1 ? 'time' : 'timer'}`;
};
const durEn = (m: number): string => {
  const h = wholeHours(m);
  return h === null ? `${m} minutes` : `${h} ${h === 1 ? 'hour' : 'hours'}`;
};

const COPY: Record<EmailLocale, Copy> = {
  uk: {
    subject: 'Підтвердіть адресу пошти',
    codeIntro: (m) => `Введіть цей код на екрані реєстрації. Він дійсний ${durUk(m)}.`,
    linkIntro: (m) => `Або натисніть кнопку — посилання дійсне ${durUk(m)}.`,
    linkOnlyIntro: (m) => `Натисніть кнопку, щоб підтвердити адресу. Посилання дійсне ${durUk(m)}.`,
    button: 'Підтвердити адресу',
    copyLink: 'Якщо кнопка не працює, скопіюйте посилання в браузер:',
    ignore: 'Якщо ви не створювали акаунт, просто проігноруйте цей лист.',
  },
  ru: {
    subject: 'Подтвердите адрес почты',
    codeIntro: (m) => `Введите этот код на экране регистрации. Он действует ${durRu(m)}.`,
    linkIntro: (m) => `Или нажмите кнопку — ссылка действует ${durRu(m)}.`,
    linkOnlyIntro: (m) => `Нажмите кнопку, чтобы подтвердить адрес. Ссылка действует ${durRu(m)}.`,
    button: 'Подтвердить адрес',
    copyLink: 'Если кнопка не работает, скопируйте ссылку в браузер:',
    ignore: 'Если вы не создавали аккаунт, просто проигнорируйте это письмо.',
  },
  nb: {
    subject: 'Bekreft e-postadressen din',
    codeIntro: (m) => `Skriv inn denne koden på registreringssiden. Den gjelder i ${durNb(m)}.`,
    linkIntro: (m) => `Eller trykk på knappen – lenken gjelder i ${durNb(m)}.`,
    linkOnlyIntro: (m) => `Trykk på knappen for å bekrefte adressen. Lenken gjelder i ${durNb(m)}.`,
    button: 'Bekreft adressen',
    copyLink: 'Hvis knappen ikke virker, kopier lenken inn i nettleseren:',
    ignore: 'Hvis du ikke har opprettet en konto, kan du se bort fra denne e-posten.',
  },
  en: {
    subject: 'Confirm your email address',
    codeIntro: (m) => `Enter this code on the sign-up screen. It is valid for ${durEn(m)}.`,
    linkIntro: (m) => `Or press the button — the link is valid for ${durEn(m)}.`,
    linkOnlyIntro: (m) => `Press the button to confirm your address. The link is valid for ${durEn(m)}.`,
    button: 'Confirm address',
    copyLink: 'If the button does not work, copy this link into your browser:',
    ignore: 'If you did not create an account, you can ignore this email.',
  },
};

const DEFAULT_CODE_MINUTES = 30;

/**
 * «Confirm your address» (plan 97, step 5): the code first and large — it is what the app and the web
 * ask for — and the link below it as the fallback. The code is not in the subject: a lock-screen preview
 * should not show it.
 */
export function emailVerificationTemplate(
  data: EmailVerificationTemplateData,
): { subject: string; html: string; text: string } {
  const locale = pickEmailLocale(data.locale);
  const copy = COPY[locale];
  const brand = data.brand?.trim() || 'Voxamica';
  const subject = `${brand}: ${copy.subject}`;
  const code = data.code && /^\d{6}$/.test(data.code) ? data.code : null;
  const codeMinutes = data.codeExpiresInMinutes ?? DEFAULT_CODE_MINUTES;
  const url = escapeHtml(data.verificationUrl);

  const codeBlock = code
    ? `
        <p>${escapeHtml(copy.codeIntro(codeMinutes))}</p>
        <p style="font-size: 32px; font-weight: bold; letter-spacing: 8px; font-family: monospace; margin: 16px 0;">${code}</p>
        <p>${escapeHtml(copy.linkIntro(data.expiresInMinutes))}</p>`
    : `
        <p>${escapeHtml(copy.linkOnlyIntro(data.expiresInMinutes))}</p>`;

  const html = `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
        <h1 style="font-size: 20px;">${escapeHtml(subject)}</h1>${codeBlock}
        <p><a href="${url}" style="display: inline-block; padding: 12px 24px; background: #4F46E5; color: #FFFFFF; text-decoration: none; border-radius: 6px;">${escapeHtml(copy.button)}</a></p>
        <p>${escapeHtml(copy.copyLink)}</p>
        <p style="word-break: break-all; color: #4F46E5;">${url}</p>
        <hr style="border: none; border-top: 1px solid #E5E7EB; margin: 24px 0;"/>
        <p style="color: #9CA3AF; font-size: 12px;">${escapeHtml(copy.ignore)}</p>
      </div>
    `;

  const textLines = code
    ? [subject, copy.codeIntro(codeMinutes), code, `${copy.linkIntro(data.expiresInMinutes)}\n${data.verificationUrl}`]
    : [subject, `${copy.linkOnlyIntro(data.expiresInMinutes)}\n${data.verificationUrl}`];
  const text = [...textLines, copy.ignore].join('\n\n');

  return { subject, html, text };
}
