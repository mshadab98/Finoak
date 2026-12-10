import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';

/**
 * HTTP-level setup shared by main.ts and e2e tests, so tests run the app
 * exactly as production does. Validation, the exception filter and the
 * response interceptor are registered globally in AppModule.
 */
export function setupApp(app: INestApplication): void {
  const config = app.get(ConfigService);

  app.use(helmet());

  // Web portal का server (BFF) इसी machine पर proxy है → असली client IP उसके header से
  const trustProxy = config.get<string>('app.trustProxy');
  if (trustProxy === 'loopback') {
    const httpAdapter = app.getHttpAdapter().getInstance() as { set: (name: string, value: string) => void };
    httpAdapter.set('trust proxy', 'loopback');
  }

  app.enableCors({
    origin: config.getOrThrow<string>('app.frontendUrl'),
    credentials: true,
  });

  app.setGlobalPrefix(config.getOrThrow<string>('app.apiPrefix'));

  app.enableShutdownHooks();
}
