import { welcomeTemplate } from '../../../../src/infrastructure/email/templates/welcome.template.js';

describe('welcomeTemplate', () => {
  it('defaults to English and the Voxamica brand', () => {
    const r = welcomeTemplate({ email: 'user@example.com' });
    expect(r.subject).toBe('Welcome to Voxamica');
    expect(r.html).toContain('user@example.com');
  });

  it.each([
    ['uk', 'Ласкаво просимо до Voxamica'],
    ['ru', 'Добро пожаловать в Voxamica'],
    ['nb', 'Velkommen til Voxamica'],
    ['en', 'Welcome to Voxamica'],
  ])('writes %s', (locale, subject) => {
    const r = welcomeTemplate({ email: 'user@example.com', locale });
    expect(r.subject).toBe(subject);
    expect(r.text).toContain(subject);
  });

  it('does not promise a session before the address is confirmed', () => {
    const r = welcomeTemplate({ email: 'user@example.com' });
    expect(r.text).not.toMatch(/log in|sign in/i);
    expect(r.text).toContain('confirm your email address');
  });

  it('tells a learner about the questions ahead, not a tutor', () => {
    expect(welcomeTemplate({ email: 'a@b.c', roles: ['student'] }).text).toContain('a few short questions');
    expect(welcomeTemplate({ email: 'a@b.c', roles: ['tutor'] }).text).not.toContain('a few short questions');
  });

  it('uses the configured brand and escapes the address', () => {
    const r = welcomeTemplate({ email: '<x>@example.com', brand: 'VoxOrd' });
    expect(r.subject).toBe('Welcome to VoxOrd');
    expect(r.html).toContain('&lt;x&gt;@example.com');
  });

  it('text does not contain html tags', () => {
    expect(welcomeTemplate({ email: 'user@example.com', locale: 'ru' }).text).not.toMatch(/<[^>]+>/);
  });
});
