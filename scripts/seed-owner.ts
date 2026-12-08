import { hashPassword } from '../src/lib/auth/password';
import { encryptTotpSecret, generateTotpSecret } from '../src/lib/auth/totp';

const [email, fullName, password, pepper, totpKey] = process.argv.slice(2);
if (!email || !fullName || !password || !pepper || !totpKey) {
  console.error('Usage: npx tsx scripts/seed-owner.ts <email> "<Full Name>" <password12+> <SESSION_PEPPER> <TOTP_ENC_KEY>');
  process.exit(1);
}

const passwordHash = await hashPassword(password, pepper);
const totpSecret = generateTotpSecret();
const totpEnc = await encryptTotpSecret(totpSecret, totpKey);
const id = `usr_${crypto.randomUUID().slice(0, 8)}`;

console.log('\n--- Add this secret to Google Authenticator / Authy (Time-based / TOTP) ---');
console.log('Secret Key:', totpSecret);
console.log(`otpauth://totp/JnanavahiniStaging:${encodeURIComponent(email)}?secret=${totpSecret}&issuer=JnanavahiniStaging`);
console.log('\n--- Run this SQL on jnanavahini-db-staging ---');
console.log(
  `INSERT OR REPLACE INTO users (id, email, full_name, role, ui_lang, password_hash, totp_secret_enc, totp_enabled, is_active) VALUES ('${id}', '${email.toLowerCase()}', '${fullName.replace(/'/g, "''")}', 'owner', 'en', '${passwordHash}', '${totpEnc}', 1, 1);`,
);