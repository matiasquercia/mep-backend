import { query, queryOne } from '../config/database';
import { AppError } from '../middleware/errorHandler';
import { UserRow, UserResponse, PaginatedResponse } from '../utils/types';

export async function getDashboardStats(): Promise<{
  totalUsers: number;
  activeUsers: number;
  totalDesigns: number;
  totalGalleryItems: number;
  designsByStatus: Record<string, number>;
  recentActivity: { date: string; users: number; designs: number }[];
}> {
  const [users, activeUsers, designs, gallery, byStatus, recent] = await Promise.all([
    queryOne('SELECT COUNT(*) as count FROM users') as any,
    queryOne('SELECT COUNT(*) as count FROM users WHERE is_active = TRUE') as any,
    queryOne('SELECT COUNT(*) as count FROM designs') as any,
    queryOne('SELECT COUNT(*) as count FROM gallery') as any,
    query('SELECT status, COUNT(*) as count FROM designs GROUP BY status') as any,
    query(
      `SELECT
         DATE(created_at) as date,
         0 as users,
         COUNT(*) as designs
       FROM designs
       WHERE created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
       GROUP BY DATE(created_at)
       ORDER BY date DESC
       LIMIT 7`
    ) as any,
  ]);

  const statusMap: Record<string, number> = {};
  for (const row of byStatus) {
    statusMap[row.status] = row.count;
  }

  return {
    totalUsers: users.count,
    activeUsers: activeUsers.count,
    totalDesigns: designs.count,
    totalGalleryItems: gallery.count,
    designsByStatus: statusMap,
    recentActivity: recent,
  };
}

export async function listUsers(
  page: number = 1,
  limit: number = 20,
  filters?: { role?: string; search?: string; is_active?: boolean }
): Promise<PaginatedResponse<UserResponse & { designs_count: number }>> {
  const offset = (page - 1) * limit;
  const conditions: string[] = [];
  const params: any[] = [];

  if (filters?.role) {
    conditions.push('u.role = ?');
    params.push(filters.role);
  }
  if (filters?.search) {
    conditions.push('(u.name LIKE ? OR u.email LIKE ?)');
    const term = `%${filters.search}%`;
    params.push(term, term);
  }
  if (filters?.is_active !== undefined) {
    conditions.push('u.is_active = ?');
    params.push(filters.is_active);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = (await queryOne(
    `SELECT COUNT(*) as total FROM users u ${where}`,
    params
  )) as any;

  const users = (await query(
    `SELECT u.id, u.email, u.name, u.role, u.avatar_url, u.is_active, u.created_at, u.last_login,
       (SELECT COUNT(*) FROM designs WHERE user_id = u.id) as designs_count
     FROM users u
     ${where}
     ORDER BY u.created_at DESC
     LIMIT ${Number(limit)} OFFSET ${Number(offset)}`,
    params
  )) as any[];

  return {
    data: users,
    pagination: {
      page,
      limit,
      total: countResult.total,
      totalPages: Math.ceil(countResult.total / limit),
    },
  };
}

export async function changeUserRole(
  userId: string,
  role: 'user' | 'admin'
): Promise<UserResponse> {
  const user = (await queryOne('SELECT * FROM users WHERE id = ?', [userId])) as UserRow | null;

  if (!user) {
    throw new AppError('Usuario no encontrado', 404);
  }

  await query('UPDATE users SET role = ? WHERE id = ?', [role, userId]);

  const updated = (await queryOne('SELECT * FROM users WHERE id = ?', [userId])) as UserRow;
  return {
    id: updated.id,
    email: updated.email,
    name: updated.name,
    role: updated.role,
    avatar_url: updated.avatar_url,
    created_at: updated.created_at,
  };
}

export async function toggleUserActive(userId: string): Promise<UserResponse & { is_active: boolean }> {
  const user = (await queryOne('SELECT * FROM users WHERE id = ?', [userId])) as UserRow | null;

  if (!user) {
    throw new AppError('Usuario no encontrado', 404);
  }

  const newStatus = !user.is_active;
  await query('UPDATE users SET is_active = ? WHERE id = ?', [newStatus, userId]);

  // Si se desactiva, invalidar todos sus tokens
  if (!newStatus) {
    await query('DELETE FROM refresh_tokens WHERE user_id = ?', [userId]);
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    avatar_url: user.avatar_url,
    created_at: user.created_at,
    is_active: newStatus,
  };
}
