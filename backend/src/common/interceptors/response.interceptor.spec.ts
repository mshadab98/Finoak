import { CallHandler, ExecutionContext, StreamableFile } from '@nestjs/common';
import { Readable } from 'node:stream';
import { firstValueFrom, of } from 'rxjs';
import { ResponseInterceptor } from './response.interceptor.js';

function createContext(statusCode = 200, type = 'http') {
  return {
    getType: () => type,
    switchToHttp: () => ({ getResponse: () => ({ statusCode }) }),
  } as unknown as ExecutionContext;
}

function handlerOf<T>(value: T): CallHandler<T> {
  return { handle: () => of(value) };
}

describe('ResponseInterceptor', () => {
  const interceptor = new ResponseInterceptor<unknown>();

  it('wraps data in the success envelope', async () => {
    const result = await firstValueFrom(
      interceptor.intercept(
        createContext(200),
        handlerOf({ id: 'w1', balance: '10000' }),
      ),
    );

    expect(result).toEqual({
      success: true,
      statusCode: 200,
      data: { id: 'w1', balance: '10000' },
      timestamp: expect.any(String),
    });
  });

  it('uses the actual response status code (e.g. 201)', async () => {
    const result = await firstValueFrom(
      interceptor.intercept(createContext(201), handlerOf({ id: 't1' })),
    );
    expect(result).toMatchObject({ statusCode: 201 });
  });

  it('turns undefined into null', async () => {
    const result = await firstValueFrom(
      interceptor.intercept(createContext(204), handlerOf(undefined)),
    );
    expect(result).toMatchObject({ data: null });
  });

  it('passes StreamableFile through untouched', async () => {
    const file = new StreamableFile(Readable.from(['x']));
    const result = await firstValueFrom(
      interceptor.intercept(createContext(), handlerOf(file)),
    );
    expect(result).toBe(file);
  });

  it('does not wrap non-HTTP contexts', async () => {
    const result = await firstValueFrom(
      interceptor.intercept(createContext(200, 'rpc'), handlerOf('raw')),
    );
    expect(result).toBe('raw');
  });
});
