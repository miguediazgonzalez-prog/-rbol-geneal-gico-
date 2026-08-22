# Árbol Genealógico

App web (SPA) para construir, consultar y compartir un árbol genealógico familiar,
con fotos, vídeos y cálculo automático de parentesco.

## Stack

- **Vue 3 + TypeScript + Vite**
- **IndexedDB** vía [Dexie.js](https://dexie.org/) como persistencia local (sin servidor)
- **Pinia** para el estado global
- **Vue Router** para la navegación
- **JSZip** para exportar/importar la familia como archivo `.zip`
- **Web Speech API** para la reproducción del nombre (TTS), sin depender de servicios externos

No usa Capacitor/Ionic: es una SPA web pura, pensada para funcionar tanto en
escritorio como en el navegador del móvil (incluida la subida de fotos desde
la cámara vía `<input type="file" capture>`).

## Ejecutar en local

```bash
npm install
npm run dev
```

## Compilar para producción

```bash
npm run build
```

Genera la carpeta `dist/` con la SPA compilada.

## Desplegar en Render.com

El repo incluye `render.yaml` (Static Site) y `public/_redirects` para que
las rutas de Vue Router funcionen al recargar o enlazar directamente
(`/arbol`, `/personas/:id`, etc.):

1. Sube el repo a GitHub/GitLab.
2. En Render: **New → Static Site**, conecta el repo.
3. Build command: `npm install && npm run build`
4. Publish directory: `dist`
5. Si usas `render.yaml`, Render detecta la configuración automáticamente (Blueprint).

## Estructura

```
src/
  types/models.ts               Person, Relationship, Media
  db/db.ts                       Esquema Dexie (IndexedDB)
  engine/RelationshipEngine.ts   Cálculo de parentesco + camino familiar
  stores/family.ts               Estado global (Pinia) + CRUD
  router/                        Rutas
  views/                          Inicio, Árbol, Personas, Ficha de persona, Ajustes
  components/FichaModal.vue      Ficha multimedia a pantalla completa (TTS, timer 60s)
```

## Decisiones y desviaciones respecto al documento de especificaciones original

- **Sin Capacitor/Ionic**: sustituido por una SPA web pura desplegable en Render.
- **SQLite → IndexedDB (Dexie)**: los ficheros multimedia se guardan como `Blob`
  directamente en IndexedDB.
- **Campo `sex` añadido a `Person`** (no estaba en el documento original): es
  necesario para generar correctamente los términos de parentesco en español
  (hijo/hija, tío/tía, abuelo/abuela...). Es opcional (`'X'` = sin especificar),
  en cuyo caso se muestra la forma dual ("tío/a").
- **Parentescos políticos (suegro, cuñado, yerno...)**: el motor calcula bien
  todo el parentesco de sangre y los cónyuges directos; los parentescos
  políticos indirectos se muestran con una etiqueta genérica más el camino
  familiar completo. El etiquetado fino queda para una versión futura, tal
  como el propio documento marca "relaciones familiares complejas" como
  trabajo futuro.
