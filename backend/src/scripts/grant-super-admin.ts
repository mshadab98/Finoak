/**
 * Bootstrap the first SUPER_ADMIN (no API can create one, by design).
 * Local/operator use only:  npm run admin:grant-super -- someone@example.com
 * The user must already exist (register through the API first).
 */
import AppDataSource from '../database/data-source.js';

async function main(): Promise<void> {
  // Command में दिया गया email पढ़ो
  const rawEmail = process.argv[2];
  if (!rawEmail) {
    console.error('Usage: npm run admin:grant-super -- <email>');
    process.exitCode = 1;
    return;
  }
  const email = rawEmail.trim().toLowerCase();
  const emailPattern = /^[^\s@]+@[^\s@]+$/;
  if (!emailPattern.test(email)) {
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
    if (rows.length === 0) {
      console.error('No active user with that email.');
      process.exitCode = 1;
      return;
    }
    await AppDataSource.query(
      `INSERT INTO user_roles (user_id, role_id)
       SELECT $1, id FROM roles WHERE code = 'SUPER_ADMIN'
       ON CONFLICT (user_id, role_id) DO NOTHING`,
      [rows[0].id],
    );
    console.log('SUPER_ADMIN granted to user ' + rows[0].id + '.');
  } finally {
    await AppDataSource.destroy();
  }
}

await main();
