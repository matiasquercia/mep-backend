import { Router, Response, NextFunction } from 'express';
import { authenticate, optionalAuth } from '../middleware/auth';
import { AuthRequest } from '../utils/types';
import { createDesignValidation, updateDesignValidation } from '../middleware/validate';
import * as designService from '../services/design.service';
import { logActivity } from '../services/activity.service';

const router = Router();

// ─── POST /designs ─── Crear diseño
router.post(
  '/',
  authenticate,
  ...createDesignValidation,
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const design = await designService.createDesign(
        req.user!.userId,
        req.user!.role,
        req.body
      );

      logActivity({
        userId: req.user!.userId,
        action: 'design.create',
        entityType: 'design',
        entityId: design.id,
        ipAddress: req.ip,
      });

      res.status(201).json(design);
    } catch (error) {
      next(error);
    }
  }
);

// ─── GET /designs ─── Listar mis diseños
router.get('/', authenticate, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = Math.min(parseInt(req.query.limit as string) || 10, 50);
    const result = await designService.getUserDesigns(req.user!.userId, page, limit);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

// ─── GET /designs/count ─── Contar mis diseños
router.get('/count', authenticate, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const count = await designService.getDesignCount(req.user!.userId);
    res.json({ count });
  } catch (error) {
    next(error);
  }
});

// ─── GET /designs/shared/:shareLink ─── Ver diseño compartido (público)
router.get('/shared/:shareLink', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const design = await designService.getDesignByShareLink(req.params.shareLink);
    res.json(design);
  } catch (error) {
    next(error);
  }
});

// ─── GET /designs/:id ─── Ver un diseño propio
router.get('/:id', authenticate, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const design = await designService.getDesignById(req.params.id, req.user!.userId);
    res.json(design);
  } catch (error) {
    next(error);
  }
});

// ─── PUT /designs/:id ─── Actualizar diseño
router.put(
  '/:id',
  authenticate,
  ...updateDesignValidation,
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const design = await designService.updateDesign(
        req.params.id,
        req.user!.userId,
        req.user!.role,
        req.body
      );

      logActivity({
        userId: req.user!.userId,
        action: 'design.update',
        entityType: 'design',
        entityId: design.id,
        ipAddress: req.ip,
      });

      res.json(design);
    } catch (error) {
      next(error);
    }
  }
);

// ─── DELETE /designs/:id ─── Eliminar diseño
router.delete('/:id', authenticate, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await designService.deleteDesign(req.params.id, req.user!.userId, req.user!.role);

    logActivity({
      userId: req.user!.userId,
      action: 'design.delete',
      entityType: 'design',
      entityId: req.params.id,
      ipAddress: req.ip,
    });

    res.json({ message: 'Diseño eliminado exitosamente' });
  } catch (error) {
    next(error);
  }
});

export default router;
