import { registerAs } from '@nestjs/config';

export default registerAs('app', () => ({
  name: process.env.APP_NAME || 'Finoak',
  port: Number(process.env.PORT || 4000),
  environment: process.env.NODE_ENV || 'development',
  apiPrefix: process.env.API_PREFIX || 'api/v1',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',
  /** Web portal (BFF) जैसे भरोसेमंद proxy के पीछे: 'loopback' — असली client IP X-Forwarded-For से। खाली = बंद। */
  trustProxy: process.env.TRUST_PROXY || '',
}));
