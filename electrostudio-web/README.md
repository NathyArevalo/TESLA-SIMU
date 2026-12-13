# ElectroStudio web

La versión con servidor de ElectroStudio CAD: **cuentas de usuario, empresas con su equipo y los
proyectos guardados en una base de datos**. El editor es el mismo de siempre (carpeta `..\electrostudio`),
compilado para el servidor; cuando Laravel lo abre, guarda en la base de datos en vez del navegador.

Es la **Fase 1** del plan:

1. ✅ **Fase 1** — Laravel con usuarios, empresas, equipo y proyectos en base de datos; el editor adentro.
2. **Fase 2** — Lector de planos en Python para AutoCAD (DXF) y PDF vectorial, sin IA: Gemini queda opcional.
3. **Fase 3** — Reconocimiento en fotos y escaneos (OCR de cotas y modelo entrenado con los proyectos);
   se quita Gemini del todo.
4. **Fase 4** — Venta: planes de suscripción, límites por plan, cobros y el servidor en internet.

---

## Qué hace

- **Entrar / crear cuenta / recuperar contraseña** (Laravel Fortify), todo en español.
  Al crear cuenta se crea la **empresa** (o el electricista independiente) y su **dueño**.
- **Equipo**: el dueño o un administrador agrega electricistas o administradores con una contraseña
  inicial (cada quien la cambia en **Mi cuenta**) y los puede quitar. Sus proyectos quedan en la empresa.
- **Empresa y Tarifas (`/empresa`)**: tarifas de mano de obra, IVA 13 %, validez, anticipo, **criterios
  eléctricos por defecto de El Salvador** (tierra #12 en tomas, calibres de troncal/bajadas, con o sin dado
  térmico Main), correlativo único de cotizaciones (`COT-2026-0001…`) y **lista compartida de precios propios
  Freund / Vidrí** sincronizada en tiempo real con el editor.
- **Proyectos**: lista de la empresa con buscador, medidas, circuitos, salidas y total de materiales;
  crear (nombre, cliente, dirección, medidas y criterio eléctrico inicial), **duplicar** con su plano de fondo,
  editar datos, **Abrir** el editor, descargar el `.json` (respaldo con la imagen del plano incrustada),
  importar un `.json` exportado del ElectroStudio de escritorio y eliminar (quien lo creó, el dueño o un
  administrador).
- **Editor**: se guarda solo cada pocos segundos en el servidor. Si dos personas abren el mismo proyecto y
  una guarda, a la otra le aparece un aviso y ya no se guarda lo suyo encima (puede exportar una copia y
  recargar). La imagen del plano se guarda aparte, como archivo privado de la empresa.

| Rol | Ve y edita proyectos | Borra proyectos | Maneja el equipo |
|---|---|---|---|
| Dueño de la cuenta | ✔ | todos | ✔ |
| Administrador | ✔ | todos | ✔ (no puede quitar al dueño) |
| Electricista | ✔ | solo los que creó | ✗ |

## Cómo arrancarlo en esta PC

Requisitos (ya instalados en esta PC): PHP 8.4, Composer 2 y Node.js.

```powershell
cd "C:\Users\Aurinko-EC\Desktop\TESLA SIMU\electrostudio-web"
php artisan serve
```

Abre <http://127.0.0.1:8000>, crea tu cuenta y listo. Para entrar desde otra computadora de la misma red,
`php artisan serve --host 0.0.0.0 --port 8000` y usa la IP de esta PC.

**Después de cambiar algo**, vuelve a compilar lo que cambió:

```powershell
# Páginas de cuenta y proyectos (resources/css, resources/js, vistas con clases nuevas)
npm run build

# El editor (carpeta electrostudio): genera public/editor
cd ..\electrostudio
npm run build:web
```

**Primera vez en otra computadora** (después de copiar la carpeta sin `vendor` ni `node_modules`):

```powershell
composer install
copy .env.example .env
php artisan key:generate
php artisan migrate
npm install
npm run build
```

## Pruebas

```powershell
php artisan test                 # cuentas, equipo, permisos, guardar/abrir, conflictos, imagen, importar
cd ..\electrostudio
npx vitest run tests/servidor.test.ts   # el editor en modo servidor, contra un servidor simulado
```

## Base de datos

- **En esta PC**: SQLite, en `database/database.sqlite` (no hay que instalar nada).
- **En el servidor de venta**: PostgreSQL. En `.env`: `DB_CONNECTION=pgsql` y sus datos de conexión;
  luego `php artisan migrate`. Las migraciones sirven para los dos.
- Las imágenes de los planos quedan en `storage/app/private/projects/{id}/` (no son públicas: solo las ve
  la empresa dueña del proyecto). Hay que respaldar esa carpeta junto con la base de datos.
- Tamaño máximo de imagen del plano: 25 MB. El `php.ini` de esta PC tiene `post_max_size` y
  `upload_max_filesize` en 40M; en el servidor hay que poner lo mismo (y en nginx `client_max_body_size`).

## Cómo está hecho

```
electrostudio-web/
├── routes/web.php                              Rutas (proyectos, equipo, cuenta y lo que usa el editor)
├── app/Http/Controllers/
│   ├── ProjectController.php                   Lista, crear, importar .json, renombrar, descargar, borrar
│   ├── ProjectDataController.php               Abrir y guardar desde el editor (versión → 409), imagen del plano
│   ├── EditorController.php                    Sirve public/editor/index.html con window.ES_SERVER
│   └── TeamController.php                      Equipo de la empresa
├── app/Models/{Company,User,Project}.php        Empresa, usuario (rol) y proyecto
├── app/Policies/ProjectPolicy.php              Cada empresa ve solo lo suyo; quién puede borrar
├── app/Support/ProjectSnapshot.php             El trabajo del editor como JSON tal cual ({} sigue siendo {})
├── app/Support/ProjectBackground.php           Imagen del plano: validar (PNG/JPG/WEBP/GIF) y guardar
├── app/Actions/Fortify/CreateNewUser.php        Registro: crea la empresa y su dueño
├── resources/views/                            Páginas en español (auth, proyectos, equipo, mi cuenta)
├── lang/es/                                    Mensajes de validación y de contraseña en español
└── public/editor/                              El editor compilado (npm run build:web en ..\electrostudio)
```

**El editor en modo servidor** (`..\electrostudio\src\ui\proyectos\servidor.ts`):

1. Laravel abre `/proyectos/{id}/editor` e inyecta `window.ES_SERVER` (proyecto, direcciones y token CSRF).
2. Al arrancar, el editor pide `GET /api/proyectos/{id}` → `{ version, snapshot, backgroundUrl }`.
   Si el proyecto es nuevo, arranca en blanco con sus medidas, cliente y dirección y lo guarda.
   **Si no se puede abrir, no guarda nada** (así nunca queda el plano de ejemplo encima del proyecto).
3. Cada 4 s, si algo cambió: `PUT /api/proyectos/{id}` con `{ version, snapshot, summary }`.
   El servidor guarda solo si la versión coincide (y la sube en 1); si no, responde **409** y el editor
   deja de guardar y avisa. Los guardados van de uno en uno.
4. La imagen del plano se sube aparte (`PUT /api/proyectos/{id}/fondo`, los bytes) solo cuando cambia.
5. Sesión vencida (401/419): aviso para exportar una copia y volver a entrar. Sin conexión: avisa y
   reintenta solo en el siguiente autoguardado.

En la versión web, lo que en el escritorio crea "un proyecto nuevo" dentro del editor (pegar un plano,
escanear con IA) cambia el contenido **del proyecto abierto**; los proyectos nuevos se crean desde la lista.
