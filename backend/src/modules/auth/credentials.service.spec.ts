import 'reflect-metadata';
import { PasswordHasher } from '@nestjs/authentication';
import type { Repository } from 'typeorm';
import { User, UserStatus } from '../users/user.entity.js';
import type { UsersService } from '../users/users.service.js';
import { CredentialsService } from './credentials.service.js';
import type { LoginAttempt } from './entities/login-attempt.entity.js';

const hasher = new PasswordHasher({ logN: 10 }); // cheap for tests
const PASSWORD = 'Correct-horse-42';

async function makeUser(overrides: Partial<User> = {}): Promise<User> {
  return Object.assign(new User(), {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'asha@example.com',
    fullName: 'Asha Verma',
    status: UserStatus.Active,
    failedLoginCount: 0,
    lockedUntil: null,
    lastLoginAt: null,
    createdAt: new Date('2026-01-01'),
    passwordHash: await hasher.hash(PASSWORD),
    ...overrides,
  });
}

function setup(user: User | null) {
  const users = {
    create: vi.fn(),
    findCredentials: vi
      .fn()
      .mockResolvedValue(
        user ? { user, passwordHash: user.passwordHash } : null,
      ),
    registerFailedLogin: vi.fn(),
    registerSuccessfulLogin: vi.fn(),
    updatePasswordHash: vi.fn(),
  };
  const attempts = { insert: vi.fn() };
  const verifySpy = vi.spyOn(hasher, 'verify');
  const service = new CredentialsService(
    users as unknown as UsersService,
    hasher,
    attempts as unknown as Repository<LoginAttempt>,
  );
  return { service, users, attempts, verifySpy };
}

describe('CredentialsService', () => {
  afterEach(() => vi.restoreAllMocks());

  it('register stores a hash, never the plain password', async () => {
    const { service, users } = setup(null);
    users.create.mockImplementation(async (input) => ({ id: 'x', ...input }));
    await service.register({
      email: 'a@b.com',
      password: PASSWORD,
      fullName: 'A B',
    });
    const saved = users.create.mock.calls[0][0];
    expect(saved).not.toHaveProperty('password');
    expect(saved.passwordHash).not.toContain(PASSWORD);
    expect(await hasher.verify(PASSWORD, saved.passwordHash)).toBe(true);
  });

  it('valid credentials: returns public user, resets counters', async () => {
    const user = await makeUser({ failedLoginCount: 3 });
    const { service, users, attempts } = setup(user);

    const result = await service.verify(user.email, PASSWORD, '1.2.3.4');

    expect(result).toEqual({
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      status: UserStatus.Active,
      createdAt: user.createdAt,
    });
    expect(result).not.toHaveProperty('passwordHash');
    expect(users.registerSuccessfulLogin).toHaveBeenCalledWith(user.id);
    expect(attempts.insert).toHaveBeenCalledWith(
      expect.objectContaining({ success: true, ip: '1.2.3.4' }),
    );
  });

  it('wrong password: null and counts the failure', async () => {
    const user = await makeUser();
    const { service, users } = setup(user);
    expect(await service.verify(user.email, 'Wrong-pass-99', null)).toBeNull();
    expect(users.registerFailedLogin).toHaveBeenCalledWith(user.id);
    expect(users.registerSuccessfulLogin).not.toHaveBeenCalled();
  });

  it('unknown email: null, but still runs the hash check (timing)', async () => {
    const { service, verifySpy, attempts } = setup(null);
    expect(
      await service.verify('nobody@example.com', PASSWORD, null),
    ).toBeNull();
    expect(verifySpy).toHaveBeenCalledWith(PASSWORD, undefined);
    expect(attempts.insert).toHaveBeenCalledWith(
      expect.objectContaining({ success: false }),
    );
  });

  it('locked account: null even with the right password', async () => {
    const user = await makeUser({
      lockedUntil: new Date(Date.now() + 10 * 60_000),
    });
    const { service, users } = setup(user);
    expect(await service.verify(user.email, PASSWORD, null)).toBeNull();
    expect(users.registerSuccessfulLogin).not.toHaveBeenCalled();
  });

  it('expired lock: login works again', async () => {
    const user = await makeUser({ lockedUntil: new Date(Date.now() - 1000) });
    const { service } = setup(user);
    expect(await service.verify(user.email, PASSWORD, null)).not.toBeNull();
  });

  it('blocked user: null even with the right password', async () => {
    const user = await makeUser({ status: UserStatus.Blocked });
    const { service } = setup(user);
    expect(await service.verify(user.email, PASSWORD, null)).toBeNull();
  });

  it('login audit stores an email hash, never the email (Rule 12)', async () => {
    const user = await makeUser();
    const { service, attempts } = setup(user);
    await service.verify(user.email, PASSWORD, null);
    const row = attempts.insert.mock.calls[0][0];
    expect(row.emailHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(row)).not.toContain(user.email);
  });
});
