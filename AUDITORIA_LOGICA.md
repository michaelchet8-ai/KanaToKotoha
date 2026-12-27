# Auditoría de Arquitectura y Lógica — KanaToKotoha

> **Enfoque:** Simplicidad, reutilización, extensibilidad y preparación para el futuro CMS (`tools/editor/` `[NO CONFIRMADO: directorio inexistente actualmente en el repositorio]`).  
> **Alcance:** Todo el código fuente en `src/` y los archivos JSON en `public/courses/` (`manifest.json`, `hiragana.json`, `katakana.json`).

---

## 1. Lógica de Reutilización y Acoplamiento

### H-01: Duplicación del bucle de sesión, entrada de romaji, audio y pantalla de cierre entre sesiones
- **Ubicación exacta:**
  - `src/components/LiveSrsSession.tsx` (líneas 1–503; especialmente manejo de `inputRef`, `handleSubmitPractice`, `speakJapanese` y pantalla de completado).
  - `src/components/WordQuizSession.tsx` (líneas 1–436; `handleSubmit`, `handleNext`, `handleRetry` y pantalla de resultados).
  - `src/components/BossReadingSession.tsx` (líneas 1–567; `handleValidateBlock`, `handleToggleFullAudio`, `handleSelectBlock` y pantalla de resultados).
- **Problema detectado:** Los tres componentes de sesión reimplementan de forma independiente: (1) barra superior de sesión (botón salir, barra de progreso, toggle de mute), (2) formulario `<form>` con `<input>` de romaji, auto-focus y tecla `Enter` para avanzar, (3) lógica de reproducción de audio (`isAudioOff` + `speakJapanese` + `playSfx`) y (4) pantalla de resumen/resultado final.
- **Impacto:** Cualquier cambio en la UX de respuesta (ej. soporte para teclado virtual, variantes sin pistas, o nuevos tipos de ejercicio como dictado o JP→ES / ES→JP) obliga a replicar código en 3+ archivos, aumentando el riesgo de regresiones y divergencia visual.
- **Solución propuesta:** Extraer un cascarón ligero de sesión (`SessionShell`: header con progreso, mute y salir + pantalla de resultado genérica) y un componente reutilizable de entrada/validación (`RomajiPromptInput` o `ExerciseInput`), manteniendo cada modo enfocado únicamente en su flujo de estado.
- **Prioridad:** Alta.

### H-02: Acoplamiento rígido de `node.type` en `App.tsx`, `LearningMap.tsx` y `ProgressView.tsx`
- **Ubicación exacta:**
  - `src/App.tsx` (líneas 245–282): cascada `if/else` ternaria sobre `activeNode.type === 'live_srs' | 'word_quiz' | 'boss_blocks'`.
  - `src/components/LearningMap.tsx` (líneas 92–107, 473–526): ramificaciones directas por `node.type` para iconos, etiquetas y posición del cofre.
  - `src/components/ProgressView.tsx` (línea 218): lógica condicional por `node.type`.
- **Problema detectado:** La UI conoce y ramifica explícitamente sobre los 3 tipos actuales de nodo en múltiples capas. Además, `isChestUnlocked` en `src/engine/progressEngine.ts` (líneas 128–136) asume que el cofre se desbloquea al completar todos los nodos que no son `boss_blocks`.
- **Impacto:** Agregar un nuevo tipo de nodo (ej. `dialogue`, `dictation`, `tile_bank`) requiere modificar `App.tsx`, `LearningMap.tsx`, `ProgressView.tsx`, `validator.ts` y `progressEngine.ts`.
- **Solución propuesta:** Centralizar un registro declarativo de tipos de nodo (`NODE_TYPE_META`: etiqueta, icono, componente de sesión, si cuenta como nodo evaluable o jefe) para eliminar `if/else` repetitivos en las vistas.
- **Prioridad:** Alta.

### H-03: Lógica de desbloqueo de audio acoplada a `item.audio` y `node.*Audio` dentro de los componentes
- **Ubicación exacta:**
  - `src/components/LiveSrsSession.tsx` (líneas 68–70, 141–152): combina `isAudioOff(currentItem.audio)` con `node.introAudio === 'on'`, `node.practiceAudio === 'on'` y `node.feedbackAudio === 'on'`.
  - `src/components/WordQuizSession.tsx` (líneas 45, 52–59, 80–84): solo verifica `isAudioOff(currentWord.audio)` al inicio, pero en `handleSubmit` llama `speakJapanese` sin respetar si el audio de feedback está desactivado.
  - `src/components/BossReadingSession.tsx` (líneas 80–81, 108–124): maneja `node.audio` y `block.audio` manualmente.
- **Problema detectado:** Las reglas de cuándo suena el audio (intro, práctica, feedback) están dispersas en los componentes en lugar de estar encapsuladas en `src/utils/audio.ts`, y `WordQuizSession` / `BossReadingSession` no heredan los toggles de `CourseDefaults` (`introAudio`, `practiceAudio`, `feedbackAudio`).
- **Impacto:** Inconsistencias al silenciar audio por fase desde el JSON o el futuro CMS.
- **Solución propuesta:** Crear un helper `shouldPlayPhaseAudio(itemAudio, nodePhaseToggle, muted)` en `src/utils/audio.ts` y hacer que todos los nodos respeten opcionalmente `feedbackAudio` / `practiceAudio` heredados de `CourseDefaults`.
- **Prioridad:** Media.

---

## 2. Sobre-modelado y Simplificación

### H-04: Campos paralelos y tipos de ítems fragmentados (`SrsItem`, `QuizWord`, `BossBlock`)
- **Ubicación exacta:**
  - `src/types/course.ts` (líneas 35–60): define `SrsItem` (`kana`, `romaji`, `row?`, `hint?`, `audio?`), `QuizWord` (`kana`, `romaji`, `meaning`, `audio?`) y `BossBlock` (`kana`, `romaji`, `meaning?`, `endsSentence?`, `audio?`).
  - `src/engine/validator.ts` (líneas 216–568): tres funciones de validación separadas (`validateSrsNode`, `validateWordQuizNode`, `validateBossBlocksNode`) que repiten la validación de `id`, `kana`, `romaji` y `audio`.
- **Problema detectado:** Los tres tipos comparten la misma base (`id`, `kana`, `romaji`, `audio?`, y opcionalmente `meaning?` / `hint?`), pero se modelan como interfaces y validadores totalmente separados.
- **Impacto:** Duplicación en `validator.ts` y dificultad para reciclar tarjetas entre modos (ej. usar una palabra de `word_quiz` en un ejercicio de banco de fichas o dictado).
- **Solución propuesta:** Definir una interfaz base `BaseKanaItem` (`id`, `kana`, `romaji`, `meaning?`, `hint?`, `audio?`, `multimedia?`) y extenderla solo con lo específico (`row?` en SRS, `endsSentence?` en Boss). Unificar la validación de ítems en un helper `validateBaseKanaItem`.
- **Prioridad:** Media.

### H-05: Ausencia del campo unificado `"multimedia"` en tipos, validador y JSONs actuales
- **Ubicación exacta:**
  - `src/types/course.ts` (líneas 35–116): solo existe `imageUrl?: string` en `MilestoneChest`, `mascotUrl?: string` y `bossMascotUrl?: string` en `CourseModuleRaw`.
  - `public/courses/hiragana.json` y `public/courses/katakana.json`: no contienen ningún campo `"multimedia"`.
- **Problema detectado:** El contrato unificado `"multimedia"` (para imágenes, GIFs y videos) aún no existe en `course.ts` ni en `validator.ts`. Si se agrega de forma ad-hoc por tipo de nodo, se repetirá el problema de campos paralelos (`imageUrl`, `gifUrl`, `videoUrl`).
- **Impacto:** Bloquea la incorporación uniforme de recursos visuales en tarjetas, pistas o cofres desde el CMS.
- **Solución propuesta:** Añadir `multimedia?: { type: 'image' | 'gif' | 'video'; url: string; alt?: string }` (o `string | MultimediaRef`) en `BaseKanaItem` y en los nodos/cofres, validando su ruta con `resolveAppUrl`.
- **Prioridad:** Media.

### H-06: `RomajiMatchMode` sobredimensionado para un único modo soportado
- **Ubicación exacta:**
  - `src/types/course.ts` (línea 5): `export type RomajiMatchMode = 'exact_lowercase_trimmed';`
  - `src/engine/romaji.ts` (líneas 11–16): `isExactRomajiMatch` recibe `_mode: RomajiMatchMode` y lo ignora.
- **Problema detectado:** Se propaga `matchMode` por `CourseDefaults`, `App.tsx` y los 3 componentes de sesión, aunque solo existe un modo y el parámetro ni siquiera se usa.
- **Impacto:** Ruido en props y contratos sin beneficio actual.
- **Solución propuesta:** Mantener `romajiMatchMode` en `manifest.json` si se planea ampliar en el futuro, o simplificar la firma de `isExactRomajiMatch(input, expected)` hasta que exista un segundo modo real.
- **Prioridad:** Baja.

---

## 3. Combinabilidad de Lecciones (Estímulo, Entrada y Validación)

### H-07: Estímulo, interacción y validación fusionados dentro de cada componente de sesión
- **Ubicación exacta:**
  - `src/components/LiveSrsSession.tsx` (líneas 120–155): asume que el estímulo es `kana` (+ `hint` + `audio`), la entrada es texto `romaji`, y la validación es `evaluateSrsAnswer`.
  - `src/components/WordQuizSession.tsx` (líneas 68–86): asume estímulo `kana` + `meaning` opcional, entrada `romaji`, validación `evaluateQuizAnswer`.
  - `src/components/BossReadingSession.tsx` (líneas 126–155): asume bloques secuenciales de `kana` con entrada `romaji`.
- **Problema detectado:** No hay separación entre:
  1. **Estímulo** (qué se muestra/suena: kana, significado ES, audio puro para dictado, o diálogo).
  2. **Interacción/Entrada** (qué hace el usuario: escribir romaji, elegir de banco de fichas JP→ES o ES→JP, o completar sin pistas).
  3. **Validación** (cómo se evalúa: coincidencia exacta de romaji, comparación de tokens/fichas, etc.).
- **Impacto:** Imposibilita combinar mecánicas (ej. un `word_quiz` donde el estímulo sea solo audio —dictado— o significado en español —ES→JP— con banco de fichas) sin crear un componente nuevo desde cero.
- **Solución propuesta:** Introducir en el contrato de ejercicio/tarjeta propiedades opcionales de presentación (`promptMode?: 'kana' | 'meaning' | 'audio'`, `inputMode?: 'romaji' | 'tile_bank'`, `showHint?: boolean`) y desacoplar los motores (`srsEngine`, `quizEngine`, `bossEngine`) de `isExactRomajiMatch` permitiendo pasar un evaluador/normalizador según `inputMode`.
- **Prioridad:** Alta.

---

## 4. Riesgos en JSON y Persistencia (`localStorage` y `manifest.json`)

### H-08: Dependencia del orden de módulos en `manifest.json` para desbloqueo y validación acumulativa de kana
- **Ubicación exacta:**
  - `src/engine/loader.ts` (líneas 67–87): `cumulativeKana` se construye recorriendo `manifest.modules` en orden estricto; `validateModule` rechaza palabras en `word_quiz` o `boss_blocks` si usan kana que no haya aparecido en un `live_srs` anterior.
  - `src/engine/progressEngine.ts` (líneas 84–91): `isModuleUnlocked` desbloquea el módulo `idx` solo si `course.modules[idx - 1]` está completado.
  - `src/engine/progressEngine.ts` (líneas 93–126): `getNodeAccessStatus` desbloquea `nodeIdx` solo si `mod.nodes[nodeIdx - 1]` está completado.
- **Problema detectado:** Aunque `UserProgressV2` indexa el progreso por `moduleId`, `nodeId` e `itemId` (lo cual es correcto y seguro frente a reordenamientos), **el desbloqueo de progresión y la validación del curso dependen estrictamente del orden de los arrays** `manifest.modules` y `mod.nodes`.
- **Impacto:** Si en el futuro CMS (`tools/editor/`) se reordena un módulo o un nodo, un usuario con progreso guardado en `localStorage` puede quedar con nodos bloqueados delante de nodos ya completados, o la validación de `cumulativeKana` puede fallar al cargar el curso.
- **Solución propuesta:** Documentar esta regla como invariante del CMS (o permitir `unlockAfter?: string[]` por ID en el futuro) y asegurar que `tools/editor/` `[NO CONFIRMADO]` ejecute la misma lógica de `validateModule` antes de guardar.
- **Prioridad:** Alta.

### H-09: `localStorage` sin migración ni limpieza de IDs huérfanos
- **Ubicación exacta:**
  - `src/engine/progressEngine.ts` (líneas 24–42): `loadProgressV2` descarta cualquier dato si `schemaVersion !== 2`.
- **Problema detectado:** Si se cambia el `id` de un nodo o ítem en los JSON, el progreso antiguo queda huérfano en `localStorage` (no rompe la app, pero el usuario pierde el avance de ese nodo/ítem). Además, no hay migración si se pasa a `schemaVersion: 3`.
- **Impacto:** Riesgo de pérdida silenciosa de progreso al editar IDs desde el CMS.
- **Solución propuesta:** Mantener la regla estricta de **IDs inmutables** una vez publicados en `hiragana.json` / `katakana.json`, y añadir una función de migración `migrateProgress` en `progressEngine.ts` cuando cambie `schemaVersion`.
- **Prioridad:** Media.

### H-10: Rutas relativas en `manifest.json` y assets frente a `resolveAppUrl`
- **Ubicación exacta:**
  - `public/courses/manifest.json` (líneas 16, 20): `"path": "/courses/hiragana.json"`.
  - `src/utils/paths.ts` (líneas 7–23): `resolveAppUrl` limpia `./` y `/` iniciales y antepone `import.meta.env.BASE_URL`.
- **Problema detectado:** `resolveAppUrl` está bien implementado para GitHub Pages/subrutas, pero cualquier ruta nueva (como `"multimedia"` o `audio`) que no pase por `resolveAppUrl` fallará en despliegues con `BASE_URL !== '/'`.
- **Impacto:** Enlaces rotos de imágenes/audio/JSON en producción si el CMS guarda rutas sin pasarlas por `resolveAppUrl` en el cliente.
- **Solución propuesta:** Exigir que todo recurso local en JSON use rutas relativas limpias (ej. `courses/hiragana.json`, `assets/...`) y centralizar su resolución exclusivamente en `resolveAppUrl`.
- **Prioridad:** Baja.

---

## Resumen Ejecutivo

### Top 5 Refactorizaciones de Mayor Retorno
1. **Extraer `SessionShell` y `RomajiPromptInput`** (H-01): Elimina la mayor fuente de código duplicado entre `LiveSrsSession`, `WordQuizSession` y `BossReadingSession`.
2. **Desacoplar Estímulo / Entrada / Validación** (H-07): Habilita dictado, JP→ES, ES→JP y banco de fichas sin duplicar motores ni componentes.
3. **Registro declarativo `NODE_TYPE_META`** (H-02): Elimina `if/else` por `node.type` en `App.tsx`, `LearningMap.tsx` y `ProgressView.tsx`.
4. **Unificar `BaseKanaItem` + campo `"multimedia"`** (H-04, H-05): Simplifica `course.ts` y `validator.ts`, y prepara el terreno para imágenes/GIFs/videos.
5. **Centralizar reglas de audio por fase** (H-03): Evita inconsistencias de `introAudio`/`practiceAudio`/`feedbackAudio` entre nodos.

### Contratos Mínimos Recomendados (antes de tocar el CMS)
- **Progreso e IDs:**
  - Todo módulo, nodo e ítem/tarjeta debe tener un `id` único, estable e inmutable una vez publicado.
  - `UserProgressV2` indexa estrictamente por `moduleId -> nodeId -> itemId` (nunca por índice de array).
- **Audio y Pistas:**
  - `audio?: string` acepta `"on"`, `"off"` o ruta local/URL; si se omite, hereda el toggle de fase del nodo/curso (`introAudio`, `practiceAudio`, `feedbackAudio`).
  - `hint?: string` es opcional; la UI debe soportar `showHint?: boolean` para variantes sin pistas.
- **Campo `"multimedia"` unificado:**
  - `multimedia?: { type: 'image' | 'gif' | 'video'; url: string; alt?: string }` (resuelto siempre con `resolveAppUrl`).
- **Validación:**
  - El futuro editor en `tools/editor/` `[NO CONFIRMADO]` debe validar contra las mismas reglas de `src/engine/validator.ts` (especialmente unicidad de IDs y `cumulativeKana` según el orden de `manifest.json`).
