import { pbkdf2Sync, randomBytes, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';

const rl = readline.createInterface({ input, output });
const ask = (q) => rl.question(q);
let tempDir;

try {
  const fullName = (await ask('Супер админы нэр: ')).trim();
  const phone = (await ask('8 оронтой утас: ')).replace(/\D/g, '').replace(/^976/, '');
  const password = await ask('Нууц үг (хамгийн багадаа 12 тэмдэгт): ');

  if (fullName.length < 2 || !/^[5-9]\d{7}$/.test(phone) || password.length < 12) {
    throw new Error('Нэр, Монгол утасны дугаар эсвэл нууц үгийн шаардлага хангахгүй байна.');
  }

  // Keep the stored format identical to src/worker/security.ts (PBKDF2-SHA256).
  const salt = randomBytes(16);
  const key = pbkdf2Sync(password, salt, 100000, 32, 'sha256');
  const passwordHash = `pbkdf2$100000$${salt.toString('base64')}$${key.toString('base64')}`;
  const quote = (value) => `'${String(value).replaceAll("'", "''")}'`;
  const id = randomUUID();
  const sql = `INSERT INTO users (id, clinic_id, phone, full_name, role, password_hash, is_active, phone_verified_at)\n` +
    `SELECT ${quote(id)}, NULL, ${quote(phone)}, ${quote(fullName)}, 'super_admin', ${quote(passwordHash)}, 1, CURRENT_TIMESTAMP\n` +
    `WHERE NOT EXISTS (SELECT 1 FROM users WHERE phone = ${quote(phone)});\n`;

  // On Windows, .cmd launchers such as npx.cmd cannot be reliably started by
  // spawnSync without a shell. Call the locally installed Wrangler JS entrypoint
  // through the current Node executable instead.
  const wranglerCli = join(process.cwd(), 'node_modules', 'wrangler', 'bin', 'wrangler.js');
  if (!existsSync(wranglerCli)) {
    throw new Error('Локал Wrangler CLI олдсонгүй. Төслийн хавтсанд `npm install` ажиллуулаад дахин оролдоно уу.');
  }

  tempDir = mkdtempSync(join(tmpdir(), 'gobimed-admin-'));
  const sqlFile = join(tempDir, 'bootstrap-admin.sql');
  writeFileSync(sqlFile, sql, { mode: 0o600 });

  const args = [wranglerCli, 'd1', 'execute', 'gobimed-db', '--remote', '--file', sqlFile];
  const result = spawnSync(process.execPath, args, {
    stdio: 'inherit',
    windowsHide: true,
  });

  if (result.error) {
    throw new Error(`Wrangler CLI ажиллуулахад алдаа гарлаа: ${result.error.message}`);
  }
  if (result.status !== 0) {
    const code = result.status === null ? 'тодорхойгүй' : String(result.status);
    throw new Error(`D1-д админ үүсгэх SQL амжилтгүй боллоо (exit code: ${code}). Дээрх Wrangler алдааг шалгана уу.`);
  }

  console.log('D1 команд амжилттай дууслаа.');
  console.log('Хэрэв энэ утас өмнө нь бүртгэлтэй байсан бол шинэ SUPER ADMIN үүсээгүй байж болно. Дараах командаар шалгана уу:');
  console.log(`npx wrangler d1 execute gobimed-db --remote --command "SELECT phone, role, is_active FROM users WHERE phone = '${phone}';"`);
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Тодорхойгүй алдаа гарлаа.');
  process.exitCode = 1;
} finally {
  if (tempDir) rmSync(tempDir, { recursive: true, force: true });
  rl.close();
}
