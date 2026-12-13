# ElectroStudio CAD 3.3

Herramienta para diseñar y presupuestar **instalaciones eléctricas de campo** (residenciales hoy, industriales más
adelante) con NEC: plano 2D/3D, cajas de registro, diagrama unifilar, cuadro de balanceo, cómputo de materiales
(Freund / Vidrí) y presupuesto al cliente con IVA.

Esta versión es la **migración a Vite + TypeScript** del HTML de un solo archivo
(`../electrobim_suite_unifilar_balanceo_3d.html`), que sigue intacto como referencia.

---

## Uso diario (sin programar)

| Quiero…                               | Hago esto                                                                 |
| ------------------------------------- | ------------------------------------------------------------------------- |
| Abrir la herramienta                  | Doble clic en **`TESLA SIMU\ElectroStudio.html`** (funciona sin internet) |
| Pasarla a otra PC o a un colega       | Copiar solo `ElectroStudio.html`                                          |
| Llevar un proyecto a otra PC          | Botón **📤 Exportar** → en la otra PC **📥 Abrir** el `.json`             |
| Llevar mis precios a otra PC          | En Materiales: **📤 Mis precios** → en la otra PC **📥 Mis precios**      |

> Los proyectos y tus precios se guardan en el navegador, por dirección de la página. Lo guardado en el HTML
> viejo **no aparece automáticamente** en esta versión: en el HTML viejo usa **📤 Exportar** y aquí **📥 Abrir**.

### Guía rápida: de un plano a una cotización

1. **📁 Proyectos → Nuevo** (o pega el plano con Ctrl+V). Indica las medidas reales del plano.
2. **Paso 1**: calibra la escala con 2 clics sobre una cota y revisa alturas (cielo, toma, apagador).
3. **Paso 2**: coloca el S.E.P. y la simbología (luminarias, tomas, GFCI, 240 V) desde el catálogo.
   Dibuja los apagadores con la herramienta de lazos (S, SS, S3): así se presupuestan exactos.
4. **Paso 3**: 🪄 *Sugerir ruta* crea las cajas de registro y las tuberías; muévelas si hace falta.
5. **Paso 4**: revisa las rayitas de cada tramo. Si en un tramo va otro conductor, edítalo ahí: el
   presupuesto cambia solo.
6. **Balanceo**: ⚖️ *Auto-Balancear* y revisa el tablero, la acometida y los avisos NEC.
7. **Materiales**: elige Freund, Vidrí o compra mixta. **Escribe tu precio** en cualquier artículo (sobre
   todo los marcados *precio ref.*): se guarda para todos tus proyectos.
8. **Presupuesto al cliente**: tu empresa y tus tarifas se recuerdan; llena el cliente y la obra, y
   **🧾 Generar Cotización (PDF)**. Cada cotización lleva número (COT-2026-0001…).

---

## Desarrollo

Requisitos: [Node.js](https://nodejs.org) 22.18 o superior.

```powershell
npm install        # una sola vez: descarga las dependencias a node_modules/
npm run dev        # servidor de desarrollo en http://localhost:5173 (se recarga al guardar)
npm test           # todas las pruebas: núcleo NEC, estado, interfaz y la app completa en un DOM simulado
npm run build      # genera dist/index.html (un solo archivo, listo para usar)
npm run publicar   # build + copia la herramienta a ..\ElectroStudio.html (para abrir con doble clic)
npm run build:web  # el editor para ElectroStudio web (Laravel): ..\electrostudio-web\public\editor
```

### ElectroStudio web (Fase 1): usuarios, empresas y proyectos en el servidor

El mismo editor también corre dentro de **ElectroStudio web** (carpeta `..\electrostudio-web`, Laravel):
cuentas de usuario, empresas con su equipo y los proyectos guardados en una base de datos. Ver
`..\electrostudio-web\README.md` para arrancarlo (`php artisan serve`).

- `npm run build:web` compila el editor como archivos normales servidos en `/editor/` (no un solo archivo).
- Cuando Laravel abre el editor le pasa `window.ES_SERVER`; con eso `src/ui/proyectos/servidor.ts` abre y
  guarda el proyecto en el servidor en vez del navegador (con control de versión: si otra persona guardó,
  no se pisa su trabajo), y la pantalla cambia el selector de proyectos por "← Mis proyectos".
- **Sin `window.ES_SERVER` (la versión de doble clic) todo sigue igual**: guarda en el navegador.
- Pruebas: `tests/servidor.test.ts` (el editor completo contra un servidor simulado).

### Estructura

```
electrostudio/
├── index.html                 Marcado de la interfaz (solo HTML, sin lógica)
├── src/
│   ├── main.ts                Punto de entrada del navegador: estilos, imágenes y arranque
│   ├── boot.ts                Arranque común (navegador y pruebas)
│   ├── core/                  ★ Núcleo de ingeniería (sin pantalla, con pruebas)
│   │   ├── nec/tables.ts      Tablas NEC 310.16, 310.15(B)(1), Cap. 9, 250.122, tableros
│   │   ├── nec/branch.ts      Circuitos ramales: corriente, calibre, caída de tensión, breaker, tubería
│   │   ├── nec/feeder.ts      Acometida / alimentador y breaker principal
│   │   ├── nec/panel.ts       Cuadro de balanceo: espacios del tablero y corriente por barra
│   │   ├── bom/catalog.ts     Catálogo de materiales: SKU y precios Freund / Vidrí (un solo lugar)
│   │   ├── bom/network.ts     Red de tuberías del plano: tramos y conductores ("rayitas") por tramo
│   │   ├── bom/bom.ts         Cómputo métrico de materiales y totales por ferretería
│   │   ├── budget/quote.ts    Presupuesto: mano de obra, imprevistos, utilidad, IVA 13 %
│   │   └── diseno/desde-plano.ts  Instalación a partir de la simbología de un plano (cajas, circuitos)
│   ├── state/                 ★ Estado del proyecto (Zod)
│   │   ├── schema.ts          Modelo de datos: circuitos, cajas, plano… (valida y genera los tipos)
│   │   ├── store.ts           Estado vivo del proyecto abierto
│   │   ├── snapshot.ts        Formato de los proyectos guardados, con validación y versiones
│   │   ├── prices.ts          Tu lista de precios propios (vale para todos los proyectos)
│   │   └── settings.ts        Tu empresa, tarifas de mano de obra y correlativo de cotizaciones
│   ├── ui/                    ★ Interfaz
│   │   ├── events.ts          Delegación de eventos: data-action / data-change / data-input
│   │   ├── acciones.ts        Registro de todas las acciones de la pantalla
│   │   ├── state.ts           Estado de la pantalla: vista, herramienta, selección, simulación
│   │   ├── app.ts             Recalcular todo, cambiar de vista, pasos 1-5, animación, arranque
│   │   ├── plano2d/           Plano 2D: lienzo, herramientas del mouse, tuberías, dibujo, medidas,
│   │   │                      escáner de planos e instalación desde la simbología
│   │   ├── vista3d.ts         Maqueta 3D (Three.js)
│   │   ├── unifilar.ts        Diagrama unifilar interactivo
│   │   ├── balanceo.ts        Cuadro de balanceo, acometida y verificaciones NEC
│   │   ├── bom/               Tabla de materiales, precios propios, ferreterías (Freund / Vidrí)
│   │   ├── presupuesto.ts     Panel de presupuesto y cotización al cliente (PDF)
│   │   ├── cajas/             Cajas de registro: lista, inspector y detalle de empalmes (CR-1…CR-9)
│   │   ├── proyectos/         Gestor de proyectos y guardado (autoguardado, .json, restaurar)
│   │   ├── ejemplos/          Planos de ejemplo: Casa 7×13, Residencia 16×9, cuadro de 6 circuitos
│   │   ├── ia/                Copiloto IA (Gemini): leer planos con tu propia clave
│   │   ├── pegar.ts           Pegar (Ctrl+V) o soltar la imagen de un plano
│   │   ├── inspector.ts       Inspector del circuito seleccionado y breakers del tablero
│   │   └── catalogo.ts        Catálogo de simbología (Paso 2)
│   ├── styles/                Tailwind + estilos propios
│   ├── assets/                Planos de ejemplo (PNG)
│   └── types/                 Declaraciones de tipos globales
├── tests/                     Pruebas (Vitest): núcleo, estado y paridad con la versión anterior
│   ├── app.integration.test.ts   La app COMPLETA en un DOM simulado: cálculos y clic en cada botón
│   ├── diseno.test.ts         Instalación desde la simbología del plano (Casa 7×13 y casos límite)
│   ├── ui/                    Sistema de eventos y registro de acciones
│   └── fixtures/              Resultados de referencia del BOM calculados con el código de la etapa 1
└── scripts/publicar.mjs       Copia la herramienta compilada a ..\ElectroStudio.html
```

### Cómo funciona

```
index.html ──► src/main.ts ──► src/boot.ts
   (solo marcado,                 ├── src/core   cálculos NEC, balanceo, BOM, presupuesto, diseño desde plano
    data-action="…")              ├── src/state  datos del proyecto, precios y ajustes (Zod)
                                  └── src/ui     pantallas + UN escuchador de eventos
                                                    clic en <button data-action="setTool" data-arg="wall">
                                                    → acciones.ts → setTool('wall') en plano2d/herramientas.ts
```

Todo es TypeScript con módulos: cada archivo importa lo que usa, sin variables globales. Para curiosear
desde la consola del navegador (F12) está `ElectroStudio`: por ejemplo `ElectroStudio.proyecto().circuits` o
`ElectroStudio.core.nec.TABLE_310_16`.

### Qué cambió respecto al HTML de un solo archivo

- **Tablas y fórmulas NEC en un solo lugar** (`src/core`), con 23 pruebas automáticas que verifican
  valores de la norma. Antes estaban mezcladas con el código de pantalla.
- **Funciona sin internet**: Tailwind se compila (antes venía del CDN), Three.js y las fuentes se instalan con npm.
- **Tablas ampliadas**: conductores 2/0, 3/0 y 4/0 en ramales; factor 36–40 °C corregido a 0.88 (NEC).
- **El código se dividió en 18 archivos** por sección en lugar de un script de 8,400 líneas.

### Etapa 2: estado tipado y BOM en TypeScript

- **Modelo de datos del proyecto con Zod** (`src/state/schema.ts`): un mismo esquema valida los archivos que
  se importan y genera los tipos de TypeScript. Un archivo dañado ya no rompe la app: se rechaza con un
  mensaje en español que dice qué campo está mal (p. ej. *"Se esperaba un número… (en circuits #1 › watts)"*).
- **Las 13 variables del proyecto viven en un store** (`src/state/store.ts`) en vez de `let` sueltos.
- **BOM, catálogo de precios y cuadro de balanceo en TypeScript**, con **pruebas de paridad**: 5 proyectos de
  referencia (incluido uno trifásico y uno con tramos manuales y cantidades editadas) dan exactamente el mismo
  resultado que la versión anterior, centavo por centavo (`tests/bom.golden.test.ts`).
- **Correcciones** que salieron al pasar el código a TypeScript:
  - El presupuesto ya no cambia si en el simulador se activa la falla "caída de tensión" (antes sumaba 60 m
    de cable por circuito).
  - Trifásico: las cargas 240 V en **B-C** y **A-C** suman corriente en sus barras correctas (antes se
    cargaban a la barra A) y un breaker A-C se ubica en renglones consecutivos C-A.
  - Al abrir un proyecto ya no se arrastran datos del anterior, y un proyecto nuevo arranca sin las
    cantidades editadas, materiales agregados ni datos del cliente del proyecto previo.

### Etapa 2b: el metraje sale del plano ("lo que se ve es lo que se presupuesta")

El BOM ya no usa cantidades fijas. El cable y la tubería se calculan sobre **la misma red de tuberías que
dibuja el plano** (`src/core/bom/network.ts`), tramo por tramo, con sus rayitas:

| Tramo | Conductores |
| --- | --- |
| Troncal (S.E.P. → caja → caja) | Todos los circuitos que pasan por ella, también los de cajas más adelante. **Todo circuito llega a las cajas en #10** (luces, tomas y 240 V), o más grueso si el cálculo lo pide (estufa, secadora…) |
| Bajada a toma 120 V (caja → toma) | **3 × #12: negro, blanco y verde** (si el breaker es de 30 A, #10: NEC 240.4(D)) |
| Ramal a luminaria (caja → luminaria) | Fase + neutro en **#14**, **sin tierra**. El retorno va por la bajada al apagador |
| Bajada a apagador | En **#14**. `S`: alimentación + retorno · `SS`: + 2 retornos · `S3`: común + 2 viajeros · `S3 S`, `S S SF`… se suman. **Sin tierra** |
| Equipos 240 V (estufa, secadora, calentador) | Fases + neutro (si aplica) **+ tierra** (carcasa metálica, NEC 250.114) |
| Tierra | Solo donde hay tomas o equipos de 240 V; una por tubería, del calibre mayor que llega (NEC 250.122(B)(C)) |

**Práctica de obra configurable** (`NETWORK_RULES` en `src/core/bom/network.ts`): `groundToSwitches`,
`groundToLighting`, `trunkMinAwg` (#10), `outletDropAwg` (#12) y `lightingDropAwg` (#14). Si en una obra se exige tierra en
apagadores (NEC 404.9(B)) o en luminarias metálicas, se activa ahí y el plano y el presupuesto cambian juntos.

Además:
- **Cada salida suma su ramal.** Antes solo se medía hasta la primera salida de cada circuito: en el ejemplo
  oficial de 6 circuitos se ignoraba el cable de 29 de las 35 salidas.
- **Tubería**: cada tramo con su diámetro; si los conductores no caben al 40 % (NEC Cap. 9) se usa el siguiente.
  La acometida usa el diámetro calculado del alimentador. Sin mínimos de compra inventados.
- **Cajas**: cada luminaria lleva su caja octogonal. Las cajas de registro se eligen por relleno NEC 314.16
  (octogonal 4" hasta 15.5 in³, cuadrada 4×4" hasta 30.3 in³) y se avisa si alguna no alcanza.
- **Apagadores**: los mecanismos salen de la etiqueta del plano ("S S SF" = 3 mecanismos y placa de 3 módulos).
  Si el plano no tiene apagadores dibujados, se estiman (con su cable) y se avisa.
- **Las rayitas editadas a mano en el Paso 4 cambian el presupuesto**, respetando el calibre de cada conductor.
- Criterios ajustables con nombre: `NETWORK_RULES` (network.ts) y `BOM_RULES` (bom.ts).

### Versión 2.3 (mejoras de uso)

- **Precios editables**: en la tabla de materiales escribes tu precio de Freund o Vidrí y queda guardado
  para todos tus proyectos (borde verde = precio propio; *↺* vuelve al del catálogo). Se pueden exportar e
  importar. El presupuesto avisa cuántos artículos siguen con *precio ref.*
- **Tus datos se recuerdan**: empresa, tarifas de mano de obra, imprevistos, utilidad, IVA, validez y
  anticipo arrancan con tus últimos valores en cada proyecto nuevo (el cliente y la obra no).
- **Cotizaciones numeradas** por año: COT-2026-0001, 0002… Cada proyecto conserva su número.
- **Una sola cotización al cliente**: el botón del Paso 5 genera la misma cotización completa (mano de obra,
  IVA, sin códigos ni costos de ferretería) que el panel de presupuesto.
- **Cuadro de balanceo, unifilar y CSV con el conductor instalado**: en tomas se ve `#10/#12`
  (hasta la caja / bajada). El resumen de cables del cuadro usa los mismos metros del BOM.
- **Correcciones**: cajas, tableros y medidor del catálogo ya no se crean como circuitos fantasma de 180 W;
  los números de caja nuevos ya no se repiten; las fotos de los ejercicios de Boylestad vienen incluidas.

### Etapa 3 (versión 3.0): la interfaz en TypeScript y sin `onclick`

- **Sin código dentro del HTML.** Los 180 `onclick` / `onchange` / `oninput` de `index.html` y los de las
  plantillas pasaron a atributos `data-action`, `data-change`, `data-input` y `data-dragstart`. Un solo
  escuchador (`src/ui/events.ts`) busca la acción en un registro tipado (`src/ui/acciones.ts`) y la ejecuta.
  Los botones que se crean después (filas de tablas, listas) funcionan solos, y si una acción falla aparece
  un aviso en pantalla en vez de fallar en silencio.
- **Plano 2D, 3D, unifilar, balanceo, materiales y presupuesto en `src/ui/`**, con tipos estrictos. Salieron
  9 archivos legados (unas 3,500 líneas): 01, 04, 06, 07, 08, 09, 10, 12 y 16. El estado de la pantalla
  (vista, herramienta, selección, simulación) vive en `src/ui/state.ts`.
- **Mejoras**:
  - Si la PC no tiene WebGL (tarjeta de video vieja o desactivada), la app arranca igual y la vista 3D
    muestra un aviso. Antes se detenía todo el arranque.
  - La maqueta 3D libera la memoria de video al redibujarse; antes la acumulaba cada vez que algo se movía.
  - Al arrastrar cajas o salidas, las rayitas siguen al mouse y tablas, BOM y 3D se recalculan una vez por
    cuadro (antes en cada movimiento del mouse).
  - Los textos que escribe el usuario (nombres de circuitos, cajas, artículos) se escapan al mostrarse.
  - El SVG del unifilar se descarga limpio, sin atributos de la interfaz.
- **Correcciones**:
  - Un equipo de 240 V colocado desde el catálogo ya no se puede pasar por error a una sola fase al hacer clic
    en su fase en el cuadro de balanceo (le faltaba el voltaje).
  - *Auto-Balancear* en trifásico reparte bien las cargas de 2 polos en B-C y A-C (antes solo contaba A-B).
  - El tablero elegido y el factor de demanda se leen igual en el cuadro y en el BOM.
- **Pruebas**: `tests/app.integration.test.ts` arranca la app completa en un DOM simulado (happy-dom),
  verifica los cálculos de punta a punta, **hace clic en cada botón y cambia cada campo** buscando errores, y
  comprueba que los totales sean idénticos a la versión 2.3: $1,764.95 de materiales y $2,954.79 de cotización
  en la casa 7×13, y $1,619.16 en el ejemplo oficial de 6 circuitos, medidos en el navegador con la v2.3
  publicada. Reemplaza a `scripts/verify-legacy.mjs`, que simulaba la página con objetos falsos (por eso
  daba $1,571.09: dejaba vacía la temperatura y calculaba la acometida con factor 1.00 en vez de 0.94).
  `tests/ui/actions.test.ts` verifica que cada `data-action` del HTML exista en el registro.

**¿Svelte o React?** Lo evalué durante la migración y **por ahora no conviene**:
- Lo más pesado de la app es dibujo (canvas 2D, Three.js, SVG del unifilar), donde un framework no ayuda.
- Las tablas se vuelven a pintar completas en cada cambio en pocos milisegundos; las acciones `data-*` con
  plantillas y `escHtml` dan lo esencial (eventos declarativos, nada de código en el HTML) sin otra capa.
- El archivo único que funciona sin internet sigue siendo simple y liviano.
- Para aprender, primero conviene dominar TypeScript y el DOM. Si más adelante se agrega una pantalla muy
  interactiva (por ejemplo, un editor del catálogo de precios), Svelte se puede usar **solo en esa pantalla**:
  Vite lo soporta con un plugin y convive con lo actual.

### Versión 3.1 (etapa 3b): todo en TypeScript y enfocado en instalaciones de campo

- **Se terminó la migración**: salieron los últimos 9 archivos legados (unas 4,300 líneas): gestor de
  proyectos y guardado, escáner de planos, pegar imágenes, detalle de cajas de registro y copiloto IA. Ya no
  hay scripts clásicos ni variables globales.
- **Se quitó el análisis de circuitos Boylestad** (pedido del usuario: la herramienta se enfoca en
  instalaciones de campo). Sus proyectos de ejemplo se quitan solos de la lista guardada. El módulo sigue en
  `respaldos/electrostudio-v3.0` por si se quiere recuperar.
- **La instalación a partir de la simbología del plano** (lo que usa el ejemplo Casa 7×13 y el escáner con
  IA) es ahora una función pura en `src/core/diseno/desde-plano.ts`, con sus propias pruebas.
- **Correcciones**:
  - El escáner con IA tomaba **cualquier imagen de 1024×768** (tamaño común de captura) por el ejemplo Casa
    7×13 y cargaba ese ejemplo en lugar de leer tu plano. Ahora solo se reconoce la imagen del ejemplo.
  - Si la IA fallaba, **tu plano se reemplazaba por el ejemplo** Casa 7×13. Ahora queda como estaba.
  - Mientras la IA respondía (hasta 30 s), el autoguardado podía guardar el proyecto anterior con la imagen
    nueva. Ahora la imagen se aplica solo si la lectura sale bien.
  - **Duplicar** un proyecto abría la copia en blanco, y la copia de un ejemplo guardaba sobre el original.
    Ahora la copia lleva el trabajo guardado y se guarda como copia.
  - La **cota de la construcción** que se dibuja en el plano conservaba las medidas del plano anterior (p. ej.
    "16.00 m" en una casa de 10 m) al pegar, crear o calibrar un plano. Ahora siempre es la correcta.
  - En un plano sin cajas o sin circuitos, el panel derecho seguía mostrando la caja y el circuito del plano
    anterior.
  - Subir una imagen en el escáner reemplazaba para siempre el aviso de carga del calco (los planos
    siguientes mostraban el mensaje con el nombre del archivo viejo).
  - Pegar un plano nuevo guarda antes el proyecto que estaba abierto.
  - La clave de Gemini viaja en un encabezado y no en la dirección de la consulta (no queda en historiales).
  - La imagen de un plano escaneado se guarda con el trabajo (IndexedDB) y no en la lista de proyectos, que
    podía llenar el límite de 5 MB del navegador.

---

## Hoja de ruta de la migración (por etapas, siempre con una versión funcionando)

1. ✅ **Etapa 1** — Vite + TypeScript, núcleo NEC y presupuesto con pruebas, build de un solo archivo.
2. ✅ **Etapa 2** — Pasar el *estado* del proyecto (`circuits`, `junctionNodes`, `planConfig`…) a un módulo
   TypeScript tipado (`src/state/`), y el cómputo de materiales (BOM) a `src/core/bom/` con pruebas.
3. ✅ **Etapa 3** — Eventos registrados desde TypeScript (sin `onclick`) y las vistas plano 2D, 3D, unifilar,
   balanceo, BOM y presupuesto en `src/ui/`. Framework evaluado: por ahora no (ver arriba).
   - ✅ **3b** — Se migró todo lo que quedaba (proyectos, guardado, escáner, pegar, cajas, IA) y se quitó
     el análisis de circuitos Boylestad.
4. **Etapa 4** — Actualizar Three.js a la versión actual, con tipos (hoy `vista3d.ts` lo usa sin tipos).
5. **Etapa 5** — App instalable sin conexión (PWA) para usar en tablet en la obra.

### Versión 3.5: criterios de obra El Salvador, dado Main opcional y Caja Térmica realista

- **Tierra física como se instala en El Salvador (`sv_12` por defecto)**: en circuitos de tomas de 120 V
  (15 A / 20 A) la tierra va en **#12 AWG verde** tanto en la troncal como en la bajada, sin engrosarse a #10
  aunque la fase troncal vaya en #10; solo sube a #10 o más en tuberías que llevan circuitos de fuerza ≥ 30 A
  (estufa, secadora, calentador).
- **Criterios de conductores y tierra opcionales** (Paso 3 y vista de Caja Térmica, con perfiles rápidos):
  - **Tierra**: *El Salvador (#12 en tomas; #10+ en ≥ 30 A)*, *NEC 250.122(B) (subir igual a troncal)*,
    *Toda la red en #12 AWG* o *Troncal #10 y bajada #12*, más casillas opcionales para llevar tierra a
    luminarias y apagadores.
  - **Fases y neutros**: calibre troncal a cajas (`#10 mín.`, `#12 mín.` o `según NEC`), bajada a tomas
    (`#12`, `#10`, `según NEC`) y bajada a luces (`#14`, `#12`, `según NEC`).
- **Dado térmico principal (`Main`) opcional**: por defecto las casas van en **zapatas directas (Main Lugs,
  sin dado Main)** —sin agregar un breaker principal al presupuesto— y con un clic se activa el **Dado Térmico
  Main** (automático NEC o manual de 40 A a 225 A) para residencias grandes o mayor carga.
- **🛡️ Caja térmica realista y etiquetada** (`src/ui/tablero.ts`, en el Paso 4 *Revisar* y en el Paso 5
  *Entregar*): centros de carga de **4, 8, 12, 16, 20, 24 y 30 espacios** con dos modos físicos:
  - **🚪 Frente y etiquetas**: gabinete metálico NEMA 1, dados térmicos reales de 1, 2 y 3 polos con barra de
    disparo común, amperaje grabado, palancas interactivas `ON / OFF / TRIP`, tapones ciegos en reservas y
    etiquetas rotuladas a izquierda y derecha.
  - **🔧 Interior y cables**: caja sin tapa mostrando barras colectoras A/B(/C), zapatas directas o dado Main,
    barra de neutros aislada, barra de tierra física y el peinado de conductores THHN hacia los ductos.

### Versión 3.4: calibres como se instala en obra (#10 a todas las cajas)

- **Todo circuito sale del tablero y llega a las cajas de registro en #10**, también los de luces (antes iban
  en #14 desde el tablero). Los circuitos grandes (estufa, secadora, calentador) llevan el calibre que pida el
  cálculo NEC si es mayor que #10.
- **Bajadas desde la caja**: luminarias y apagadores en #14, tomas en #12 (3 × #12 con tierra). Si el breaker
  exige más, sube (NEC 240.4(D)). **El breaker protege al conductor más delgado del circuito**: luces 15 A
  (bajada #14), tomas 20 A (bajada #12); que la troncal sea #10 no permite poner un breaker mayor.
- **Tierra**: si las fases van más gruesas que lo mínimo (p. ej. #10 en un circuito de 20 A), la tierra de
  esa tubería sube igual (NEC 250.122(B)).
- **Acometida**: ya estaba incluida. El cuadro de balanceo dimensiona el alimentador (corriente de la barra más
  cargada × factor de demanda × 1.25, columna de 75 °C con factor de temperatura) y los materiales cuentan sus
  metros: fases + neutro + tierra × el *largo de acometida* del panel de presupuesto (12 m por defecto).
- **Efecto en los ejemplos** (precios Freund del catálogo): Casa 7×13: +118 m de #10 y −118 m de #14;
  materiales $1,764.95 → $1,858.20 y cotización $2,954.79 → $3,076.50. Ejemplo oficial de 6 circuitos:
  $1,619.16 → $1,676.24. Las cajas de registro llevan 1 in³ más por cada circuito de luces que llega (#10).
- Hojas de obra por caja, directorio del tablero, cuadro de balanceo y unifilar muestran `#10/#14` en luces y
  `#10/#12` en tomas.

### Versión 3.3: pantalla reorganizada

- **Una sola barra de 5 pasos arriba**: 1 Plano → 2 Elementos → 3 Cajas y tubería → 4 Revisar → 5 Entregar.
  Antes había dos menús numerados del 1 al 5 que no coincidían (pasos a la izquierda y vistas al centro).
  Cada paso muestra solo sus herramientas a la izquierda y solo las vistas que le sirven al centro
  (`src/ui/navegacion.ts`). El panel derecho de datos aparece en los pasos 2 y 3; en Revisar y Entregar
  el centro usa todo el ancho para las tablas.
- **Catálogo por grupos** con íconos grandes (Luces, Tomas, Apagadores, 240 V, Cajas), fichas de dos columnas
  y un buscador que ignora tildes ("lampara" encuentra "Lámpara"). Se quitó la "paleta rápida" que repetía
  los mismos elementos.
- **Menú 🧰 Herramientas**: Copiloto IA, simulación y pantalla completa. La simulación (energizar, fallas,
  multímetro, breakers ON/OFF) queda escondida hasta que se activa ahí; no se borró nada.
- El sistema eléctrico (120/240 V, trifásico…) pasó al Paso 1, junto a las medidas.
- Los "Hilos y rayitas" (antes Paso 4) quedaron dentro de "Cajas y tubería".
- "Entregar" junta todo lo que sale impreso: cotización, hoja de obra por caja, directorio del tablero,
  lista de materiales, cuadro de balanceo y unifilar.

### Versión 3.2: documentos para la obra

- **🏷️ Directorio del tablero** (NEC 408.4): botón en Balanceo y en el Paso 5. Tarjeta para recortar y
  pegar en la puerta del tablero: espacios impares a la izquierda y pares a la derecha como en el tablero,
  cada circuito con para qué es, cajas de donde salen sus salidas, breaker y cable; reservas marcadas.
- **🧰 Hoja de obra por caja**: botón en el Paso 3 y en el Paso 5. Por cada caja de registro: tipo de caja
  según NEC 314.16 (avisa si no caben los conductores), tubería que llega y que sigue, bajadas a salidas y
  apagadores con diámetro, largo y conductores por circuito, empalmes sugeridos con cuántos conductores se
  unen y cuántos conectores llevar (o "corrido" si puede pasar sin cortar), y lista de chequeo.
- Cálculos en `src/core/obra/` con pruebas a mano en `tests/obra.test.ts`.

### Ideas para el trabajo de campo (residencial ahora, industrial después)

- **Lista de compra por etapa** (tubería y cajas primero; cable y aparatos después).
- **Industrial**: motores trifásicos (NEC 430), alimentadores y tableros de distribución.

### Para aprender

- **TypeScript**: abre `src/core/nec/branch.ts`. Las `interface` describen la forma de los datos; si pasas
  un circuito sin `watts`, el editor te avisa antes de ejecutar.
- **Pruebas**: `tests/nec.test.ts`. Cada `it(...)` es un caso de la norma. Ejecuta `npm run test:watch`,
  cambia un valor de `tables.ts` y verás qué prueba falla y por qué.
- **Vite**: `npm run dev` y edita cualquier archivo; el navegador se actualiza solo.
- **Zod**: abre `src/state/schema.ts`. Fíjate que `type Circuit = z.infer<typeof CircuitSchema>`: el tipo
  sale del esquema, así que validación y tipos nunca se contradicen.
- **Pruebas de paridad (golden tests)**: `tests/bom.golden.test.ts` compara contra resultados guardados de la
  versión anterior. Es la técnica para reescribir código sin cambiar su comportamiento: cambia un precio en
  `catalog.ts`, corre `npm test` y verás exactamente qué partidas se movieron.
- **Snapshots**: la última prueba de cada escenario guarda el BOM completo en `tests/__snapshots__/`. Si un
  cambio mueve una cantidad, Vitest muestra la diferencia; si el cambio es intencional, `npx vitest -u` la acepta.
- **Cálculo a mano como prueba**: `tests/bom.metraje.test.ts` arma un plano mínimo (tablero, una caja, una
  luminaria y un apagador) y verifica cada metro con la cuenta escrita en el comentario.
- **Delegación de eventos**: abre `src/ui/events.ts` y luego busca `data-action="setTool"` en `index.html`.
  Un clic sube por el DOM hasta el elemento con `data-action` más cercano y se ejecuta esa acción. Para crear
  un botón nuevo: escribe `<button data-action="miAccion">` y agrega `miAccion` al `ActionMap` de su vista;
  si te equivocas en el nombre, `tests/ui/actions.test.ts` te lo dice.
- **Prueba de integración**: `tests/app.integration.test.ts` arranca la app entera sin navegador. Para
  comprobar que de verdad detecta errores, agrega `throw new Error('x')` en cualquier acción (por ejemplo
  `toggleMainBreaker` en `src/ui/simulacion.ts`), corre `npm test` y mira cómo lo atrapa; luego quítalo.
