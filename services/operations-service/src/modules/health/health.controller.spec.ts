import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../../common/decorators/public.decorator.js';
import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  it('answers ok', () => {
    expect(new HealthController().check()).toEqual({ status: 'ok' });
  });

  it('is reachable without a token', () => {
    const handler = HealthController.prototype.check;
    expect(new Reflector().get(IS_PUBLIC_KEY, handler)).toBe(true);
  });
});
