import { Module, ValidationPipe } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthenticationModule, type Duration } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { createObserveModule } from '@nestjs/observe';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { RateLimitModule } from './common/guards/rate-limit.module.js';

import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

import appConfig from './config/app.config.js';
import databaseConfig from './config/database.config.js';
import authConfig from './config/auth.config.js';
import kycConfig from './config/kyc.config.js';

import { validateEnv } from './config/env.validation.js';

import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';
import { ResponseInterceptor } from './common/interceptors/response.interceptor.js';

import { DatabaseModule } from './database/database.module.js';
import { AccountsModule } from './modules/accounts/accounts.module.js';
import { BeneficiariesModule } from './modules/beneficiaries/beneficiaries.module.js';
import { StatementsModule } from './modules/statements/statements.module.js';
import { ReconciliationModule } from './modules/reconciliation/reconciliation.module.js';
import { TransactionsModule } from './modules/transactions/transactions.module.js';
import { SettlementsModule } from './modules/settlements/settlements.module.js';
import { TransfersModule } from './modules/transfers/transfers.module.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { KycModule } from './modules/kyc/kyc.module.js';
import { MfaModule } from './modules/mfa/mfa.module.js';
import { UsersModule } from './modules/users/users.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      load: [appConfig, databaseConfig, authConfig, kycConfig],
      validate: validateEnv,
    }),

    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 100,
      },
    ]),

    // Telemetry तब तक बंद है जब तक .env में OBSERVE_APP_KEY न डाली जाए
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY || 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET || 'YOUR_APP_SECRET',
      serviceId: 'backend',
    }),

    DatabaseModule,
    // Background jobs (reconciliation रोज़, idempotency cleanup हर घंटे)
    ScheduleModule.forRoot(),

    // Global guard: every route needs a valid access token unless @Public().
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        accessToken: {
          key: config.getOrThrow<string>('auth.accessTokenSecret'),
          ttl: config.getOrThrow<Duration>('auth.accessTokenTtl'),
          issuer: 'finoak',
          audience: 'finoak-api',
        },
        // MFA: Google Authenticator जैसे apps वाले 6 अंकों के codes
        mfa: {
          encryption: {
            keys: [config.getOrThrow<string>('auth.mfaEncryptionKey')],
          },
          issuer: 'Finoak',
        },
        refreshToken: {
          ttl: config.getOrThrow<Duration>('auth.refreshTokenTtl'),
          absoluteTtl: config.getOrThrow<Duration>(
            'auth.refreshTokenAbsoluteTtl',
          ),
        },
      }),
    }),

    // After AuthenticationModule (its guard sets the user). Deny by default:
    // a route without @Can(), @Can.Anyone() or @Public() answers 403.
    AuthorizationModule.forRoot(),

    // Rate limit: Authentication के बाद (login के बाद per-user, पहले per-IP)
    RateLimitModule,

    AuthModule,
    UsersModule,
    MfaModule,
    KycModule,
    AdminModule,
    AccountsModule,
    BeneficiariesModule,
    TransfersModule,
    StatementsModule,
    TransactionsModule,
    ReconciliationModule,
    SettlementsModule,
  ],

  controllers: [AppController],

  providers: [
    AppService,
    {
      // Rule 09: every request body/query/param is validated on the backend.
      provide: APP_PIPE,
      useValue: new ValidationPipe({
        whitelist: true, // strip unknown fields
        forbidNonWhitelisted: true, // reject requests with unknown fields
        transform: true,
        stopAtFirstError: false,
      }),
    },
    {
      provide: APP_FILTER,
      useClass: HttpExceptionFilter,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: ResponseInterceptor,
    },
  ],
})
export class AppModule {}
