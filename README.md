# ElectroStudio — Instalaciones Eléctricas de Campo, 2D/3D y Presupuestos

Suite de ingeniería para diseñar, renderizar y presupuestar **instalaciones eléctricas de campo** conforme al **NEC** y prácticas de obra (El Salvador): plano arquitectónico 2D, maqueta interactiva 3D, cajas de registro, diagrama unifilar SVG, cuadro de balanceo, cómputo de materiales (Freund / Vidrí), hoja de obra y cotización PDF al cliente.

## Estructura del repositorio

```
├── electrostudio/       Editor CAD/BIM 2D/3D (Vite + TypeScript + Three.js + Tailwind)
└── electrostudio-web/   Plataforma multiusuario / multiempresa (Laravel + SQLite/PostgreSQL)
```

## Desarrollo rápido

### 1. Editor (`electrostudio/`)
```powershell
cd electrostudio
npm install
npm run dev        # Servidor de desarrollo (Vite)
npm test           # Pruebas unitarias y de integración (Vitest)
npm run build      # Compila versión autónoma en dist/index.html
npm run build:web  # Compila el editor embebido en ../electrostudio-web/public/editor
```

### 2. Plataforma web (`electrostudio-web/`)
```powershell
cd electrostudio-web
composer install
copy .env.example .env
php artisan key:generate
php artisan migrate
npm install && npm run build
php artisan serve
```

Consulta [electrostudio/README.md](electrostudio/README.md) y [electrostudio-web/README.md](electrostudio-web/README.md) para documentación detallada.
