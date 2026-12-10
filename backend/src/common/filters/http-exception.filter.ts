import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

/** हर error का response इसी shape में जाता है। */
export interface ErrorResponseBody {
  success: false;
  statusCode: number;
  error: string;
  message: string | string[];
  path: string;
  timestamp: string;
}

/**
 * पूरे app का error handler। कहीं भी error आए, user को एक ही format मिलता है।
 *
 * Security (Rule 12):
 *  - अनजान error (500) में अंदर की जानकारी (SQL, stack) user को नहीं जाती
 *  - Log में सिर्फ method, path और status — body, headers, token या
 *    URL का query string कभी नहीं
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const httpContext = host.switchToHttp();
    const response = httpContext.getResponse<Response>();
    const request = httpContext.getRequest<Request>();

    // 1. Status code और message तय करो
    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let error = 'Internal Server Error';
    let message: string | string[] = 'Internal server error';

    if (exception instanceof HttpException) {
      statusCode = exception.getStatus();
      const details = readHttpExceptionDetails(exception);
      error = details.error;
      message = details.message;
    }

    // 2. सिर्फ path (query string नहीं — उसमें token हो सकता है)
    const path = request.path;

    // 3. Log करो
    if (statusCode >= 500) {
      let errorName = 'UnknownException';
      let stack: string | undefined = undefined;
      if (exception instanceof Error) {
        errorName = exception.name;
        stack = exception.stack;
      }
      this.logger.error(
        `${request.method} ${path} -> ${statusCode} (${errorName})`,
        stack,
      );
    } else {
      this.logger.warn(`${request.method} ${path} -> ${statusCode}`);
    }

    // 4. Response भेजो
    const body: ErrorResponseBody = {
      success: false,
      statusCode: statusCode,
      error: error,
      message: message,
      path: path,
      timestamp: new Date().toISOString(),
    };
    response.status(statusCode).json(body);
  }
}

/**
 * NestJS के HttpException से error का नाम और message निकालो।
 * जैसे NotFoundException('Wallet not found') →
 *   { error: 'Not Found', message: 'Wallet not found' }
 */
function readHttpExceptionDetails(exception: HttpException): {
  error: string;
  message: string | string[];
} {
  // "NotFoundException" → "NotFound" (जब exception खुद नाम न दे)
  let defaultError = exception.name.replace(/Exception$/, '');
  if (defaultError === '') {
    defaultError = 'Error';
  }

  const responseData = exception.getResponse();

  // Case 1: सिर्फ text
  if (typeof responseData === 'string') {
    return { error: defaultError, message: responseData };
  }

  // Case 2: object, जैसे { message: '...', error: 'Not Found' }
  if (typeof responseData === 'object' && responseData !== null) {
    const data = responseData as Record<string, unknown>;

    let message: string | string[] = exception.message;
    if (typeof data.message === 'string') {
      message = data.message;
    } else if (isListOfText(data.message)) {
      message = data.message; // validation errors की list
    }

    let error = defaultError;
    if (typeof data.error === 'string') {
      error = data.error;
    }

    return { error: error, message: message };
  }

  return { error: defaultError, message: exception.message };
}

/** क्या ये value strings की list है? */
function isListOfText(value: unknown): value is string[] {
  if (!Array.isArray(value)) {
    return false;
  }
  for (const item of value) {
    if (typeof item !== 'string') {
      return false;
    }
  }
  return true;
}
