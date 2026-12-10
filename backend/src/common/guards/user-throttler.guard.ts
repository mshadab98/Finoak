import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/**
 * Rate limit किसके नाम पर गिनें:
 *  - login किया user → उसकी id (web portal के server से सारे admins एक ही IP से आते हैं,
 *    इसलिए IP पर गिनना गलत होता — एक admin बाकी सबको रोक देता)
 *  - बिना login → IP (login/register brute force से बचाव)
 */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(request: Record<string, unknown>): Promise<string> {
    const user = request.user as { id?: unknown } | undefined;
    if (user !== undefined && user !== null && typeof user.id === 'string') {
      return `user:${user.id}`;
    }
    const ip = request.ip;
    if (typeof ip === 'string') {
      return `ip:${ip}`;
    }
    return 'ip:unknown';
  }
}
