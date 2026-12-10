/**
 * Bootstrap the first SUPER_ADMIN (no API can create one, by design).
 * Local/operator use only:  npm run admin:grant-super -- someone@example.com
 * The user must already exist (register through the API first).
 */
import AppDataSource from '../database/data-source.js';

async function main(): Promise<void> {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+$/.test(email)) {
    console.error('Usage: npm run admin:grant-super -- <email>');
    process.exitCode = 1;
    return;
  }

  await AppDataSource.initialize();
  try {
    // Parameterised query: the email is never put into SQL text.
    const rows: { id: string }[] = await AppDataSource.query(
      `SELECT id FROM users WHERE email = $1 AND status = 'ACTIVE'`,
      [email],
    );
    const user = rows[0];
    if (!user) {
      console.error('No active user with that email.');
      process.exitCode = 1;
      return;
    }
    await AppDataSource.query(
      `INSERT INTO user_roles (user_id, role_id)
       SELECT $1, id FROM roles WHERE code = 'SUPER_ADMIN'
       ON CONFLICT (user_id, role_id) DO NOTHING`,
      [user.id],
    );
    console.log(`SUPER_ADMIN granted to user ${user.id}.`);
  } finally {
    await AppDataSource.destroy();
  }
}

await main();
