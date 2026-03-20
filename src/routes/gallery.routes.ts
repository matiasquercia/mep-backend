import { Router, Request, Response, NextFunction } from 'express';
import { authenticate } from '../middleware/auth';
import { adminOnly } from '../middleware/authorize';
import { AuthRequest } from '../utils/types';
import { createGalleryValidation } from '../middleware/validate';
import * as galleryService from '../services/gallery.service';
import { logActivity } from '../services/activity.service';

const router = Router();

// ════════════════════════════════════════
//  RUTAS PÚBLICAS
// ════════════════════════════════════════

router.get('/trending', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = Math.min(parseInt(req.query.limit as string) || 20, 50);
    const result = await galleryService.getGalleryItems('trending', page, limit);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

router.get('/inspirate', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = Math.min(parseInt(req.query.limit as string) || 20, 50);
    const result = await galleryService.getGalleryItems('inspirate', page, limit);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

// ════════════════════════════════════════
//  RUTAS ADMIN
// ════════════════════════════════════════

router.get('/admin/all', authenticate, adminOnly, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 100);
    const category = req.query.category as 'trending' | 'inspirate' | undefined;
    const result = await galleryService.getAllGalleryItems(category, page, limit);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

router.post(
  '/admin',
  authenticate,
  adminOnly,
  ...createGalleryValidation,
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const item = await galleryService.createGalleryItem(req.user!.userId, req.body);

      logActivity({
        userId: req.user!.userId,
        action: 'gallery.create',
        entityType: 'gallery',
        entityId: item.id,
        ipAddress: req.ip,
      });

      res.status(201).json(item);
    } catch (error) {
      next(error);
    }
  }
);

router.put('/admin/:id', authenticate, adminOnly, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const item = await galleryService.updateGalleryItem(req.params.id, req.body);

    logActivity({
      userId: req.user!.userId,
      action: 'gallery.update',
      entityType: 'gallery',
      entityId: item.id,
      ipAddress: req.ip,
    });

    res.json(item);
  } catch (error) {
    next(error);
  }
});

router.put('/admin/:id/image', authenticate, adminOnly, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { image_base64 } = req.body;

    if (!image_base64) {
      res.status(400).json({ error: 'image_base64 es requerido' });
      return;
    }

    const item = await galleryService.replaceGalleryImage(req.params.id, image_base64);
    res.json(item);
  } catch (error) {
    next(error);
  }
});

router.put('/admin/reorder', authenticate, adminOnly, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { items } = req.body;

    if (!Array.isArray(items)) {
      res.status(400).json({ error: 'items debe ser un array de { id, sort_order }' });
      return;
    }

    await galleryService.reorderGalleryItems(items);
    res.json({ message: 'Orden actualizado exitosamente' });
  } catch (error) {
    next(error);
  }
});

router.delete('/admin/:id', authenticate, adminOnly, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await galleryService.deleteGalleryItem(req.params.id);

    logActivity({
      userId: req.user!.userId,
      action: 'gallery.delete',
      entityType: 'gallery',
      entityId: req.params.id,
      ipAddress: req.ip,
    });

    res.json({ message: 'Ítem eliminado exitosamente' });
  } catch (error) {
    next(error);
  }
});

export default router;
