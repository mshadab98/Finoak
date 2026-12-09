import { registerAs } from '@nestjs/config';

export default registerAs('app', () => ({
  name: process.env.APP_NAME || 'Ledgoryx',
  port: Number(process.env.PORT || 4000),
  environment: process.env.NODE_ENV || 'development',
  apiPrefix: process.env.API_PREFIX || 'api/v1',
  frontendUrl:
    process.env.FRONTEND_URL || 'http://localhost:3000',
}));