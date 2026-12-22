import type { ExecutionContext } from '@nestjs/common';
import { UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { InternalAuthGuard } from '../../../../src/common/guards/internal-auth.guard.js';
import type { AppConfig } from '../../../../src/config/configuration.js';
import { EventArchiveController } from '../../../../src/modules/event-archive/event-archive.controller.js';

const request = (headers: Record<string, string>): ExecutionContext =>
  ({ switchToHttp: () => ({ getRequest: () => ({ headers }) }) }) as unknown as ExecutionContext;

// The archive keeps payloads as published, password-reset links included (plan 91, 1.8-188).
describe('EventArchiveController', () => {
  it('stands behind the service token', () => {
    expect(Reflect.getMetadata('__guards__', EventArchiveController)).toContain(InternalAuthGuard);
  });

  it('refuses a call without the token or with a wrong one', () => {
    const guard = new InternalAuthGuard({ get: () => 'secret' } as unknown as ConfigService<AppConfig>);

    expect(() => guard.canActivate(request({}))).toThrow(UnauthorizedException);
    expect(() => guard.canActivate(request({ 'x-internal-token': 'nope' }))).toThrow(UnauthorizedException);
    expect(guard.canActivate(request({ 'x-internal-token': 'secret' }))).toBe(true);
  });
});
