import { v4 as uuidv4 } from 'uuid';
import { query, queryOne } from '../config/database';
import { AppError } from '../middleware/errorHandler';
import {
  GalleryRow,
  CreateGalleryDto,
  UpdateGalleryDto,
  PaginatedResponse,
} from '../utils/types';
import { uploadGalleryImage, deleteS3Object, extractKeyFromUrl } from './s3.service';
import { S3_BUCKET_GALLERY } from '../config/s3';

export async function createGalleryItem(
  adminId: string,
  dto: CreateGalleryDto
): Promise<GalleryRow> {
  const { url: imageUrl } = await uploadGalleryImage(dto.image_base64, dto.category);

  const maxOrder = (await queryOne(
    'SELECT COALESCE(MAX(sort_order), 0) as max_order FROM gallery WHERE category = ?',
    [dto.category]
  )) as any;

  const id = uuidv4();
  const sortOrder = dto.sort_order ?? (maxOrder.max_order + 1);

  await query(
    `INSERT INTO gallery (id, title, description, image_url, category, sort_order, uploaded_by, design_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      dto.title,
      dto.description || null,
      imageUrl,
      dto.category,
      sortOrder,
      adminId,
      dto.design_id || null,
    ]
  );

  return (await queryOne('SELECT * FROM gallery WHERE id = ?', [id])) as GalleryRow;
}

export async function getGalleryItems(
  category: 'trending' | 'inspirate',
  page: number = 1,
  limit: number = 20
): Promise<PaginatedResponse<GalleryRow>> {
  const offset = (page - 1) * limit;

  const countResult = (await queryOne(
    'SELECT COUNT(*) as total FROM gallery WHERE category = ? AND is_active = TRUE',
    [category]
  )) as any;

  const items = (await query(
    `SELECT * FROM gallery
     WHERE category = ? AND is_active = TRUE
     ORDER BY sort_order ASC, created_at DESC
     LIMIT ${Number(limit)} OFFSET ${Number(offset)}`,
    [category]
  )) as GalleryRow[];

  return {
    data: items,
    pagination: {
      page,
      limit,
      total: countResult.total,
      totalPages: Math.ceil(countResult.total / limit),
    },
  };
}

export async function getAllGalleryItems(
  category?: 'trending' | 'inspirate',
  page: number = 1,
  limit: number = 50
): Promise<PaginatedResponse<GalleryRow & { admin_name?: string }>> {
  const offset = (page - 1) * limit;
  const conditions: string[] = [];
  const params: any[] = [];

  if (category) {
    conditions.push('g.category = ?');
    params.push(category);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = (await queryOne(
    `SELECT COUNT(*) as total FROM gallery g ${where}`,
    params
  )) as any;

  const items = (await query(
    `SELECT g.*, u.name as admin_name
     FROM gallery g
     JOIN users u ON g.uploaded_by = u.id
     ${where}
     ORDER BY g.category ASC, g.sort_order ASC
     LIMIT ${Number(limit)} OFFSET ${Number(offset)}`,
    params
  )) as any[];

  return {
    data: items,
    pagination: {
      page,
      limit,
      total: countResult.total,
      totalPages: Math.ceil(countResult.total / limit),
    },
  };
}

export async function updateGalleryItem(
  itemId: string,
  dto: UpdateGalleryDto
): Promise<GalleryRow> {
  const existing = (await queryOne('SELECT * FROM gallery WHERE id = ?', [itemId])) as GalleryRow | null;

  if (!existing) {
    throw new AppError('Ítem de galería no encontrado', 404);
  }

  const fields: string[] = [];
  const values: any[] = [];

  if (dto.title !== undefined) { fields.push('title = ?'); values.push(dto.title); }
  if (dto.description !== undefined) { fields.push('description = ?'); values.push(dto.description); }
  if (dto.category !== undefined) { fields.push('category = ?'); values.push(dto.category); }
  if (dto.sort_order !== undefined) { fields.push('sort_order = ?'); values.push(dto.sort_order); }
  if (dto.is_active !== undefined) { fields.push('is_active = ?'); values.push(dto.is_active); }

  if (fields.length === 0) {
    throw new AppError('No se proporcionaron datos para actualizar', 400);
  }

  values.push(itemId);
  await query(`UPDATE gallery SET ${fields.join(', ')} WHERE id = ?`, values);

  return (await queryOne('SELECT * FROM gallery WHERE id = ?', [itemId])) as GalleryRow;
}

export async function replaceGalleryImage(
  itemId: string,
  base64Image: string
): Promise<GalleryRow> {
  const existing = (await queryOne('SELECT * FROM gallery WHERE id = ?', [itemId])) as GalleryRow | null;

  if (!existing) {
    throw new AppError('Ítem de galería no encontrado', 404);
  }

  const oldKey = extractKeyFromUrl(existing.image_url);
  if (oldKey) {
    try {
      await deleteS3Object(oldKey, S3_BUCKET_GALLERY);
    } catch (err) {
      console.error('Error eliminando imagen vieja:', err);
    }
  }

  const { url: newImageUrl } = await uploadGalleryImage(base64Image, existing.category);

  await query('UPDATE gallery SET image_url = ? WHERE id = ?', [newImageUrl, itemId]);

  return (await queryOne('SELECT * FROM gallery WHERE id = ?', [itemId])) as GalleryRow;
}

export async function deleteGalleryItem(itemId: string): Promise<void> {
  const existing = (await queryOne('SELECT * FROM gallery WHERE id = ?', [itemId])) as GalleryRow | null;

  if (!existing) {
    throw new AppError('Ítem de galería no encontrado', 404);
  }

  const key = extractKeyFromUrl(existing.image_url);
  if (key) {
    try {
      await deleteS3Object(key, S3_BUCKET_GALLERY);
    } catch (err) {
      console.error('Error eliminando imagen de S3:', err);
    }
  }

  await query('DELETE FROM gallery WHERE id = ?', [itemId]);
}

export async function reorderGalleryItems(
  items: { id: string; sort_order: number }[]
): Promise<void> {
  for (const item of items) {
    await query('UPDATE gallery SET sort_order = ? WHERE id = ?', [item.sort_order, item.id]);
  }
}
