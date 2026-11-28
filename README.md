# Crypto Opportunity Radar

Radar personal para descubrir, investigar, comparar y vigilar proyectos de **DePIN, minería y cómputo** en los que se puede participar con recursos propios (ancho de banda, GPU, CPU, almacenamiento, nodos, testnets y programas de puntos), con prioridad en PCs con **Windows**.

- **24 fichas verificadas a mano**, cada dato clave con su fuente oficial y fecha de consulta.
- **Descubrimiento automático** semanal (completo) y diario (ligero) desde CoinGecko, GitHub, prensa cripto y los blogs oficiales.
- **Puntuación 0–100** transparente, con confianza, desglose, fortalezas, debilidades y riesgos.
- **Compatibilidad con tu PC**, **calculadora** de costos y recompensas, **watchlist**, **alertas**.
- Funciona sin Claude ni ningún servicio de pago. Es una web estática que GitHub Actions mantiene al día.

> La puntuación mide transparencia, claridad y facilidad de participación. **No predice ganancias** y no es asesoramiento financiero.

---

## 1. Inicio rápido (en tu PC)

Requisitos: [Node.js](https://nodejs.org) 20 o superior.

```powershell
npm install
npm run dev
```

Abre http://localhost:5180. En modo desarrollo, **Configuración → Actualizar ahora** lanza la recopilación desde la interfaz.

Versión optimizada, también con el botón de actualizar:

```powershell
npm run build
npm start
```

Abre http://127.0.0.1:4317.

| Comando | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo (puerto 5180) con API local de recopilación |
| `npm run build` | Comprueba tipos y genera `dist/` |
| `npm start` | Sirve `dist/` en 127.0.0.1:4317 con la API local |
| `npm run collect` | Ejecuta la recopilación completa (3–7 min) |
| `npm run validate` | Valida `data/projects.json` |
| `npm test` | Pruebas unitarias |

Recopilación parcial, por ejemplo solo prensa y blogs:

```powershell
node scripts/collect.mjs --only=news,official-feeds
```

Pasos disponibles: `sites`, `github-repos`, `watch`, `official-feeds`, `coingecko-tracked`, `coingecko-token-search`, `coingecko-categories`, `github-search`, `news`.

## 2. Publicar en GitHub Pages (actualización automática)

1. Crea un repositorio en GitHub y sube esta carpeta.
2. En el repositorio, ve a **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Ve a **Settings → Actions → General → Workflow permissions** y elige **Read and write permissions**, para que el flujo pueda guardar los datos nuevos.
4. Ve a la pestaña **Actions** y ejecuta **Radar — recopilación y despliegue → Run workflow** la primera vez.

El flujo `.github/workflows/radar.yml`:

- **Lunes 06:17 UTC:** recopilación completa.
- **Resto de días 07:41 UTC:** recopilación ligera (prensa, blogs oficiales, búsqueda en GitHub y sitios oficiales).
- **Manual:** botón *Run workflow*, o el botón de la app en Configuración, que abre esa página.
- **Al hacer push a `main`:** vuelve a construir y publicar sin recopilar.
- Antes de recopilar, valida los datos curados y ejecuta las pruebas. Si fallan, no se publica nada.
- Si una fuente falla, las demás siguen y el error queda en el historial (Configuración → Historial). Si fallan todas, se conservan los datos anteriores.
- **Solo hace commit si los datos cambiaron.** El historial de ejecuciones forma parte de los datos, así que normalmente hay un commit pequeño por ejecución.

## 3. Claves de API (todas opcionales)

Las claves **solo** se configuran como variables de entorno o como secretos del repositorio (**Settings → Secrets and variables → Actions**). Nunca van en el código ni en el navegador.

| Variable | Para qué | Sin ella |
|---|---|---|
| `GITHUB_TOKEN` | Más cuota en la API de GitHub. En Actions se inyecta sola. | En local: 60 consultas/hora, que es suficiente |
| `COINGECKO_API_KEY` | Clave *Demo* gratuita de CoinGecko, con más margen de cuota | Funciona con la API pública, más lenta |
| `COINGECKO_PRO=1` | Usar la API Pro si tu clave es de pago | — |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Resumen de novedades por Telegram en cada ejecución | Solo hay alertas dentro de la app |
| `TELEGRAM_ALERT_TYPES` | Tipos de alerta que se envían por Telegram, separados por comas (por ejemplo `token-launch,testnet-open,suspicious`). En GitHub: *Settings → Secrets and variables → Actions → Variables*. Vacío = todos menos prensa | Se envían todos |

En local, define las variables en la terminal antes de recopilar:

```powershell
$env:COINGECKO_API_KEY = "tu-clave"; npm run collect
```

**Telegram:** crea un bot con @BotFather, que te da el token. Escríbele un mensaje y obtén tu `chat_id` en `https://api.telegram.org/bot<TOKEN>/getUpdates`. Guarda ambos valores como secretos.

**Correo:** GitHub avisa por correo cuando una ejecución falla (según tu configuración de notificaciones). Para recibir los resúmenes de novedades, usa Telegram.

## 4. Cómo funciona el descubrimiento

| Fuente | Qué detecta |
|---|---|
| Sitios oficiales | Si responden, redirecciones a otro dominio, dominios aparcados, caídas repetidas |
| Repositorios de GitHub | Último commit, repositorios archivados, proyectos sin actividad |
| Páginas vigiladas (requisitos, condiciones) | Cambios en el contenido (hash del texto normalizado) |
| Blogs oficiales (RSS/Atom, autodetectados) | Nuevas campañas, testnets, recompensas, tokens, cierres |
| CoinGecko (proyectos seguidos) | Precio, y si la ficha del token enlaza al dominio oficial (detecta tokens falsos) |
| CoinGecko (búsqueda) | Token lanzado de un proyecto que aún no tenía token |
| CoinGecko (categoría DePIN) | Tokens nuevos en la categoría, comparados con una línea base |
| DefiLlama (categorías DePIN, IA descentralizada y pools de minería) | Protocolos nuevos **aunque no tengan token en CoinGecko**. DePINscan no ofrece API pública gratuita, por eso no se usa |
| GitHub (búsqueda) | Repositorios nuevos de nodos, provers y workers. Excluye bots de farmeo |
| Prensa (The Block, Cointelegraph, CoinDesk, Decrypt, Google News) | Titulares sobre testnets, nodos y redes DePIN |

Cada novedad se clasifica como proyecto nuevo, nueva campaña, testnet abierta, inicio de recompensas, token lanzado, cierre, cambio de requisitos, cambio de puntos, incidente de seguridad, sitio caído o proyecto sin actualizaciones.

- Las detectadas por reglas o por prensa aparecen como **«sin verificar»**.
- Cada evento tiene un identificador estable, así que no se duplica entre ejecuciones.

**Antes/después:** cada alerta guarda qué cambió (valor anterior y nuevo, cuando se conoce: dominio, estado del sitio, repositorio, token…). Si una página vigilada vuelve a cambiar en menos de 3 días no se repite el aviso. En la app puedes silenciar tipos de alerta (Alertas → Tipos de alerta); para Telegram, usa `data/sources.json → telegram.types` o `TELEGRAM_ALERT_TYPES`.

Los enlaces descubiertos reciben avisos de dominio (redes sociales, dominios desechables, gancho de phishing, IP). **Nada se descarga ni se ejecuta.**

Los **candidatos** (proyectos nuevos que no tienen ficha) aparecen en **Nuevos descubrimientos**. No se convierten en fichas automáticamente: una ficha exige revisar fuentes oficiales. Así se evita inventar datos.

## 4b. Clasificación, filtros y calculadora

- **Fase** (derivada de los estados de la ficha): confirmado y activo · en testnet · fase de puntos · anunciado · inactivo o cerrado · información insuficiente.
- **Tipo de recompensa**: ingresos verificables (pagos con tarifas o datos publicados) · tokens · solo puntos · airdrop potencial · sin información.
- **Categorías**: ancho de banda, GPU, CPU, IA y datos, almacenamiento, nodos, testnets y puntos, **minería**, otras. Puntos y airdrops se filtran por *tipo de recompensa*.
- **Filtros**: categoría, estado, fase, tipo de recompensa, inversión inicial, GPU, confianza, compatibilidad con tu PC, Windows, fecha de descubrimiento.
- **Calculadora** (casos A–D): electricidad en **RD$/kWh o USD/kWh**, con la tasa RD$/USD que escribes tú (la app no inventa tipos de cambio), inversión inicial, comisiones, costo y número de retiros, y periodo de recuperación solo cuando hay recompensa con valor monetario. Los puntos y airdrops nunca se convierten en dinero.
- **Perfil de PC**: sistema, CPU, RAM, GPU, VRAM, disco, tipo de conexión, velocidad y % de ancho de banda a compartir, consumo adicional.
- **Puntuación**: la calidad (transparencia, actividad, facilidad…) está separada de la rentabilidad y del encaje con tu PC; en cada ficha ves el desglose, las evidencias y por qué sube o baja.

## 5. Datos y estructura

```
data/projects.json      Fichas curadas (fuente de verdad, editadas a mano y con fuentes)
data/sources.json       Configuración del recolector: feeds, consultas, umbrales
public/data/*.json      Generado por el recolector: señales, candidatos, eventos, historial
scripts/collect.mjs     Recolector (Node, sin dependencias)
scripts/lib/            Utilidades, detección de eventos y validación
src/lib/                Puntuación, compatibilidad, calculadora, almacenamiento local
src/pages/              Páginas de la interfaz
tests/                  Pruebas (vitest)
```

- Los datos de origen (`data/`) están separados de las señales automáticas (`public/data/`) y de las evaluaciones, que se calculan en el navegador.
- Los identificadores de proyecto son estables y únicos. El validador impide duplicados, estados o categorías desconocidas, y referencias a fuentes que no existen.

## 6. Añadir o actualizar un proyecto

1. Copia una ficha parecida en `data/projects.json` y cambia el `id` (minúsculas y guiones).
2. Añade las fuentes en `sources` con su `consulted` (AAAA-MM-DD) y cítalas en cada bloque con `src: ["s1", ...]`.
3. Lo que no esté en una fuente pública va como `null`. La app lo muestra como «No hay información pública suficiente».
4. Rellena `monitor`:
   - `watch`: páginas de requisitos que quieres vigilar
   - `githubRepo`
   - `newsKeywords`: nombres y ticker, para la prensa
   - `officialDomains`
5. Ejecuta `npm run validate` y `npm test`.

Si revisaste un proyecto y no cumple, añádelo a `excluded` con el motivo y la fuente. Aparecerá en *Nuevos descubrimientos → Revisados y descartados*.

## 7. Añadir fuentes de descubrimiento

En `data/sources.json`:

- `news.feeds`: añade `{ "name": "...", "url": "https://.../rss" }`. Admite RSS y Atom, incluidas búsquedas de Google News.
- `github.queries`: consultas de búsqueda de repositorios. `excludePattern` filtra bots y scripts de farmeo.
- `coingecko.categories`: categorías de CoinGecko a vigilar.
- `officialFeeds.overrides`: `{ "id-proyecto": "https://.../feed.xml" }` si el blog oficial no anuncia su feed.
- `thresholds`: días sin actividad para marcar un proyecto como inactivo, retención de candidatos, etc.

## 8. Respaldos

- La watchlist, las notas, los datos de tu PC y las alertas leídas se guardan **solo en tu navegador** (localStorage).
- **Configuración → Exportar respaldo** descarga un JSON. **Importar respaldo** lo restaura.
- Al importar se descarta cualquier campo con aspecto de credencial (seed, mnemonic, private key, password).
- Los datos del radar ya quedan versionados en git (`public/data/`). Para volver atrás, restaura una versión anterior de esos archivos.

## 9. Seguridad

La aplicación **nunca**:

- pide frases semilla, claves privadas ni contraseñas;
- guarda credenciales de wallets;
- se conecta a wallets ni firma transacciones;
- instala programas, ejecuta nodos o scripts de terceros, ni descarga archivos automáticamente.

Solo enlaza a sitios y descargas oficiales.

La API local (`/api/collect`) tiene estas restricciones:

- solo existe cuando la app corre en tu PC;
- solo acepta `POST` desde un origen local y con cabecera propia;
- solo puede ejecutar `scripts/collect.mjs`.

La detección del equipo en *Compatibilidad con mi PC* es opcional, requiere marcar la autorización y solo lee lo que el navegador ya expone.

## 10. Limitaciones

- **No hay datos inventados.** Si un proyecto no publica algo (requisitos, tarifas, consumo), la app lo indica en lugar de estimarlo.
- **Pocas tarifas publicadas.** Ningún proyecto publica cuánto ganará un equipo concreto. La calculadora necesita tus cifras reales o tarifas oficiales, y los puntos o airdrops nunca se convierten a dinero.
- **Feeds de prensa cortos.** Solo cubren los últimos días; por eso hay una ejecución ligera diaria y búsquedas de Google News de 14 días.
- **Clasificación aproximada.** La clasificación de titulares es heurística. Confirma siempre en la fuente oficial.
- **Sitios que bloquean bots.** Algunos sitios rechazan peticiones automáticas (403/429). Se marcan como «bloquea revisiones», no como caídos.
- **Detección del navegador limitada.** No puede leer la RAM real (máx. 8 GB), la VRAM, el disco ni la velocidad de internet.
- **Fichas que envejecen.** Las fichas curadas reflejan la fecha de revisión. La app baja la confianza de las fichas con más de 90 días y avisa cuando las páginas vigiladas cambian.
