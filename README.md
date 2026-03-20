# 🎨 MEP Design Backend API

Backend completo para la aplicación de diseño de buzos MEP, con autenticación JWT, autorización por roles, gestión de diseños y CMS para galerías.

---

## 📋 Índice

- [Arquitectura](#arquitectura)
- [Setup rápido](#setup-rápido)
- [Base de datos](#base-de-datos)
- [Endpoints](#endpoints)
- [Integración con el frontend](#integración-con-el-frontend)
- [Deploy a AWS Lambda](#deploy-a-aws-lambda)

---

## 🏗️ Arquitectura

```
backend/
├── src/
│   ├── config/
│   │   ├── database.ts        # Pool de conexiones MySQL
│   │   ├── s3.ts              # Configuración AWS S3
│   │   ├── migrate.ts         # Script de migración (crear tablas)
│   │   └── seed.ts            # Seed del admin inicial
│   ├── middleware/
│   │   ├── auth.ts            # JWT: authenticate / optionalAuth
│   │   ├── authorize.ts       # Roles: authorize('admin') / adminOnly
│   │   └── errorHandler.ts    # Manejo global de errores
│   ├── services/
│   │   ├── auth.service.ts    # Register, login, refresh, profile
│   │   ├── design.service.ts  # CRUD diseños + límite de 5
│   │   ├── gallery.service.ts # CRUD galería trending/inspirate
│   │   ├── admin.service.ts   # Gestión usuarios + dashboard
│   │   └── s3.service.ts      # Upload/delete imágenes S3
│   ├── routes/
│   │   ├── auth.routes.ts     # /api/auth/*
│   │   ├── design.routes.ts   # /api/designs/*
│   │   ├── gallery.routes.ts  # /api/gallery/*
│   │   └── admin.routes.ts    # /api/admin/*
│   ├── utils/
│   │   └── types.ts           # Interfaces y tipos compartidos
│   ├── lambdas/
│   │   └── api.ts             # Handler para AWS Lambda
│   ├── frontend-integration/
│   │   ├── api-client.ts      # Cliente API para React (copiar al frontend)
│   │   └── AuthContext.tsx     # Contexto de auth para React
│   └── app.ts                 # Express app principal
├── serverless.yml             # Config deploy AWS Lambda
├── .env.example               # Variables de entorno
├── package.json
└── tsconfig.json
```

---

## 🚀 Setup rápido

### 1. Instalar dependencias

```bash
cd backend
npm install
```

### 2. Configurar variables de entorno

```bash
cp .env.example .env
# Editar .env con tus credenciales de MySQL y AWS
```

### 3. Crear la base de datos MySQL

```sql
CREATE DATABASE mep_design_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'mep_user'@'%' IDENTIFIED BY 'tu_password';
GRANT ALL PRIVILEGES ON mep_design_db.* TO 'mep_user'@'%';
FLUSH PRIVILEGES;
```

### 4. Ejecutar migraciones y seed

```bash
npm run migrate    # Crea las tablas
npm run seed       # Crea el usuario admin
```

### 5. Levantar en desarrollo

```bash
npm run dev        # → http://localhost:4000
```

---

## 🗃️ Base de datos

### Tablas

| Tabla | Descripción |
|-------|-------------|
| `users` | Usuarios con roles (user/admin) |
| `refresh_tokens` | Tokens de refresco para sesiones |
| `designs` | Diseños de buzos de los usuarios |
| `gallery` | Imágenes de trending e inspirate |
| `activity_logs` | Auditoría de acciones |

### Reglas de negocio

- **Usuarios regulares**: máximo 5 diseños (configurable via `MAX_DESIGNS_PER_USER`)
- **Administradores**: diseños ilimitados
- **Galería**: solo admins pueden crear/editar/eliminar ítems
- **Share links**: cada diseño tiene un enlace único para compartir

---

## 📡 Endpoints

### Auth (`/api/auth`)

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| POST | `/register` | ❌ | Registrar usuario nuevo |
| POST | `/login` | ❌ | Iniciar sesión |
| POST | `/refresh` | ❌ | Renovar access token |
| POST | `/logout` | ✅ | Cerrar sesión |
| GET | `/me` | ✅ | Obtener perfil |
| PUT | `/me` | ✅ | Actualizar perfil |
| PUT | `/change-password` | ✅ | Cambiar contraseña |

### Diseños (`/api/designs`)

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| POST | `/` | ✅ | Crear diseño (verifica límite de 5) |
| GET | `/` | ✅ | Listar mis diseños |
| GET | `/count` | ✅ | Cantidad de diseños / límite |
| GET | `/shared/:shareLink` | ❌ | Ver diseño compartido |
| GET | `/:id` | ✅ | Ver diseño por ID |
| PUT | `/:id` | ✅ | Actualizar diseño |
| DELETE | `/:id` | ✅ | Eliminar diseño |

### Galería (`/api/gallery`)

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| GET | `/trending` | ❌ | Obtener trending (público) |
| GET | `/inspirate` | ❌ | Obtener inspirate (público) |
| GET | `/admin/all` | 🔒 Admin | Todos los ítems |
| POST | `/admin` | 🔒 Admin | Crear ítem |
| PUT | `/admin/:id` | 🔒 Admin | Actualizar ítem |
| PUT | `/admin/:id/image` | 🔒 Admin | Reemplazar imagen |
| PUT | `/admin/reorder` | 🔒 Admin | Reordenar ítems |
| DELETE | `/admin/:id` | 🔒 Admin | Eliminar ítem |

### Admin (`/api/admin`)

| Método | Ruta | Auth | Descripción |
|--------|------|------|-------------|
| GET | `/dashboard` | 🔒 Admin | Estadísticas generales |
| GET | `/users` | 🔒 Admin | Listar usuarios |
| PUT | `/users/:id/role` | 🔒 Admin | Cambiar rol |
| PUT | `/users/:id/toggle-active` | 🔒 Admin | Activar/desactivar |
| GET | `/designs` | 🔒 Admin | Ver todos los diseños |

---

## 🔗 Integración con el frontend

### 1. Copiar archivos al proyecto React

```bash
# Desde la raíz del proyecto frontend
cp backend/src/frontend-integration/api-client.ts src/api/client.ts
cp backend/src/frontend-integration/AuthContext.tsx src/contexts/AuthContext.tsx
```

### 2. Agregar variable de entorno al frontend

```env
# En el .env del frontend (Vite)
VITE_API_URL=http://localhost:4000/api
```

### 3. Envolver la app con AuthProvider

```tsx
// main.tsx
import { AuthProvider } from './contexts/AuthContext';

// Dentro del router:
<AuthProvider>
  <RouterProvider router={router} />
</AuthProvider>
```

### 4. Proteger rutas de admin

```tsx
import { ProtectedRoute } from './contexts/AuthContext';

// En tu router:
{
  path: '/admin',
  element: (
    <ProtectedRoute requiredRole="admin">
      <AdminPanel />
    </ProtectedRoute>
  ),
}
```

### 5. Usar en el Canvas (subir diseño autenticado)

```tsx
import { designsApi } from '../api/client';
import { useAuth } from '../contexts/AuthContext';

// Dentro del componente:
const { isAuthenticated, user } = useAuth();

const uploadDesign = async () => {
  const imagenBase64 = await exportCombinedDesignToBase64();
  
  const design = await designsApi.create({
    name: 'Mi Buzo Personalizado',
    model_id: currentModelId,
    image_base64: imagenBase64,
    status: 'completed',
    design_data: { colors: frontColors, texts: [...] },
  });
  
  setUploadedImageLink(design.share_link);
};
```

### 6. Galería pública (trending/inspirate)

```tsx
import { galleryApi } from '../api/client';

// En HomePage o similar:
const [trending, setTrending] = useState([]);

useEffect(() => {
  galleryApi.getTrending().then(res => setTrending(res.data));
}, []);
```

---

## ☁️ Deploy a AWS Lambda

### Opción A: Serverless Framework

```bash
# Instalar Serverless
npm install -g serverless

# Deploy
npm run build
serverless deploy --stage prd

# Resultado: https://xxxx.execute-api.us-east-1.amazonaws.com/prd/api/
```

### Opción B: AWS SAM o manual

1. Compilar: `npm run build`
2. Empaquetar: `npm run deploy:package`
3. Subir `lambda-package.zip` a Lambda
4. Configurar API Gateway apuntando al handler `dist/src/lambdas/api.handler`
5. Configurar las variables de entorno en la consola de Lambda

### Base de datos en AWS

Recomiendo **AWS RDS MySQL** (instancia `db.t3.micro` para empezar):

1. Crear instancia RDS MySQL 8.0
2. Habilitar acceso desde Lambda (Security Group + VPC)
3. Actualizar `DB_HOST` en las variables de entorno
4. Ejecutar migraciones: `DB_HOST=tu-rds.amazonaws.com npm run migrate`

### Buckets S3

Crear dos buckets con acceso público de lectura:

```
mep-design-uploads     → diseños de usuarios
mep-design-gallery     → imágenes trending/inspirate
```

Política de bucket para lectura pública:
```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Sid": "PublicRead",
    "Effect": "Allow",
    "Principal": "*",
    "Action": "s3:GetObject",
    "Resource": "arn:aws:s3:::mep-design-uploads/*"
  }]
}
```

---

## 🔒 Flujo de autenticación

```
┌─────────┐     POST /auth/login      ┌──────────┐
│ Frontend │ ─────────────────────────→ │ Backend  │
│          │ ←───────────────────────── │          │
│          │  { accessToken,           │          │
│          │    refreshToken,          │          │
│          │    user }                 │          │
│          │                           │          │
│          │  GET /api/designs         │          │
│          │  Authorization: Bearer X  │          │
│          │ ─────────────────────────→│          │
│          │ ←─────────────────────────│          │
│          │  { data: [...] }          │          │
│          │                           │          │
│          │  ──── Token expira ────   │          │
│          │                           │          │
│          │  POST /auth/refresh       │          │
│          │  { refreshToken }         │          │
│          │ ─────────────────────────→│          │
│          │ ←─────────────────────────│          │
│          │  { newAccessToken,        │          │
│          │    newRefreshToken }       │          │
└─────────┘                           └──────────┘
```

El `api-client.ts` maneja automáticamente el refresh de tokens.

---

## 📊 Resumen de permisos

| Acción | User | Admin |
|--------|------|-------|
| Registrarse / Login | ✅ | ✅ |
| Crear diseños | ✅ (máx 5) | ✅ (∞) |
| Ver sus diseños | ✅ | ✅ |
| Eliminar sus diseños | ✅ | ✅ |
| Ver galería trending/inspirate | ✅ | ✅ |
| Gestionar galería (CMS) | ❌ | ✅ |
| Ver todos los diseños | ❌ | ✅ |
| Gestionar usuarios | ❌ | ✅ |
| Ver dashboard/estadísticas | ❌ | ✅ |
