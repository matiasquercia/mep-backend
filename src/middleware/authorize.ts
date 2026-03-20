import { Response, NextFunction } from 'express';
import { AuthRequest, UserRole } from '../utils/types';

export const authorize = (...roles: UserRole[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        error: 'No autorizado',
        message: 'Debés iniciar sesión primero.',
      });
      return;
    }

    if (!roles.includes(req.user.role)) {
      res.status(403).json({
        error: 'Acceso denegado',
        message: 'No tenés permisos para realizar esta acción.',
      });
      return;
    }

    next();
  };
};

export const adminOnly = authorize('admin');
