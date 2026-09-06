import { v4 as uuidv4 } from 'uuid';
import { query } from '../config/database';

export type ActivityAction =
  | 'user.register'
  | 'user.login'
  | 'user.logout'
  | 'user.password_change'
  | 'user.profile_update'
  | 'user.social_login'
  | 'design.create'
  | 'design.update'
  | 'design.delete'
  | 'design.share'
  | 'gallery.create'
  | 'gallery.update'
  | 'gallery.delete'
  | 'admin.role_change'
  | 'admin.toggle_active';

export async function logActivity(params: {
  userId?: string;
  action: ActivityAction;
  entityType: string;
  entityId?: string;
  details?: Record<string, any>;
  ipAddress?: string;
}): Promise<void> {
  try {
    await query(
      `INSERT INTO activity_logs (id, user_id, action, entity_type, entity_id, details, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        uuidv4(),
        params.userId || null,
        params.action,
        params.entityType,
        params.entityId || null,
        params.details ? JSON.stringify(params.details) : null,
        params.ipAddress || null,
      ]
    );
  } catch (err) {
    // Never let logging failures break the main flow
    console.error('Activity log error:', err);
  }
}
