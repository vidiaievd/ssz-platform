import { escapeHtml, pickEmailLocale, type EmailLocale } from './email-locale.js';

export interface WelcomeTemplateData {
  email: string;
  /** Language of the letter (`uk` / `ru` / `nb` / `en`); anything else reads English. */
  locale?: string | null;
  /** Product name in the letter (`BRAND_NAME`). */
  brand?: string;
  /** Roles from the event; the onboarding line is for learners only (tutors and schools have none). */
  roles?: string[];
}

interface Copy {
  subject: (brand: string) => string;
  paragraphs: string[];
  learner: string;
  sentTo: (email: string) => string;
}

// The welcome goes out at registration, beside the confirmation letter — it must not say "you can sign
// in now": until the address is confirmed there is no session (plan 97, rule 1).
const COPY: Record<EmailLocale, Copy> = {
  uk: {
    subject: (b) => `Ласкаво просимо до ${b}`,
    paragraphs: [
      'Ваш акаунт створено.',
      'Щоб почати, підтвердіть адресу пошти — код і посилання прийшли окремим листом.',
    ],
    learner: 'Далі кілька коротких запитань про те, яку мову ви вчите і навіщо, — і можна починати. Пояснення будуть вашою мовою.',
    sentTo: (e) => `Цей лист надіслано на ${e}.`,
  },
  ru: {
    subject: (b) => `Добро пожаловать в ${b}`,
    paragraphs: [
      'Ваш аккаунт создан.',
      'Чтобы начать, подтвердите адрес почты — код и ссылка пришли отдельным письмом.',
    ],
    learner: 'Дальше несколько коротких вопросов о том, какой язык вы учите и зачем, — и можно начинать. Объяснения будут на вашем языке.',
    sentTo: (e) => `Это письмо отправлено на ${e}.`,
  },
  nb: {
    subject: (b) => `Velkommen til ${b}`,
    paragraphs: [
      'Kontoen din er opprettet.',
      'For å komme i gang, bekreft e-postadressen din – koden og lenken kom i en egen e-post.',
    ],
    learner: 'Deretter noen korte spørsmål om hvilket språk du lærer og hvorfor, og så kan du begynne. Forklaringene får du på ditt eget språk.',
    sentTo: (e) => `Denne e-posten ble sendt til ${e}.`,
  },
  en: {
    subject: (b) => `Welcome to ${b}`,
    paragraphs: [
      'Your account has been created.',
      'To get started, confirm your email address — the code and the link came in a separate email.',
    ],
    learner: 'Then a few short questions about which language you are learning and why, and you can begin. Explanations come in your own language.',
    sentTo: (e) => `This email was sent to ${e}.`,
  },
};

/** Welcome letter on `auth.user.registered` (plan 97, step 5), in the language chosen at registration. */
export function welcomeTemplate(data: WelcomeTemplateData): { subject: string; html: string; text: string } {
  const locale = pickEmailLocale(data.locale);
  const copy = COPY[locale];
  const brand = data.brand?.trim() || 'Voxamica';
  const subject = copy.subject(brand);
  const sentTo = copy.sentTo(data.email);
  const isLearner = !data.roles || data.roles.some((r) => r.toLowerCase() === 'student');
  const paragraphs = isLearner ? [...copy.paragraphs, copy.learner] : copy.paragraphs;

  const html = `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
        <h1 style="font-size: 20px;">${escapeHtml(subject)}</h1>
        ${paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('\n        ')}
        <hr style="border: none; border-top: 1px solid #E5E7EB; margin: 24px 0;"/>
        <p style="color: #9CA3AF; font-size: 12px;">${escapeHtml(sentTo)}</p>
      </div>
    `;
  const text = [subject, ...paragraphs, sentTo].join('\n\n');

  return { subject, html, text };
}
