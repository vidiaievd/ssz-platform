import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import type { AppConfig } from '../../config/configuration.js';

/**
 * Protects `internal/*` routes called by other services (no user JWT there): `x-internal-token`
 * must equal `INTERNAL_SERVICE_TOKEN`. Pair with `@Public()` to pass the global JWT guard.
 * An unset token refuses everyone rather than letting everyone in.
 */
@Injectable()
export class InternalAuthGuard implements CanActivate {
  constructor(private readonly config: ConfigService<AppConfig, true>) {}

  canActivate(context: ExecutionContext): boolean {
    const token = context.switchToHttp().getRequest<Request>().headers['x-internal-token'];
    const expected = this.config.get('internal.token', { infer: true });
    if (!expected || token !== expected) {
      throw new UnauthorizedException('Invalid or missing x-internal-token');
    }
    return true;
  }
}
