import { escapeHtml, formatEmailDate, pickEmailLocale, sentence, type EmailLocale } from './email-locale.js';

export interface DataExportReadyTemplateData {
  /** `uiLocale` of the learner; anything but uk / ru / nb reads English. */
  locale: string | null;
  /** The web screen that gives the download — never the file itself: the link must not work without a session. */
  screenUrl: string;
  /** When the archive and its file links stop working. */
  expiresAt: string;
}

interface Copy {
  subject: string;
  paragraphs: string[];
  button: string;
}

const FOOTER: Record<EmailLocale, string> = {
  uk: 'Це автоматичний лист, відповідати на нього не потрібно.',
  ru: 'Это автоматическое письмо, отвечать на него не нужно.',
  nb: 'Dette er en automatisk e-post, du trenger ikke svare.',
  en: 'This is an automatic message, there is no need to reply.',
};

const UNKNOWN_DATE: Record<EmailLocale, string> = { uk: 'за 7 днів', ru: 'через 7 дней', nb: 'om 7 dager', en: 'in 7 days' };

// The letter names neither the archive's contents nor its size: whoever reads the mailbox learns only that
// an archive exists, and opening it takes a signed-in session.
function copyFor(locale: EmailLocale, until: string): Copy {
  return {
    uk: {
      subject: 'Ваші дані готові до завантаження',
      paragraphs: [
        'Архів з усіма вашими даними на платформі зібрано.',
        sentence(`Завантажити його можна в розділі «Безпека» вашого акаунта до ${until}`),
        'Якщо ви не просили архів, змініть пароль і зверніться до підтримки.',
      ],
      button: 'Відкрити «Безпеку»',
    },
    ru: {
      subject: 'Ваши данные готовы к загрузке',
      paragraphs: [
        'Архив со всеми вашими данными на платформе собран.',
        sentence(`Скачать его можно в разделе «Безопасность» вашего аккаунта до ${until}`),
        'Если вы не запрашивали архив, смените пароль и обратитесь в поддержку.',
      ],
      button: 'Открыть «Безопасность»',
    },
    nb: {
      subject: 'Dataene dine er klare til nedlasting',
      paragraphs: [
        'Arkivet med alle dataene dine på plattformen er klart.',
        sentence(`Du kan laste det ned under «Sikkerhet» i kontoen din fram til ${until}`),
        'Hvis du ikke ba om arkivet, bytt passord og kontakt support.',
      ],
      button: 'Åpne «Sikkerhet»',
    },
    en: {
      subject: 'Your data is ready to download',
      paragraphs: [
        'The archive of all your data on the platform is ready.',
        sentence(`You can download it under "Security" in your account until ${until}`),
        'If you did not ask for it, change your password and contact support.',
      ],
      button: 'Open "Security"',
    },
  }[locale];
}

/** «Your data is ready» (plan 96, step 15) — after `ops.data_export.ready`. */
export function dataExportReadyTemplate(data: DataExportReadyTemplateData): { subject: string; html: string; text: string } {
  const locale = pickEmailLocale(data.locale);
  const copy = copyFor(locale, formatEmailDate(data.expiresAt, locale) ?? UNKNOWN_DATE[locale]);

  const html = `
      <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
        <h1 style="font-size: 20px;">${escapeHtml(copy.subject)}</h1>
        ${copy.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('\n        ')}
        <p><a href="${escapeHtml(data.screenUrl)}" style="display: inline-block; padding: 10px 16px; background: #2563EB; color: #FFFFFF; text-decoration: none; border-radius: 6px;">${escapeHtml(copy.button)}</a></p>
        <hr style="border: none; border-top: 1px solid #E5E7EB; margin: 24px 0;"/>
        <p style="color: #9CA3AF; font-size: 12px;">${FOOTER[locale]}</p>
      </div>
    `;
  const text = `${copy.subject}\n\n${copy.paragraphs.join('\n\n')}\n\n${copy.button}: ${data.screenUrl}\n\n${FOOTER[locale]}`;

  return { subject: copy.subject, html, text };
}
