import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import { Observable, map } from 'rxjs';

/** हर सफल response इसी shape में जाता है। */
export interface SuccessResponseBody<T> {
  success: true;
  statusCode: number;
  data: T;
  timestamp: string;
}

type InterceptorOutput<T> = SuccessResponseBody<T | null> | StreamableFile;

/**
 * हर सफल response को एक ही format में लपेटता है:
 *   { success: true, statusCode, data, timestamp }
 *
 * Errors इसमें नहीं आते — वो HttpExceptionFilter संभालता है।
 * File download (StreamableFile) को नहीं लपेटा जाता।
 */
@Injectable()
export class ResponseInterceptor<T> implements NestInterceptor<
  T,
  InterceptorOutput<T>
> {
  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<InterceptorOutput<T>> {
    // HTTP के अलावा कुछ हो (जैसे background job) तो जैसा है वैसा जाने दो
    if (context.getType() !== 'http') {
      return next.handle() as Observable<InterceptorOutput<T>>;
    }

    const response = context.switchToHttp().getResponse<Response>();

    return next.handle().pipe(
      map((data: T) => {
        return wrapResponse(data, response.statusCode);
      }),
    );
  }
}

/** Handler ने जो लौटाया, उसे success वाले format में लपेटो। */
function wrapResponse<T>(data: T, statusCode: number): InterceptorOutput<T> {
  if (data instanceof StreamableFile) {
    return data;
  }

  // कुछ न लौटाया हो तो null, ताकि "data" field हमेशा रहे
  let responseData: T | null = data;
  if (data === undefined) {
    responseData = null;
  }

  return {
    success: true,
    statusCode: statusCode,
    data: responseData,
    timestamp: new Date().toISOString(),
  };
}
