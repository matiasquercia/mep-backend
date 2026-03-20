import { Router, Response, NextFunction } from 'express';
import { authenticate } from '../middleware/auth';
import { adminOnly } from '../middleware/authorize';
import { AuthRequest } from '../utils/types';
import * as adminService from '../services/admin.service';
import * as designService from '../services/design.service';
import { logActivity } from '../services/activity.service';

const router = Router();

router.use(authenticate, adminOnly);

// ─── GET /admin/dashboard ───
router.get('/dashboard', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const stats = await adminService.getDashboardStats();
    res.json(stats);
  } catch (error) {
    next(error);
  }
});

// ─── GET /admin/users ───
router.get('/users', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
    const role = req.query.role as string | undefined;
    const search = req.query.search as string | undefined;
    const is_active = req.query.is_active !== undefined
      ? req.query.is_active === 'true'
      : undefined;

    const result = await adminService.listUsers(page, limit, { role, search, is_active });
    res.json(result);
  } catch (error) {
    next(error);
  }
});

// ─── PUT /admin/users/:id/role ───
router.put('/users/:id/role', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { role } = req.body;

    if (!['user', 'admin'].includes(role)) {
      res.status(400).json({ error: 'Rol debe ser "user" o "admin"' });
      return;
    }

    if (req.params.id === req.user!.userId && role !== 'admin') {
      res.status(400).json({ error: 'No podés quitarte tu propio rol de admin' });
      return;
    }

    const user = await adminService.changeUserRole(req.params.id, role);

    logActivity({
      userId: req.user!.userId,
      action: 'admin.role_change',
      entityType: 'user',
      entityId: req.params.id,
      details: { newRole: role },
      ipAddress: req.ip,
    });

    res.json(user);
  } catch (error) {
    next(error);
  }
});

// ─── PUT /admin/users/:id/toggle-active ───
router.put('/users/:id/toggle-active', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    if (req.params.id === req.user!.userId) {
      res.status(400).json({ error: 'No podés desactivar tu propia cuenta' });
      return;
    }

    const user = await adminService.toggleUserActive(req.params.id);

    logActivity({
      userId: req.user!.userId,
      action: 'admin.toggle_active',
      entityType: 'user',
      entityId: req.params.id,
      details: { is_active: user.is_active },
      ipAddress: req.ip,
    });

    res.json(user);
  } catch (error) {
    next(error);
  }
});

// ─── GET /admin/designs ───
router.get('/designs', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
    const status = req.query.status as string | undefined;
    const model_id = req.query.model_id as string | undefined;
    const user_id = req.query.user_id as string | undefined;
    const search = req.query.search as string | undefined;

    const result = await designService.getAllDesigns(page, limit, {
      status,
      model_id,
      user_id,
      search,
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
});

export default router;
