import 'reflect-metadata';
import { UnauthorizedException } from '@nestjs/common';
import { MfaAccountService } from './mfa-account.service.js';

/** Fake dependencies बनाओ। */
function setup(options: { password: boolean; enrolled: boolean; code: boolean }) {
  const mfa = {
    isEnrolled: vi.fn().mockResolvedValue(options.enrolled),
    verifyTotp: vi.fn().mockResolvedValue(options.code),
    disable: vi.fn().mockResolvedValue(undefined),
    confirm: vi.fn().mockResolvedValue(options.code),
    generateRecoveryCodes: vi.fn().mockResolvedValue(['a', 'b']),
    remainingRecoveryCodes: vi.fn().mockResolvedValue(2),
  };
  const users = { findPasswordHashById: vi.fn().mockResolvedValue('hash') };
  const hasher = { verify: vi.fn().mockResolvedValue(options.password) };
  const service = new MfaAccountService(mfa as never, users as never, hasher as never);
  return { service, mfa };
}

describe('MfaAccountService', () => {
  it('disables only with correct password and code', async () => {
    const ok = setup({ password: true, enrolled: true, code: true });
    await ok.service.disable('u1', 'pw', '123456');
    expect(ok.mfa.disable).toHaveBeenCalledWith('u1');
  });

  it('wrong password: does not even check the code', async () => {
    const bad = setup({ password: false, enrolled: true, code: true });
    await expect(bad.service.disable('u1', 'pw', '123456')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(bad.mfa.verifyTotp).not.toHaveBeenCalled();
    expect(bad.mfa.disable).not.toHaveBeenCalled();
  });

  it('wrong code: nothing disabled, no recovery codes minted', async () => {
    const bad = setup({ password: true, enrolled: true, code: false });
    await expect(bad.service.disable('u1', 'pw', '123456')).rejects.toThrow();
    await expect(bad.service.regenerateRecoveryCodes('u1', '123456')).rejects.toThrow();
    expect(bad.mfa.disable).not.toHaveBeenCalled();
    expect(bad.mfa.generateRecoveryCodes).not.toHaveBeenCalled();
  });

  it('confirm with a wrong code gives no recovery codes', async () => {
    const bad = setup({ password: true, enrolled: false, code: false });
    await expect(bad.service.confirmEnrollment('u1', '123456')).rejects.toThrow();
    expect(bad.mfa.generateRecoveryCodes).not.toHaveBeenCalled();
  });

  it('status of a user without MFA', async () => {
    const none = setup({ password: true, enrolled: false, code: false });
    expect(await none.service.getStatus('u1')).toEqual({
      enrolled: false,
      remainingRecoveryCodes: 0,
    });
  });
});
