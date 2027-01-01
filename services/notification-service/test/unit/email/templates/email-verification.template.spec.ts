import { emailVerificationTemplate } from '../../../../src/infrastructure/email/templates/email-verification.template.js';

describe('emailVerificationTemplate', () => {
  const data = {
    email: 'verify@example.com',
    verificationUrl: 'https://app.example.com/verify-email?token=abc123',
    expiresInMinutes: 1440,
    code: '482913',
    codeExpiresInMinutes: 30,
  };

  it('defaults to English and the Voxamica brand', () => {
    const r = emailVerificationTemplate(data);
    expect(r.subject).toBe('Voxamica: Confirm your email address');
    expect(r.text).toContain('valid for 30 minutes');
  });

  it('carries both the code and the link, in html and text', () => {
    const r = emailVerificationTemplate(data);
    expect(r.html).toContain('482913');
    expect(r.html).toContain(data.verificationUrl);
    expect(r.text).toContain('482913');
    expect(r.text).toContain(data.verificationUrl);
    expect(r.text).toContain('24 hours');
  });

  it('never puts the code in the subject (lock-screen previews)', () => {
    for (const locale of ['uk', 'ru', 'nb', 'en']) {
      expect(emailVerificationTemplate({ ...data, locale }).subject).not.toContain('482913');
    }
  });

  it('without a code the letter is the link alone', () => {
    const r = emailVerificationTemplate({ ...data, code: null, codeExpiresInMinutes: null });
    expect(r.html).toContain(data.verificationUrl);
    expect(r.text).toContain('Press the button to confirm');
    expect(r.text).not.toMatch(/\b\d{6}\b/);
    expect(r.html).not.toContain('letter-spacing');
  });

  it('drops a malformed code rather than printing it', () => {
    const r = emailVerificationTemplate({ ...data, code: '<b>12</b>' });
    expect(r.html).not.toContain('<b>12</b>');
    expect(r.html).not.toContain('letter-spacing');
  });

  it.each([
    ['uk', 'Підтвердіть адресу пошти', 'дійсний 30 хв'],
    ['ru', 'Подтвердите адрес почты', 'действует 30 мин'],
    ['nb', 'Bekreft e-postadressen din', 'gjelder i 30 minutter'],
    ['en', 'Confirm your email address', 'valid for 30 minutes'],
  ])('writes %s', (locale, subject, codeLine) => {
    const r = emailVerificationTemplate({ ...data, locale });
    expect(r.subject).toBe(`Voxamica: ${subject}`);
    expect(r.text).toContain(codeLine);
  });

  it('reads a regional or unknown locale sensibly', () => {
    expect(emailVerificationTemplate({ ...data, locale: 'nb-NO' }).subject).toContain('Bekreft');
    expect(emailVerificationTemplate({ ...data, locale: 'de' }).subject).toContain('Confirm');
    expect(emailVerificationTemplate({ ...data, locale: null }).subject).toContain('Confirm');
  });

  it('uses the configured brand', () => {
    expect(emailVerificationTemplate({ ...data, brand: 'VoxOrd' }).subject).toBe('VoxOrd: Confirm your email address');
  });

  it('falls back to 30 minutes when the event gave no code lifetime', () => {
    expect(emailVerificationTemplate({ ...data, codeExpiresInMinutes: undefined }).text).toContain('valid for 30 minutes');
  });

  it('escapes the link in html', () => {
    const r = emailVerificationTemplate({ ...data, verificationUrl: 'https://x/v?a=1&b="2"' });
    expect(r.html).toContain('a=1&amp;b=&quot;2&quot;');
  });

  it('text does not contain html tags', () => {
    expect(emailVerificationTemplate(data).text).not.toMatch(/<[^>]+>/);
  });

  it.each([
    ['uk', '24 години.', '30 хв.'],
    ['ru', '24 часа.', '30 мин.'],
    ['nb', '24 timer.', '30 minutter.'],
    ['en', '24 hours.', '30 minutes.'],
  ])('says whole hours as hours, never 1440 minutes (%s)', (locale, hours, minutes) => {
    const out = emailVerificationTemplate({ ...data, locale });
    expect(out.text).toContain(hours);
    expect(out.text).toContain(minutes);
    expect(out.text).not.toContain('1440');
  });

  it('keeps odd lengths in minutes and the singular hour', () => {
    expect(emailVerificationTemplate({ ...data, expiresInMinutes: 90 }).text).toContain('90 minutes.');
    expect(emailVerificationTemplate({ ...data, expiresInMinutes: 60 }).text).toContain('1 hour.');
  });
});
