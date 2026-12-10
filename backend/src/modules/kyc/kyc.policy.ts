import { Policy } from '@nestjs/authorization';
import type { AuthUser } from '../auth/auth.types.js';
import { PermissionCode } from '../roles/roles.constants.js';

/** जिस KYC request पर action हो रहा है। */
export interface KycReviewTarget {
  subjectId: string;
}

/**
 * KYC admin area में कौन क्या कर सकता है।
 *  - viewKyc: requests और documents देखना (kyc:read)
 *  - reviewKyc: approve/reject (kyc:review)
 *  - reviewRequest: इस खास request को — अपना KYC खुद approve नहीं कर सकते
 */
@Policy()
export class KycPolicy {
  viewKyc(user: AuthUser | null): boolean {
    return hasPermission(user, PermissionCode.KycRead);
  }

  reviewKyc(user: AuthUser | null): boolean {
    return hasPermission(user, PermissionCode.KycReview);
  }

  reviewRequest(user: AuthUser, target: KycReviewTarget): boolean {
    if (!hasPermission(user, PermissionCode.KycReview)) {
      return false;
    }
    if (user.id === target.subjectId) {
      return false;
    }
    return true;
  }
}

/** क्या user के पास ये permission है? */
function hasPermission(
  user: AuthUser | null,
  permission: PermissionCode,
): boolean {
  if (user === null) {
    return false;
  }
  return user.permissions.includes(permission);
}
