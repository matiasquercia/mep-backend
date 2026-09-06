import { Request, Response, NextFunction } from 'express';
import { body, validationResult, ValidationChain } from 'express-validator';

export const handleValidation = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({
      error: 'Datos de entrada inválidos',
      details: errors.array().map((e) => ({
        field: (e as any).path,
        message: e.msg,
      })),
    });
    return;
  }
  next();
};

export const validate = (validations: ValidationChain[]) => {
  return [...validations, handleValidation];
};

// ─── Validators reutilizables ───

export const registerValidation = validate([
  body('email').isEmail().withMessage('Email inválido').normalizeEmail({ gmail_remove_dots: false }),
  body('password').isLength({ min: 6 }).withMessage('La contraseña debe tener al menos 6 caracteres'),
  body('name').trim().isLength({ min: 2, max: 100 }).withMessage('El nombre debe tener entre 2 y 100 caracteres'),
]);

export const loginValidation = validate([
  body('email').isEmail().withMessage('Email inválido').normalizeEmail({ gmail_remove_dots: false }),
  body('password').notEmpty().withMessage('La contraseña es requerida'),
]);

export const createDesignValidation = validate([
  body('model_id').notEmpty().withMessage('model_id es requerido'),
  body('image_base64').notEmpty().withMessage('image_base64 es requerido'),
  body('name').optional().trim().isLength({ max: 200 }).withMessage('El nombre no puede exceder 200 caracteres'),
  body('description').optional().trim(),
  body('status').optional().isIn(['draft', 'completed', 'shared']).withMessage('Status inválido'),
]);

export const updateDesignValidation = validate([
  body('name').optional().trim().isLength({ max: 200 }).withMessage('El nombre no puede exceder 200 caracteres'),
  body('description').optional().trim(),
  body('status').optional().isIn(['draft', 'completed', 'shared']).withMessage('Status inválido'),
  body('is_public').optional().isBoolean().withMessage('is_public debe ser booleano'),
]);

export const createGalleryValidation = validate([
  body('title').trim().notEmpty().withMessage('title es requerido').isLength({ max: 200 }),
  body('image_base64').notEmpty().withMessage('image_base64 es requerido'),
  body('category').isIn(['trending', 'inspirate']).withMessage('category debe ser "trending" o "inspirate"'),
  body('description').optional().trim(),
  body('sort_order').optional().isInt({ min: 0 }).withMessage('sort_order debe ser un entero positivo'),
]);

export const changePasswordValidation = validate([
  body('currentPassword').notEmpty().withMessage('Contraseña actual es requerida'),
  body('newPassword').isLength({ min: 6 }).withMessage('La nueva contraseña debe tener al menos 6 caracteres'),
]);

export const socialLoginValidation = validate([
  body('provider').isIn(['google', 'instagram']).withMessage('Proveedor debe ser "google" o "instagram"'),
  body('token').notEmpty().withMessage('Token es requerido'),
  body('redirectUri').optional().isURL().withMessage('redirectUri debe ser una URL valida'),
]);
