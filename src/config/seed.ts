import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import pool from './database';
import dotenv from 'dotenv';

dotenv.config();

async function seed() {
  const email = process.env.ADMIN_EMAIL || 'admin@mepdesign.com';
  const password = process.env.ADMIN_PASSWORD || 'Admin123!';
  const name = process.env.ADMIN_NAME || 'Admin MEP';

  console.log('Iniciando seed...\n');

  // Check if admin already exists
  const [existing] = (await pool.execute(
    'SELECT id FROM users WHERE email = ?',
    [email]
  )) as any[];

  if (existing.length > 0) {
    console.log(`  [SKIP] Admin "${email}" ya existe`);
    process.exit(0);
  }

  const id = uuidv4();
  const passwordHash = await bcrypt.hash(password, 12);

  await pool.execute(
    `INSERT INTO users (id, email, password_hash, name, role, is_verified)
     VALUES (?, ?, ?, ?, 'admin', TRUE)`,
    [id, email, passwordHash, name]
  );

  console.log(`  [OK] Admin creado: ${email}`);
  console.log('\nSeed completado');
  process.exit(0);
}

seed().catch((err) => {
  console.error('Error en seed:', err);
  process.exit(1);
});
