import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';

import authRoutes from './routes/auth.routes';
import designRoutes from './routes/design.routes';
import galleryRoutes from './routes/gallery.routes';
import adminRoutes from './routes/admin.routes';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';

dotenv.config();

const app = express();

// ─── Middleware global ───
const allowedOrigins = (process.env.CORS_ORIGIN || '*').split(',').map(o => o.trim());

app.use(cors({
  origin: allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
}));

app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// ─── Rate limiting ───
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { error: 'Demasiadas solicitudes, intentá de nuevo más tarde.' },
  standardHeaders: true,
  legacyHeaders: false,
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Demasiados intentos de autenticación.' },
});

// ─── Health check ───
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  });
});

// ─── Rutas ───
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/designs', limiter, designRoutes);
app.use('/api/gallery', limiter, galleryRoutes);
app.use('/api/admin', limiter, adminRoutes);

// ─── Manejo de errores ───
app.use(notFoundHandler);
app.use(errorHandler);

// ─── Servidor local (para desarrollo) ───
if (process.env.NODE_ENV !== 'lambda') {
  const PORT = parseInt(process.env.PORT || '4000');
  app.listen(PORT, () => {
    console.log(`
  MEP Design API v1.0.0
  http://localhost:${PORT}
  Endpoints:
    /api/auth     -> Autenticacion
    /api/designs  -> Disenos
    /api/gallery  -> Galeria
    /api/admin    -> Administracion
    /api/health   -> Health check
    `);
  });
}

export default app;
