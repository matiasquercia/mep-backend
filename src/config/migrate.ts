import pool from './database';
import dotenv from 'dotenv';

dotenv.config();

// TiDB Serverless compatible migrations
// - TiDB supports ENUM, JSON, TIMESTAMP, InnoDB syntax
// - Foreign keys are supported but we create them separately for reliability
const migrations = [
  // ─── Users ───
  `CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(36) PRIMARY KEY,
    email VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(100) NOT NULL,
    role VARCHAR(10) NOT NULL DEFAULT 'user',
    avatar_url VARCHAR(500) NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    verification_code VARCHAR(6) NULL,
    verification_expires_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    last_login TIMESTAMP NULL,
    UNIQUE KEY uk_email (email),
    INDEX idx_role (role)
  )`,

  // ─── Refresh Tokens ───
  `CREATE TABLE IF NOT EXISTS refresh_tokens (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    token VARCHAR(500) NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_token (token),
    INDEX idx_user_id (user_id)
  )`,

  // ─── Designs ───
  `CREATE TABLE IF NOT EXISTS designs (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL,
    name VARCHAR(200) NOT NULL DEFAULT 'Mi Diseno',
    description TEXT NULL,
    model_id VARCHAR(100) NOT NULL,
    image_url VARCHAR(500) NOT NULL,
    thumbnail_url VARCHAR(500) NULL,
    design_data JSON NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'draft',
    is_public BOOLEAN NOT NULL DEFAULT FALSE,
    share_link VARCHAR(500) NULL,
    views_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uk_share_link (share_link),
    INDEX idx_user_id (user_id),
    INDEX idx_status (status),
    INDEX idx_model_id (model_id),
    INDEX idx_created (created_at)
  )`,

  // ─── Gallery ───
  `CREATE TABLE IF NOT EXISTS gallery (
    id VARCHAR(36) PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    description TEXT NULL,
    image_url VARCHAR(500) NOT NULL,
    thumbnail_url VARCHAR(500) NULL,
    category VARCHAR(20) NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    design_id VARCHAR(36) NULL,
    uploaded_by VARCHAR(36) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_category (category),
    INDEX idx_sort_order (sort_order),
    INDEX idx_active_category (is_active, category)
  )`,

  // ─── Activity Logs ───
  `CREATE TABLE IF NOT EXISTS activity_logs (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NULL,
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    entity_id VARCHAR(36) NULL,
    details JSON NULL,
    ip_address VARCHAR(45) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_user_action (user_id, action),
    INDEX idx_created (created_at)
  )`,
];

// Migraciones incrementales (ALTER TABLE) - se ignoran si ya existen las columnas
const alterations = [
  `ALTER TABLE users ADD COLUMN is_verified BOOLEAN NOT NULL DEFAULT FALSE`,
  `ALTER TABLE users ADD COLUMN verification_code VARCHAR(6) NULL`,
  `ALTER TABLE users ADD COLUMN verification_expires_at TIMESTAMP NULL`,
  // Social login columns
  `ALTER TABLE users ADD COLUMN auth_provider VARCHAR(20) NOT NULL DEFAULT 'local'`,
  `ALTER TABLE users ADD COLUMN provider_id VARCHAR(255) NULL`,
  `ALTER TABLE users MODIFY COLUMN password_hash VARCHAR(255) NULL`,
];

async function runMigrations() {
  console.log('Iniciando migraciones...\n');

  for (let i = 0; i < migrations.length; i++) {
    try {
      await pool.execute(migrations[i]);
      const match = migrations[i].match(/CREATE TABLE IF NOT EXISTS (\w+)/);
      const tableName = match ? match[1] : `migration_${i + 1}`;
      console.log(`  [OK] Tabla "${tableName}" creada/verificada`);
    } catch (error: any) {
      console.error(`  [ERROR] Migracion ${i + 1}:`, error.message);
      throw error;
    }
  }

  // Ejecutar alteraciones incrementales
  for (const alt of alterations) {
    try {
      await pool.execute(alt);
      console.log(`  [OK] Alteracion aplicada`);
    } catch (error: any) {
      if (error.message.includes('Duplicate column')) {
        // Columna ya existe, ignorar
      } else {
        console.warn(`  [SKIP] ${error.message}`);
      }
    }
  }

  console.log('\nMigraciones completadas exitosamente');
  process.exit(0);
}

runMigrations().catch((err) => {
  console.error('Error fatal en migraciones:', err);
  process.exit(1);
});
