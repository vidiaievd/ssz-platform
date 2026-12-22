import { BadRequestException } from '@nestjs/common';
import { ExplanationLanguageParamPipe } from './explanation-language-param.pipe.js';

describe('ExplanationLanguageParamPipe', () => {
  const pipe = new ExplanationLanguageParamPipe();

  it.each(['uk', 'ru', 'nb', 'en'])('lets %s through', (code) => {
    expect(pipe.transform(code)).toBe(code);
  });

  it.each(['ua', 'UK', 'no', 'de', ''])('refuses %p with 400 INVALID_LANGUAGE', (code) => {
    expect(() => pipe.transform(code)).toThrow(BadRequestException);
  });
});
