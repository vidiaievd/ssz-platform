import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

const STANDARD_FIELDS = new Set([
  'statusCode',
  'error',
  'message',
  'path',
  'timestamp',
  'correlationId',
]);

// Matched by name and text: importing the Prisma namespace here breaks jest.
function isMalformedUuid(exception: unknown): boolean {
  return (
    exception instanceof Error &&
    exception.name === 'PrismaClientKnownRequestError' &&
    exception.message.includes('invalid input syntax for type uuid')
  );
}

// Global exception filter — catches everything and returns a consistent RFC 7807-style body.
// HttpException: status and message are passed through as-is, and so are any other fields a
// handler put in the body on purpose (`currentUpdatedAt` of a 409, `issues` of a refused
// notation) — the standard fields below always win over them.
// Anything else: logged as an unexpected error and returned as 500.
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<Request & { correlationId?: string }>();
    const response = ctx.getResponse<Response>();

    const correlationId = request.correlationId ?? crypto.randomUUID();
    const path = request.url;
    const timestamp = new Date().toISOString();

    let statusCode: number;
    let error: string;
    let message: string;
    let extra: Record<string, unknown> = {};

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      error = this.statusText(statusCode);

      const responseBody = exception.getResponse();
      if (typeof responseBody === 'string') {
        message = responseBody;
      } else if (typeof responseBody === 'object' && responseBody !== null) {
        const body = responseBody as Record<string, unknown>;
        const raw = body['message'];
        extra = Object.fromEntries(
          Object.entries(body).filter(([key]) => !STANDARD_FIELDS.has(key)),
        );
        // eslint-disable-next-line @typescript-eslint/no-base-to-string
        message = Array.isArray(raw) ? raw.join('; ') : String(raw ?? exception.message);
      } else {
        message = exception.message;
      }
    } else if (isMalformedUuid(exception)) {
      statusCode = HttpStatus.BAD_REQUEST;
      error = 'Bad Request';
      message = 'An id in the request is not a valid UUID';

      this.logger.warn({ correlationId, path }, 'Malformed id in request');
    } else {
      statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
      error = 'Internal Server Error';
      message = 'An unexpected error occurred';

      this.logger.error(
        {
          correlationId,
          path,
          err:
            exception instanceof Error
              ? { message: exception.message, stack: exception.stack }
              : String(exception),
        },
        'Unhandled exception',
      );
    }

    response.status(statusCode).json({
      ...extra,
      statusCode,
      error,
      message,
      path,
      timestamp,
      correlationId,
    });
  }

  private statusText(status: number): string {
    const map: Record<number, string> = {
      400: 'Bad Request',
      401: 'Unauthorized',
      403: 'Forbidden',
      404: 'Not Found',
      405: 'Method Not Allowed',
      409: 'Conflict',
      410: 'Gone',
      422: 'Unprocessable Entity',
      429: 'Too Many Requests',
      500: 'Internal Server Error',
      502: 'Bad Gateway',
      503: 'Service Unavailable',
    };
    return map[status] ?? 'Error';
  }
}
