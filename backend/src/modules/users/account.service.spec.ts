import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { PasswordHasher, type TokenService } from '@nestjs/authentication';
import { AccountService } from './account.service.js';
import type { UsersService } from './users.service.js';

const hasher = new PasswordHasher({ logN: 10 });
const USER_ID = '11111111-1111-4111-8111-111111111111';
const CURRENT = 'Correct-horse-42';
const NEW = 'Brand-new-pass-77';

async function setup() {
  const users = {
    findPasswordHashById: vi.fn().mockResolvedValue(await hasher.hash(CURRENT)),
    updatePasswordHash: vi.fn(),
  };
  const tokens = { revokeAll: vi.fn() };
  const service = new AccountService(
    users as unknown as UsersService,
    hasher,
    tokens as unknown as TokenService,
  );
  return { service, users, tokens };
}

describe('AccountService.changePassword', () => {
  it('stores a new hash and signs out every session', async () => {
    const { service, users, tokens } = await setup();
    await service.changePassword(USER_ID, CURRENT, NEW);

    const [id, hash] = users.updatePasswordHash.mock.calls[0];
    expect(id).toBe(USER_ID);
    expect(hash).not.toContain(NEW);
    expect(await hasher.verify(NEW, hash)).toBe(true);
    expect(tokens.revokeAll).toHaveBeenCalledWith(USER_ID);
  });

  it('rejects a wrong current password and changes nothing', async () => {
    const { service, users, tokens } = await setup();
    await expect(
      service.changePassword(USER_ID, 'Wrong-pass-99', NEW),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(users.updatePasswordHash).not.toHaveBeenCalled();
    expect(tokens.revokeAll).not.toHaveBeenCalled();
  });

  it('rejects reusing the current password', async () => {
    const { service, users } = await setup();
    await expect(
      service.changePassword(USER_ID, CURRENT, CURRENT),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(users.updatePasswordHash).not.toHaveBeenCalled();
  });

  it('rejects when the user has no password hash (unknown user)', async () => {
    const { service, users } = await setup();
    users.findPasswordHashById.mockResolvedValue(null);
    await expect(
      service.changePassword(USER_ID, CURRENT, NEW),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
