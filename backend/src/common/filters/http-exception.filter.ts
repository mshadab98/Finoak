import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

export interface ErrorResponseBody {
  success: false;
  statusCode: number;
  error: string;
  message: string | string[];
  path: string;
  timestamp: string;
}

/**
 * Global exception filter: every error leaves the API in one consistent shape.
 *
 * Security (Rule 12): unknown errors never leak internals (stack, SQL, etc.)
 * to the client, and logs contain only method, path (no query string) and
 * status — never request body, headers, tokens or user data.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const isHttp = exception instanceof HttpException;
    const statusCode = isHttp
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    const { error, message } = isHttp
      ? HttpExceptionFilter.extract(exception)
      : { error: 'Internal Server Error', message: 'Internal server error' };

    // Path only — query strings can carry tokens or identifiers.
    const path = request.path;

    if (statusCode >= 500) {
      const reason =
        exception instanceof Error ? exception.name : 'UnknownException';
      this.logger.error(
        `${request.method} ${path} -> ${statusCode} (${reason})`,
        exception instanceof Error ? exception.stack : undefined,
      );
    } else {
      this.logger.warn(`${request.method} ${path} -> ${statusCode}`);
    }

    const body: ErrorResponseBody = {
      success: false,
      statusCode,
      error,
      message,
      path,
      timestamp: new Date().toISOString(),
    };

    response.status(statusCode).json(body);
  }

  private static extract(exception: HttpException): {
    error: string;
    message: string | string[];
  } {
    const res = exception.getResponse();
    const fallbackError = exception.name.replace(/Exception$/, '') || 'Error';

    if (typeof res === 'string') {
      return { error: fallbackError, message: res };
    }

    if (typeof res === 'object' && res !== null) {
      const obj = res as Record<string, unknown>;
      const message =
        typeof obj.message === 'string' ||
        (Array.isArray(obj.message) &&
          obj.message.every((m) => typeof m === 'string'))
          ? (obj.message as string | string[])
          : exception.message;
      const error = typeof obj.error === 'string' ? obj.error : fallbackError;
      return { error, message };
    }

    return { error: fallbackError, message: exception.message };
  }
}
