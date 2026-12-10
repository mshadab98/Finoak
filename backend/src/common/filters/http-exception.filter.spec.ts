import {
  ArgumentsHost,
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { HttpExceptionFilter } from './http-exception.filter.js';

function createHost(path = '/api/v1/wallets', method = 'POST') {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  const request = {
    path,
    url: `${path}?token=secret-token`,
    method,
    body: { password: 'p@ss', amount: 100 },
    headers: { authorization: 'Bearer secret-jwt' },
  };
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => request,
    }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
}

describe('HttpExceptionFilter', () => {
  let filter: HttpExceptionFilter;
  let errorSpy: ReturnType<typeof vi.spyOn>;
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    filter = new HttpExceptionFilter();
    errorSpy = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    warnSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
  });

  afterEach(() => vi.restoreAllMocks());

  it('formats a NotFoundException', () => {
    const { host, status, json } = createHost();
    filter.catch(new NotFoundException('Wallet not found'), host);

    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        statusCode: 404,
        error: 'Not Found',
        message: 'Wallet not found',
        path: '/api/v1/wallets',
      }),
    );
  });

  it('keeps validation messages as an array', () => {
    const { host, json } = createHost();
    filter.catch(
      new BadRequestException(['amount must be a positive integer']),
      host,
    );

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        error: 'Bad Request',
        message: ['amount must be a positive integer'],
      }),
    );
  });

  it('handles HttpException with a plain string response', () => {
    const { host, json } = createHost();
    filter.catch(new HttpException('Too many requests', 429), host);

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 429,
        message: 'Too many requests',
      }),
    );
  });

  it('hides internal details of unknown errors (500)', () => {
    const { host, status, json } = createHost();
    filter.catch(
      new Error('duplicate key value violates constraint "ledger_pkey"'),
      host,
    );

    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    const body = json.mock.calls[0][0];
    expect(body.message).toBe('Internal server error');
    expect(JSON.stringify(body)).not.toContain('ledger_pkey');
    expect(errorSpy).toHaveBeenCalledOnce();
  });

  it('handles non-Error throwables', () => {
    const { host, status } = createHost();
    filter.catch('something weird', host);
    expect(status).toHaveBeenCalledWith(500);
  });

  it('never logs query string, body, or auth headers (Rule 12)', () => {
    const { host } = createHost();
    filter.catch(new ForbiddenException(), host);
    filter.catch(new Error('boom'), host);

    const logged = JSON.stringify([
      ...warnSpy.mock.calls,
      ...errorSpy.mock.calls.map((c: unknown[]) => c[0]),
    ]);
    expect(logged).not.toContain('secret-token');
    expect(logged).not.toContain('secret-jwt');
    expect(logged).not.toContain('p@ss');
  });

  it('does not expose the query string in the response path', () => {
    const { host, json } = createHost();
    filter.catch(new ForbiddenException(), host);
    expect(json.mock.calls[0][0].path).toBe('/api/v1/wallets');
  });
});
