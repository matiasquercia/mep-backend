import { v4 as uuidv4 } from 'uuid';
import { query, queryOne } from '../config/database';
import { AppError } from '../middleware/errorHandler';
import {
  DesignRow,
  CreateDesignDto,
  UpdateDesignDto,
  PaginatedResponse,
  UserRole,
} from '../utils/types';
import { uploadDesignImage, deleteS3Object, extractKeyFromUrl } from './s3.service';
import dotenv from 'dotenv';

dotenv.config();

const MAX_DESIGNS = parseInt(process.env.MAX_DESIGNS_PER_USER || '5');

export async function createDesign(
  userId: string,
  userRole: UserRole,
  dto: CreateDesignDto
): Promise<DesignRow> {
  if (userRole !== 'admin') {
    const countResult = (await queryOne(
      'SELECT COUNT(*) as count FROM designs WHERE user_id = ?',
      [userId]
    )) as any;

    if (countResult.count >= MAX_DESIGNS) {
      throw new AppError(
        `Alcanzaste el límite de ${MAX_DESIGNS} diseños. Eliminá uno para crear otro.`,
        403,
        'DESIGN_LIMIT_REACHED'
      );
    }
  }

  const { url: imageUrl } = await uploadDesignImage(dto.image_base64);

  const id = uuidv4();
  const shareLink = `share_${uuidv4().replace(/-/g, '').substring(0, 12)}`;

  await query(
    `INSERT INTO designs (id, user_id, name, description, model_id, image_url, design_data, status, share_link)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      userId,
      dto.name || 'Mi Diseño',
      dto.description || null,
      dto.model_id,
      imageUrl,
      dto.design_data ? JSON.stringify(dto.design_data) : null,
      dto.status || 'draft',
      shareLink,
    ]
  );

  return (await queryOne('SELECT * FROM designs WHERE id = ?', [id])) as DesignRow;
}

export async function getUserDesigns(
  userId: string,
  page: number = 1,
  limit: number = 10
): Promise<PaginatedResponse<DesignRow>> {
  const offset = (page - 1) * limit;

  const countResult = (await queryOne(
    'SELECT COUNT(*) as total FROM designs WHERE user_id = ?',
    [userId]
  )) as any;

  const designs = (await query(
    `SELECT * FROM designs WHERE user_id = ? ORDER BY updated_at DESC LIMIT ${Number(limit)} OFFSET ${Number(offset)}`,
    [userId]
  )) as DesignRow[];

  return {
    data: designs,
    pagination: {
      page,
      limit,
      total: countResult.total,
      totalPages: Math.ceil(countResult.total / limit),
    },
  };
}

export async function getDesignById(
  designId: string,
  userId?: string
): Promise<DesignRow> {
  const design = (await queryOne('SELECT * FROM designs WHERE id = ?', [designId])) as DesignRow | null;

  if (!design) {
    throw new AppError('Diseño no encontrado', 404, 'DESIGN_NOT_FOUND');
  }

  if (userId && design.user_id !== userId) {
    throw new AppError('No tenés acceso a este diseño', 403);
  }

  return design;
}

export async function getDesignByShareLink(shareLink: string): Promise<DesignRow> {
  const design = (await queryOne(
    'SELECT * FROM designs WHERE share_link = ? AND status = "shared"',
    [shareLink]
  )) as DesignRow | null;

  if (!design) {
    throw new AppError('Diseño no encontrado o no disponible', 404);
  }

  await query('UPDATE designs SET views_count = views_count + 1 WHERE id = ?', [design.id]);

  return design;
}

export async function updateDesign(
  designId: string,
  userId: string,
  userRole: UserRole,
  dto: UpdateDesignDto
): Promise<DesignRow> {
  const design = (await queryOne('SELECT * FROM designs WHERE id = ?', [designId])) as DesignRow | null;

  if (!design) {
    throw new AppError('Diseño no encontrado', 404);
  }

  if (design.user_id !== userId && userRole !== 'admin') {
    throw new AppError('No tenés permisos para editar este diseño', 403);
  }

  const fields: string[] = [];
  const values: any[] = [];

  if (dto.name !== undefined) { fields.push('name = ?'); values.push(dto.name); }
  if (dto.description !== undefined) { fields.push('description = ?'); values.push(dto.description); }
  if (dto.status !== undefined) { fields.push('status = ?'); values.push(dto.status); }
  if (dto.is_public !== undefined) { fields.push('is_public = ?'); values.push(dto.is_public); }

  if (fields.length === 0) {
    throw new AppError('No se proporcionaron datos para actualizar', 400);
  }

  values.push(designId);
  await query(`UPDATE designs SET ${fields.join(', ')} WHERE id = ?`, values);

  return (await queryOne('SELECT * FROM designs WHERE id = ?', [designId])) as DesignRow;
}

export async function deleteDesign(
  designId: string,
  userId: string,
  userRole: UserRole
): Promise<void> {
  const design = (await queryOne('SELECT * FROM designs WHERE id = ?', [designId])) as DesignRow | null;

  if (!design) {
    throw new AppError('Diseño no encontrado', 404);
  }

  if (design.user_id !== userId && userRole !== 'admin') {
    throw new AppError('No tenés permisos para eliminar este diseño', 403);
  }

  const key = extractKeyFromUrl(design.image_url);
  if (key) {
    try {
      await deleteS3Object(key);
    } catch (err) {
      console.error('Error eliminando imagen de S3:', err);
    }
  }

  await query('DELETE FROM designs WHERE id = ?', [designId]);
}

export async function getAllDesigns(
  page: number = 1,
  limit: number = 20,
  filters?: {
    status?: string;
    model_id?: string;
    user_id?: string;
    search?: string;
  }
): Promise<PaginatedResponse<DesignRow & { user_name?: string; user_email?: string }>> {
  const offset = (page - 1) * limit;
  const conditions: string[] = [];
  const params: any[] = [];

  if (filters?.status) {
    conditions.push('d.status = ?');
    params.push(filters.status);
  }
  if (filters?.model_id) {
    conditions.push('d.model_id = ?');
    params.push(filters.model_id);
  }
  if (filters?.user_id) {
    conditions.push('d.user_id = ?');
    params.push(filters.user_id);
  }
  if (filters?.search) {
    conditions.push('(d.name LIKE ? OR u.name LIKE ? OR u.email LIKE ?)');
    const term = `%${filters.search}%`;
    params.push(term, term, term);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = (await queryOne(
    `SELECT COUNT(*) as total FROM designs d JOIN users u ON d.user_id = u.id ${where}`,
    params
  )) as any;

  const designs = (await query(
    `SELECT d.*, u.name as user_name, u.email as user_email
     FROM designs d
     JOIN users u ON d.user_id = u.id
     ${where}
     ORDER BY d.created_at DESC
     LIMIT ${Number(limit)} OFFSET ${Number(offset)}`,
    params
  )) as any[];

  return {
    data: designs,
    pagination: {
      page,
      limit,
      total: countResult.total,
      totalPages: Math.ceil(countResult.total / limit),
    },
  };
}

export async function getDesignCount(userId: string): Promise<number> {
  const result = (await queryOne(
    'SELECT COUNT(*) as count FROM designs WHERE user_id = ?',
    [userId]
  )) as any;
  return result.count;
}
