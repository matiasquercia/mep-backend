import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

const useSSL = process.env.DB_SSL === 'true';

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '4000'),
  user: process.env.DB_USER || 'mep_user',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'mep_design_db',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  connectTimeout: 10000,
  dateStrings: true,
  ...(useSSL && {
    ssl: {
      minVersion: 'TLSv1.2',
      rejectUnauthorized: true,
    },
  }),
});

export const getConnection = async () => {
  return pool.getConnection();
};

export const query = async (sql: string, params?: any[]) => {
  const [rows] = await pool.execute(sql, params);
  return rows;
};

export const queryOne = async (sql: string, params?: any[]) => {
  const [rows] = (await pool.execute(sql, params)) as any[];
  return rows[0] || null;
};

export default pool;
