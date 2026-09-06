import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { OAuth2Client } from 'google-auth-library';
import { query, queryOne } from '../config/database';
import { AppError } from '../middleware/errorHandler';
import {
  UserRow,
  JwtPayload,
  AuthResponse,
  UserResponse,
  RegisterDto,
  LoginDto,
  SocialLoginDto,
  AuthProvider,
} from '../utils/types';
import { generateVerificationCode, sendVerificationEmail } from './email.service';
import dotenv from 'dotenv';

dotenv.config();

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret';
const JWT_REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '30d';

// Social login config
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const INSTAGRAM_APP_ID = process.env.INSTAGRAM_APP_ID || '';
const INSTAGRAM_APP_SECRET = process.env.INSTAGRAM_APP_SECRET || '';

const googleClient = new OAuth2Client(GOOGLE_CLIENT_ID);

// ─── Helpers ───

function generateAccessToken(user: UserRow): string {
  const payload: JwtPayload = {
    userId: user.id,
    email: user.email,
    role: user.role,
  };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN } as any);
}

function generateRefreshToken(user: UserRow): string {
  return jwt.sign({ userId: user.id }, JWT_REFRESH_SECRET, {
    expiresIn: JWT_REFRESH_EXPIRES_IN,
  } as any);
}

function toUserResponse(user: UserRow, designsCount?: number): UserResponse {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    avatar_url: user.avatar_url,
    created_at: user.created_at,
    designs_count: designsCount,
  };
}

// ─── Servicios ───

export async function register(dto: RegisterDto): Promise<{ message: string; email: string }> {
  dto.email = dto.email.trim().toLowerCase();
  const existing = (await queryOne('SELECT id, is_verified FROM users WHERE email = ?', [dto.email])) as any;

  if (existing && existing.is_verified) {
    throw new AppError('El email ya esta registrado', 409, 'EMAIL_EXISTS');
  }

  if (dto.password.length < 6) {
    throw new AppError('La contrasena debe tener al menos 6 caracteres', 400);
  }

  const code = generateVerificationCode();
  const passwordHash = await bcrypt.hash(dto.password, 12);

  if (existing && !existing.is_verified) {
    // Re-registrar usuario no verificado: actualizar datos
    await query(
      `UPDATE users SET password_hash = ?, name = ?, verification_code = ?, verification_expires_at = DATE_ADD(NOW(), INTERVAL 15 MINUTE) WHERE id = ?`,
      [passwordHash, dto.name, code, existing.id]
    );
  } else {
    const id = uuidv4();
    await query(
      `INSERT INTO users (id, email, password_hash, name, role, is_verified, verification_code, verification_expires_at)
       VALUES (?, ?, ?, ?, 'user', FALSE, ?, DATE_ADD(NOW(), INTERVAL 15 MINUTE))`,
      [id, dto.email, passwordHash, dto.name, code]
    );
  }

  try {
    await sendVerificationEmail(dto.email, code, dto.name);
  } catch (err) {
    console.error('Error enviando email de verificacion:', err);
    // No bloquear el registro si el email falla
  }

  return {
    message: 'Registro exitoso. Revisa tu email para verificar tu cuenta.',
    email: dto.email,
  };
}

export async function verifyEmail(email: string, code: string): Promise<AuthResponse> {
  email = email.trim().toLowerCase();
  const user = (await queryOne('SELECT * FROM users WHERE email = ?', [email])) as UserRow & {
    verification_code: string | null;
    verification_expires_at: string | null;
    is_verified: boolean;
  } | null;

  if (!user) {
    throw new AppError('Usuario no encontrado', 404);
  }

  if (user.is_verified) {
    throw new AppError('El email ya esta verificado', 400, 'ALREADY_VERIFIED');
  }

  if (!user.verification_code || user.verification_code !== code) {
    throw new AppError('Codigo de verificacion invalido', 400, 'INVALID_CODE');
  }

  if (user.verification_expires_at && new Date(user.verification_expires_at) < new Date()) {
    throw new AppError('El codigo ha expirado. Solicita uno nuevo.', 400, 'CODE_EXPIRED');
  }

  await query(
    'UPDATE users SET is_verified = TRUE, verification_code = NULL, verification_expires_at = NULL WHERE id = ?',
    [user.id]
  );

  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);
  await saveRefreshToken(user.id, refreshToken);

  return {
    user: toUserResponse(user, 0),
    accessToken,
    refreshToken,
  };
}

export async function resendVerificationCode(email: string): Promise<{ message: string }> {
  email = email.trim().toLowerCase();
  const user = (await queryOne('SELECT * FROM users WHERE email = ?', [email])) as any;

  if (!user) {
    throw new AppError('Usuario no encontrado', 404);
  }

  if (user.is_verified) {
    throw new AppError('El email ya esta verificado', 400, 'ALREADY_VERIFIED');
  }

  const code = generateVerificationCode();
  await query(
    'UPDATE users SET verification_code = ?, verification_expires_at = DATE_ADD(NOW(), INTERVAL 15 MINUTE) WHERE id = ?',
    [code, user.id]
  );

  try {
    await sendVerificationEmail(email, code, user.name);
  } catch (err) {
    console.error('Error reenviando email:', err);
    throw new AppError('Error al enviar el email de verificacion', 500);
  }

  return { message: 'Codigo de verificacion reenviado.' };
}

export async function login(dto: LoginDto): Promise<AuthResponse> {
  dto.email = dto.email.trim().toLowerCase();
  const user = (await queryOne('SELECT * FROM users WHERE email = ?', [dto.email])) as UserRow | null;

  if (!user) {
    throw new AppError('Credenciales inválidas', 401, 'INVALID_CREDENTIALS');
  }

  if (!user.is_active) {
    throw new AppError('Tu cuenta esta desactivada', 403, 'ACCOUNT_DISABLED');
  }

  if (!(user as any).is_verified) {
    throw new AppError('Tu email no esta verificado. Revisa tu bandeja de entrada.', 403, 'EMAIL_NOT_VERIFIED');
  }

  if (!user.password_hash) {
    throw new AppError('Esta cuenta usa login social. Usa Google o Instagram para iniciar sesion.', 400, 'SOCIAL_ACCOUNT');
  }

  const isValid = await bcrypt.compare(dto.password, user.password_hash);
  if (!isValid) {
    throw new AppError('Credenciales inválidas', 401, 'INVALID_CREDENTIALS');
  }

  await query('UPDATE users SET last_login = NOW() WHERE id = ?', [user.id]);

  const countResult = (await queryOne(
    'SELECT COUNT(*) as count FROM designs WHERE user_id = ?',
    [user.id]
  )) as any;

  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);

  await saveRefreshToken(user.id, refreshToken);

  return {
    user: toUserResponse(user, countResult?.count || 0),
    accessToken,
    refreshToken,
  };
}

export async function refreshAccessToken(token: string): Promise<{ accessToken: string; refreshToken: string }> {
  try {
    const decoded = jwt.verify(token, JWT_REFRESH_SECRET) as { userId: string };

    const stored = await queryOne(
      'SELECT * FROM refresh_tokens WHERE token = ? AND expires_at > NOW()',
      [token]
    );

    if (!stored) {
      throw new AppError('Refresh token inválido o expirado', 401);
    }

    const user = (await queryOne('SELECT * FROM users WHERE id = ? AND is_active = TRUE', [
      decoded.userId,
    ])) as UserRow | null;

    if (!user) {
      throw new AppError('Usuario no encontrado o desactivado', 401);
    }

    await query('DELETE FROM refresh_tokens WHERE token = ?', [token]);

    const newAccessToken = generateAccessToken(user);
    const newRefreshToken = generateRefreshToken(user);

    await saveRefreshToken(user.id, newRefreshToken);

    return { accessToken: newAccessToken, refreshToken: newRefreshToken };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError('Refresh token inválido', 401);
  }
}

export async function logout(userId: string, refreshToken?: string): Promise<void> {
  if (refreshToken) {
    await query('DELETE FROM refresh_tokens WHERE token = ? AND user_id = ?', [refreshToken, userId]);
  } else {
    await query('DELETE FROM refresh_tokens WHERE user_id = ?', [userId]);
  }
}

export async function getProfile(userId: string): Promise<UserResponse> {
  const user = (await queryOne('SELECT * FROM users WHERE id = ?', [userId])) as UserRow | null;
  if (!user) {
    throw new AppError('Usuario no encontrado', 404);
  }

  const countResult = (await queryOne(
    'SELECT COUNT(*) as count FROM designs WHERE user_id = ?',
    [userId]
  )) as any;

  return toUserResponse(user, countResult?.count || 0);
}

export async function updateProfile(
  userId: string,
  data: { name?: string; avatar_url?: string }
): Promise<UserResponse> {
  const fields: string[] = [];
  const values: any[] = [];

  if (data.name) {
    fields.push('name = ?');
    values.push(data.name);
  }
  if (data.avatar_url !== undefined) {
    fields.push('avatar_url = ?');
    values.push(data.avatar_url);
  }

  if (fields.length === 0) {
    throw new AppError('No se proporcionaron datos para actualizar', 400);
  }

  values.push(userId);
  await query(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, values);

  return getProfile(userId);
}

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const user = (await queryOne('SELECT * FROM users WHERE id = ?', [userId])) as UserRow;

  if (!user.password_hash) {
    throw new AppError('Esta cuenta usa login social y no tiene contrasena', 400, 'SOCIAL_ACCOUNT');
  }

  const isValid = await bcrypt.compare(currentPassword, user.password_hash);
  if (!isValid) {
    throw new AppError('La contraseña actual es incorrecta', 400);
  }

  if (newPassword.length < 6) {
    throw new AppError('La nueva contraseña debe tener al menos 6 caracteres', 400);
  }

  const newHash = await bcrypt.hash(newPassword, 12);
  await query('UPDATE users SET password_hash = ? WHERE id = ?', [newHash, userId]);

  await query('DELETE FROM refresh_tokens WHERE user_id = ?', [userId]);
}

// ─── Social Login ───

interface SocialProfile {
  provider: AuthProvider;
  providerId: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}

async function verifyGoogleToken(idToken: string): Promise<SocialProfile> {
  if (!GOOGLE_CLIENT_ID) {
    throw new AppError('Google login no esta configurado', 500);
  }

  const ticket = await googleClient.verifyIdToken({
    idToken,
    audience: GOOGLE_CLIENT_ID,
  });

  const payload = ticket.getPayload();
  if (!payload || !payload.email) {
    throw new AppError('Token de Google invalido', 401, 'INVALID_SOCIAL_TOKEN');
  }

  return {
    provider: 'google',
    providerId: payload.sub,
    email: payload.email,
    name: payload.name || payload.email.split('@')[0],
    avatarUrl: payload.picture || null,
  };
}

async function verifyInstagramCode(code: string, redirectUri: string): Promise<SocialProfile> {
  if (!INSTAGRAM_APP_ID || !INSTAGRAM_APP_SECRET) {
    throw new AppError('Instagram login no esta configurado', 500);
  }

  // Step 1: Exchange code for short-lived token
  const tokenRes = await fetch('https://api.instagram.com/oauth/access_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: INSTAGRAM_APP_ID,
      client_secret: INSTAGRAM_APP_SECRET,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri,
      code,
    }),
  });

  if (!tokenRes.ok) {
    throw new AppError('Codigo de Instagram invalido o expirado', 401, 'INVALID_SOCIAL_TOKEN');
  }

  const tokenData = (await tokenRes.json()) as { access_token: string; user_id: number };

  // Step 2: Get user profile
  const profileRes = await fetch(
    `https://graph.instagram.com/me?fields=id,username&access_token=${tokenData.access_token}`
  );

  if (!profileRes.ok) {
    throw new AppError('Error obteniendo perfil de Instagram', 401, 'INVALID_SOCIAL_TOKEN');
  }

  const profile = (await profileRes.json()) as { id: string; username: string };

  return {
    provider: 'instagram',
    providerId: profile.id,
    email: `${profile.username}@instagram.local`, // Instagram no da email
    name: profile.username,
    avatarUrl: null,
  };
}

export async function socialLogin(dto: SocialLoginDto): Promise<AuthResponse> {
  // Verify token with provider
  let profile: SocialProfile;

  if (dto.provider === 'google') {
    profile = await verifyGoogleToken(dto.token);
  } else if (dto.provider === 'instagram') {
    if (!dto.redirectUri) {
      throw new AppError('redirectUri es requerido para Instagram', 400);
    }
    profile = await verifyInstagramCode(dto.token, dto.redirectUri);
  } else {
    throw new AppError('Proveedor no soportado', 400);
  }

  // Check if user exists by provider_id or email
  let user = (await queryOne(
    'SELECT * FROM users WHERE auth_provider = ? AND provider_id = ?',
    [profile.provider, profile.providerId]
  )) as UserRow | null;

  if (!user) {
    // Check by email (maybe registered with email/password)
    user = (await queryOne('SELECT * FROM users WHERE email = ?', [profile.email])) as UserRow | null;

    if (user) {
      // Link social account to existing user
      await query(
        'UPDATE users SET auth_provider = ?, provider_id = ?, is_verified = TRUE WHERE id = ?',
        [profile.provider, profile.providerId, user.id]
      );
      user.auth_provider = profile.provider;
      user.provider_id = profile.providerId;
    }
  }

  if (!user) {
    // Create new user
    const id = uuidv4();
    await query(
      `INSERT INTO users (id, email, password_hash, name, role, avatar_url, is_active, is_verified, auth_provider, provider_id)
       VALUES (?, ?, NULL, ?, 'user', ?, TRUE, TRUE, ?, ?)`,
      [id, profile.email, profile.name, profile.avatarUrl, profile.provider, profile.providerId]
    );

    user = (await queryOne('SELECT * FROM users WHERE id = ?', [id])) as UserRow;
  }

  if (!user.is_active) {
    throw new AppError('Tu cuenta esta desactivada', 403, 'ACCOUNT_DISABLED');
  }

  await query('UPDATE users SET last_login = NOW() WHERE id = ?', [user.id]);

  const countResult = (await queryOne(
    'SELECT COUNT(*) as count FROM designs WHERE user_id = ?',
    [user.id]
  )) as any;

  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);
  await saveRefreshToken(user.id, refreshToken);

  return {
    user: toUserResponse(user, countResult?.count || 0),
    accessToken,
    refreshToken,
  };
}

// ─── Helper privado ───

async function saveRefreshToken(userId: string, token: string): Promise<void> {
  const id = uuidv4();
  const days = parseInt(JWT_REFRESH_EXPIRES_IN.replace('d', '')) || 30;
  await query(
    `INSERT INTO refresh_tokens (id, user_id, token, expires_at)
     VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL ? DAY))`,
    [id, userId, token, days]
  );

  await query(
    `DELETE FROM refresh_tokens
     WHERE user_id = ? AND id NOT IN (
       SELECT id FROM (
         SELECT id FROM refresh_tokens WHERE user_id = ? ORDER BY created_at DESC LIMIT 5
       ) as recent
     )`,
    [userId, userId]
  );
}
