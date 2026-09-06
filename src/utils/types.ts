import { Request } from 'express';

// ─── Auth ───

export interface AuthRequest extends Request {
  user?: JwtPayload;
}

export interface JwtPayload {
  userId: string;
  email: string;
  role: UserRole;
}

export type UserRole = 'user' | 'admin';

// ─── Database Rows ───

export type AuthProvider = 'local' | 'google' | 'instagram';

export interface UserRow {
  id: string;
  email: string;
  password_hash: string | null;
  name: string;
  role: UserRole;
  avatar_url: string | null;
  is_active: boolean;
  is_verified: boolean;
  auth_provider: AuthProvider;
  provider_id: string | null;
  created_at: string;
  updated_at: string;
  last_login: string | null;
}

export interface DesignRow {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  model_id: string;
  image_url: string;
  thumbnail_url: string | null;
  design_data: string | null;
  status: 'draft' | 'completed' | 'shared';
  is_public: boolean;
  share_link: string;
  views_count: number;
  created_at: string;
  updated_at: string;
}

export interface GalleryRow {
  id: string;
  title: string;
  description: string | null;
  image_url: string;
  thumbnail_url: string | null;
  category: 'trending' | 'inspirate';
  sort_order: number;
  is_active: boolean;
  design_id: string | null;
  uploaded_by: string;
  created_at: string;
  updated_at: string;
}

// ─── API Responses ───

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface AuthResponse {
  user: UserResponse;
  accessToken: string;
  refreshToken: string;
}

export interface UserResponse {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  avatar_url: string | null;
  created_at: string;
  designs_count?: number;
}

// ─── DTOs ───

export interface RegisterDto {
  email: string;
  password: string;
  name: string;
}

export interface LoginDto {
  email: string;
  password: string;
}

export interface SocialLoginDto {
  provider: 'google' | 'instagram';
  token: string; // Google: ID token, Instagram: authorization code
  redirectUri?: string; // Required for Instagram code exchange
}

export interface CreateDesignDto {
  name?: string;
  description?: string;
  model_id: string;
  image_base64: string;
  design_data?: any;
  status?: string;
}

export interface UpdateDesignDto {
  name?: string;
  description?: string;
  status?: string;
  is_public?: boolean;
}

export interface CreateGalleryDto {
  title: string;
  description?: string;
  image_base64: string;
  category: 'trending' | 'inspirate';
  sort_order?: number;
  design_id?: string;
}

export interface UpdateGalleryDto {
  title?: string;
  description?: string;
  category?: string;
  sort_order?: number;
  is_active?: boolean;
}
