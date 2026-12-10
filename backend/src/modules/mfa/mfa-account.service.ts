import { Injectable, UnauthorizedException } from '@nestjs/common';
import { MfaService, PasswordHasher } from '@nestjs/authentication';
import { UsersService } from '../users/users.service.js';

/** MFA की हालत: चालू है या नहीं, और कितने recovery codes बचे हैं। */
export interface MfaStatus {
  enrolled: boolean;
  remainingRecoveryCodes: number;
}

/**
 * User का अपना MFA (Google Authenticator जैसे app) संभालता है।
 *
 * Security:
 *  - MFA बंद करना या नए recovery codes बनाना = नया, सही code चाहिए
 *    (सिर्फ access token काफ़ी नहीं — चोरी हुआ token MFA नहीं हटा सकता)
 *  - बंद करने के लिए password भी चाहिए
 *  - Secret और codes कभी log नहीं होते (Rule 12)
 */
@Injectable()
export class MfaAccountService {
  constructor(
    private readonly mfaService: MfaService,
    private readonly usersService: UsersService,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  /** MFA चालू है या नहीं। */
  async getStatus(userId: string): Promise<MfaStatus> {
    const enrolled = await this.mfaService.isEnrolled(userId);
    let remaining = 0;
    if (enrolled) {
      remaining = await this.mfaService.remainingRecoveryCodes(userId);
    }
    return { enrolled: enrolled, remainingRecoveryCodes: remaining };
  }

  /**
   * MFA शुरू करो: QR code के लिए otpauth:// link दो।
   * पहले से चालू हो तो library 409 देती है।
   */
  async startEnrollment(
    userId: string,
    email: string,
  ): Promise<{ otpauthUri: string }> {
    const result = await this.mfaService.enroll(userId, email);
    return { otpauthUri: result.uri };
  }

  /** App का पहला code मिलाकर MFA चालू करो; recovery codes एक ही बार दिखेंगे। */
  async confirmEnrollment(
    userId: string,
    code: string,
  ): Promise<{ recoveryCodes: string[] }> {
    const confirmed = await this.mfaService.confirm(userId, code);
    if (!confirmed) {
      throw new UnauthorizedException('Invalid code');
    }
    const recoveryCodes = await this.mfaService.generateRecoveryCodes(userId);
    return { recoveryCodes: recoveryCodes };
  }

  /** MFA बंद करो: सही password और सही code दोनों चाहिए। */
  async disable(
    userId: string,
    currentPassword: string,
    code: string,
  ): Promise<void> {
    // 1. Password जाँचो (hash check हमेशा चलता है)
    const passwordHash = await this.usersService.findPasswordHashById(userId);
    const passwordIsCorrect = await this.passwordHasher.verify(
      currentPassword,
      passwordHash,
    );
    if (!passwordIsCorrect) {
      throw new UnauthorizedException('Invalid password or code');
    }

    // 2. Code जाँचो
    await this.requireValidCode(userId, code);

    // 3. Authenticator और recovery codes हटा दो
    await this.mfaService.disable(userId);
  }

  /** नए recovery codes बनाओ (पुराने सब बेकार)। सही code चाहिए। */
  async regenerateRecoveryCodes(
    userId: string,
    code: string,
  ): Promise<{ recoveryCodes: string[] }> {
    await this.requireValidCode(userId, code);
    const recoveryCodes = await this.mfaService.generateRecoveryCodes(userId);
    return { recoveryCodes: recoveryCodes };
  }

  /** MFA चालू हो और code सही हो — नहीं तो 401। */
  private async requireValidCode(userId: string, code: string): Promise<void> {
    const enrolled = await this.mfaService.isEnrolled(userId);
    if (!enrolled) {
      throw new UnauthorizedException('Invalid password or code');
    }
    const valid = await this.mfaService.verifyTotp(userId, code);
    if (!valid) {
      throw new UnauthorizedException('Invalid password or code');
    }
  }
}
