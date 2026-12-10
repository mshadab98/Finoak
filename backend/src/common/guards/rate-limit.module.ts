import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { UserThrottlerGuard } from './user-throttler.guard.js';

/**
 * Rate limit guard अलग module में, ताकि AppModule में इसे Authentication के *बाद*
 * import किया जा सके — तब guard चलते समय request.user भरा होता है और limit per-user लगती है।
 */
@Module({
  providers: [{ provide: APP_GUARD, useClass: UserThrottlerGuard }],
})
export class RateLimitModule {}
