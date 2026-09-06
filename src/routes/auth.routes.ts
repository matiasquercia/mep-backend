import { Router, Request, Response, NextFunction } from 'express';
import { authenticate } from '../middleware/auth';
import { AuthRequest } from '../utils/types';
import {
  registerValidation,
  loginValidation,
  changePasswordValidation,
  socialLoginValidation,
} from '../middleware/validate';
import * as authService from '../services/auth.service';
import { logActivity } from '../services/activity.service';

const router = Router();

// ─── POST /auth/register ───
router.post('/register', ...registerValidation, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password, name } = req.body;
    const result = await authService.register({ email, password, name });
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
});

// ─── POST /auth/verify-email ───
router.post('/verify-email', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, code } = req.body;

    if (!email || !code) {
      res.status(400).json({ error: 'Email y codigo son requeridos' });
      return;
    }

    const result = await authService.verifyEmail(email, code);

    logActivity({
      userId: result.user.id,
      action: 'user.register',
      entityType: 'user',
      entityId: result.user.id,
      ipAddress: req.ip,
    });

    res.json(result);
  } catch (error) {
    next(error);
  }
});

// ─── POST /auth/resend-code ───
router.post('/resend-code', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email } = req.body;

    if (!email) {
      res.status(400).json({ error: 'Email requerido' });
      return;
    }

    const result = await authService.resendVerificationCode(email);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

// ─── POST /auth/social ───
router.post('/social', ...socialLoginValidation, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { provider, token, redirectUri } = req.body;
    const result = await authService.socialLogin({ provider, token, redirectUri });

    logActivity({
      userId: result.user.id,
      action: 'user.social_login',
      entityType: 'user',
      entityId: result.user.id,
      details: { provider },
      ipAddress: req.ip,
    });

    res.json(result);
  } catch (error) {
    next(error);
  }
});

// ─── POST /auth/login ───
router.post('/login', ...loginValidation, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password } = req.body;
    const result = await authService.login({ email, password });

    logActivity({
      userId: result.user.id,
      action: 'user.login',
      entityType: 'user',
      entityId: result.user.id,
      ipAddress: req.ip,
    });

    res.json(result);
  } catch (error) {
    next(error);
  }
});

// ─── POST /auth/refresh ───
router.post('/refresh', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      res.status(400).json({ error: 'Refresh token requerido' });
      return;
    }

    const result = await authService.refreshAccessToken(refreshToken);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

// ─── POST /auth/logout ───
router.post('/logout', authenticate, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { refreshToken } = req.body;
    await authService.logout(req.user!.userId, refreshToken);

    logActivity({
      userId: req.user!.userId,
      action: 'user.logout',
      entityType: 'user',
      entityId: req.user!.userId,
      ipAddress: req.ip,
    });

    res.json({ message: 'Sesión cerrada exitosamente' });
  } catch (error) {
    next(error);
  }
});

// ─── GET /auth/me ───
router.get('/me', authenticate, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const profile = await authService.getProfile(req.user!.userId);
    res.json(profile);
  } catch (error) {
    next(error);
  }
});

// ─── PUT /auth/me ───
router.put('/me', authenticate, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { name, avatar_url } = req.body;
    const profile = await authService.updateProfile(req.user!.userId, { name, avatar_url });

    logActivity({
      userId: req.user!.userId,
      action: 'user.profile_update',
      entityType: 'user',
      entityId: req.user!.userId,
      ipAddress: req.ip,
    });

    res.json(profile);
  } catch (error) {
    next(error);
  }
});

// ─── PUT /auth/change-password ───
router.put(
  '/change-password',
  authenticate,
  ...changePasswordValidation,
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { currentPassword, newPassword } = req.body;
      await authService.changePassword(req.user!.userId, currentPassword, newPassword);

      logActivity({
        userId: req.user!.userId,
        action: 'user.password_change',
        entityType: 'user',
        entityId: req.user!.userId,
        ipAddress: req.ip,
      });

      res.json({ message: 'Contraseña actualizada exitosamente' });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
