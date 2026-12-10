import {
  Body,
  Controller,
  INestApplication,
  Module,
  Post,
} from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { Test, TestingModule } from '@nestjs/testing';
import { IsInt, IsPositive, IsString } from 'class-validator';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { setupApp } from './../src/setup-app.js';

// Test-only endpoint to prove global validation (Rule 09).
class TestTransferDto {
  @IsString()
  toWalletId: string;

  @IsInt()
  @IsPositive()
  amountMinor: number;
}

@Public()
@Controller('test-validation')
class TestValidationController {
  @Post()
  create(@Body() dto: TestTransferDto) {
    return dto;
  }
}

@Module({ controllers: [TestValidationController] })
class TestValidationModule {}

describe('App (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule, TestValidationModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1 returns the success envelope', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1').expect(200);
    expect(res.body).toMatchObject({
      success: true,
      statusCode: 200,
      data: 'Hello World!',
    });
  });

  it('sets helmet security headers', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('unknown route returns the error envelope', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/does-not-exist')
      .expect(404);
    expect(res.body).toMatchObject({ success: false, statusCode: 404 });
  });

  it('accepts a valid body', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/test-validation')
      .send({ toWalletId: 'w2', amountMinor: 10000 })
      .expect(201);
    expect(res.body.data).toEqual({ toWalletId: 'w2', amountMinor: 10000 });
  });

  it('rejects an invalid body with 400 (Rule 09)', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/test-validation')
      .send({ toWalletId: 'w2', amountMinor: -5.5 })
      .expect(400);
    expect(res.body.success).toBe(false);
    expect(Array.isArray(res.body.message)).toBe(true);
  });

  it('rejects unknown fields', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/test-validation')
      .send({ toWalletId: 'w2', amountMinor: 100, isAdmin: true })
      .expect(400);
  });
});
