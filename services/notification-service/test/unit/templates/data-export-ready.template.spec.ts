import { dataExportReadyTemplate } from '../../../src/infrastructure/email/templates/data-export-ready.template.js';

describe('dataExportReadyTemplate (plan 96, step 15)', () => {
  const base = { screenUrl: 'https://app.test/uk/account/security', expiresAt: '2026-12-09T10:00:00.000Z' };

  it.each([
    ['uk', 'Ваші дані готові'],
    ['ru', 'Ваши данные готовы'],
    ['nb', 'Dataene dine er klare'],
    ['en', 'Your data is ready'],
    ['de', 'Your data is ready'],
    [null, 'Your data is ready'],
  ])('writes in %s', (locale, subject) => {
    const out = dataExportReadyTemplate({ ...base, locale });
    expect(out.subject).toContain(subject);
    expect(out.text).toContain(base.screenUrl);
    expect(out.html).toContain(`href="${base.screenUrl}"`);
  });

  it.each(['uk', 'ru', 'nb', 'en'])('names the last day and never doubles a dot after it (%s)', (locale) => {
    const out = dataExportReadyTemplate({ ...base, locale });
    expect(out.text).toMatch(/2026/);
    expect(out.text).not.toMatch(/\.\./);
  });

  it('a broken date still reads', () => {
    expect(dataExportReadyTemplate({ ...base, expiresAt: 'nope', locale: 'en' }).text).toContain('in 7 days');
  });
});
