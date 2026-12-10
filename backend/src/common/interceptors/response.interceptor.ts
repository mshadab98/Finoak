import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import { Observable, map } from 'rxjs';

export interface SuccessResponseBody<T> {
  success: true;
  statusCode: number;
  data: T;
  timestamp: string;
}

/**
 * Global response interceptor: wraps every successful HTTP response in one
 * consistent envelope. Errors are shaped by HttpExceptionFilter instead.
 *
 * Streams/files are passed through untouched. `undefined` becomes `null`
 * so `data` is always present in the JSON.
 */
@Injectable()
export class ResponseInterceptor<T> implements NestInterceptor<
  T,
  SuccessResponseBody<T | null> | StreamableFile
> {
  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<SuccessResponseBody<T | null> | StreamableFile> {
    if (context.getType() !== 'http') {
      return next.handle() as Observable<SuccessResponseBody<T | null>>;
    }

    const response = context.switchToHttp().getResponse<Response>();

    return next.handle().pipe(
      map((data) => {
        if (data instanceof StreamableFile) {
          return data;
        }
        return {
          success: true as const,
          statusCode: response.statusCode,
          data: data === undefined ? null : data,
          timestamp: new Date().toISOString(),
        };
      }),
    );
  }
}
