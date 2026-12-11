# ECO TRACK · prototipo móvil

App única y modular (Expo / React Native). Pensada para el día a día: caminar, correr, bici, senderismo o pasear al perro, y limpiar como un plus.

## Qué incluye (MVP)
- **Mapa** (pantalla principal): zonas limpias / parciales / pendientes, puntos contaminados y residuos peligrosos, rutas de la comunidad y estadísticas colectivas (áreas limpias, pendientes, participantes). Al tocar una zona se ve su **historial de intervenciones** y se puede «Continuar el trabajo aquí». Mantener pulsado el mapa abre un reporte en ese punto.
- Botones de mapa: **Mapa / Satélite / Relieve** (Híbrido en iPhone) y **3D** (vista inclinada con edificios).
- **Actividad**: ruta **circular** (avisa al cerrar el círculo) o **lineal** (con destino opcional marcado en el mapa); GPS en tiempo real, distancia, tiempo y desnivel. El botón **«Estoy limpiando»** registra la superficie limpiada **aparte** de la ruta recorrida (o se puede dibujar a mano al terminar). Residuos por tipo y kg, fotos antes/después y nota para quien llegue después. Incluye **Modo demo** para enseñarla sin moverse.
- **Rutas**: historial con ruta (azul) y superficie limpiada (verde) por separado.
- **Reportar**: punto sucio o limpieza puntual con fotos, clasificación, cantidades y aviso de peligrosos.
- **Social**: actividad de quien sigues, retos colectivos, grupos de limpieza.
- **Perfil**: estadísticas personales y colectivas. Insignias marcadas como siguiente fase (ECO REWARDS).

Los datos se guardan en el propio teléfono. Los datos de ejemplo se colocan alrededor de tu ubicación la primera vez.

## Fase 1 (diciembre 2026)
- **Fiabilidad:** los datos nunca se sobrescriben si falla la lectura (se guarda copia si estaban dañados); la actividad en curso se guarda como borrador y se recupera si la app se cierra; filtro de GPS (precisión ≤ 20 m, ruido al estar parado, cortes de más de 30 s o tras una pausa no suman distancia); superficie limitada por el tiempo limpiando; fotos sin EXIF guardadas en la carpeta de la app; el «Modo demo» solo aparece con «Modo presentación» (Perfil) y no cuenta.
- **Zonas vivas:** la superficie de cada zona se guarda en celdas de 3 × 3 m (limpiar el mismo trozo dos veces no suma); las zonas limpias pasan a «parcial» a los 21 días y a «pendiente» a los 45; «Tomo el relevo» continúa la nota de otra persona y se puede dar las gracias.
- **Motivación:** pantalla de logro al guardar (cambio de estado de la zona, racha, insignias nuevas, compartir); objetivo semanal y racha; 8 insignias reales; «Empezar actividad» arranca en un toque con la última configuración.
- **Uso en la calle:** botones de 44–48 px, «Terminar» con pulsación larga, vibración, más contraste, estados de zona con icono y tipo de línea, etiquetas de accesibilidad y guía de bienvenida que explica la ubicación antes de pedirla.
- **Datos:** conteo de objetos por categoría (códigos propios ET-*, pendientes de mapear a LIBERA/OSPAR), peso estimado o con báscula, tipo de entorno, personas, tiempo, residuos peligrosos tipificados con ubicación exacta, nivel de verificación y exportación CSV/GeoJSON.
- **Privacidad y seguridad:** las rutas compartidas ocultan los primeros y últimos 200 m (configurable); guía de seguridad antes de la primera limpieza.
- **Comunidad:** quedadas con zona, día, hora, material y «Voy»; «Pedir ayuda» desde un punto sucio; grupos ligados a una zona con roles (cuido la zona, organizo, material, furgoneta); tu aporte en cada reto.

## Beta Android (Mil Playas, diciembre 2026)
- **GPS en segundo plano:** la ruta se sigue grabando con la pantalla bloqueada o con otra app abierta (servicio de Android con notificación «ECO TRACK está grabando tu ruta»). No pide el permiso «permitir siempre». Si Android cierra la app, el teléfono sigue guardando puntos y, al volver a abrirla, ofrece «Seguir grabando», «Terminar» o «Descartar». El tiempo limpiando se cuenta por reloj, no por temporizador, para que no se pare con la pantalla apagada. En Expo Go no hay segundo plano: la app avisa de que hay que mantenerla abierta.
- **Batería:** precisión «alta» en vez de «navegación» (en Android es la misma precisión GPS, con menos consumo en iPhone).
- **Build:** `.github/workflows/android.yml` compila en GitHub (sin cuenta de Expo) un APK para instalar directamente y un AAB para Google Play. Se lanza con cada push a main y publica una «release» beta-N con el APK y el AAB. Necesita un solo secreto del repositorio, `ANDROID_KEYSTORE_PASSWORD`; la clave de subida (cifrada con esa contraseña) está en `android-signing/`. El número de versión de Android es el número de ejecución.
- **Mapa:** MapLibre con OpenStreetMap (`src/map.js`), sin clave ni cuenta: mapa de OpenFreeMap con edificios 3D, satélite de Esri y relieve de OpenTopoMap. Mantiene la API de react-native-maps que usan las pantallas. El marcador del reporte se mueve tocando el mapa (no se arrastra).
- **Identificador de la app:** `es.ecotrack.app` (no se puede cambiar después de subirla a Google Play).

## Instalar la beta en Android
1. Abre la página de [Releases](../../releases) y descarga el último `ecotrack-beta-N.apk` (o pide a Lola que te lo mande).
2. Ábrelo en el móvil y acepta «Instalar apps de origen desconocido» si Android lo pregunta.
3. Para actualizar, instala el APK nuevo encima: no se pierden los datos.

## Probarla en el móvil
1. Instala **Expo Go** en el teléfono (App Store / Google Play).
2. En el ordenador (con Node.js 20 o superior), dentro de esta carpeta:
   ```
   npm install
   npx expo start
   ```
3. Escanea el código QR con la cámara (iPhone) o con Expo Go (Android). Ordenador y móvil en la misma wifi (si no, `npx expo start --tunnel`).

## Estructura
- `App.js` · barra de pestañas y navegación
- `src/screens/` · Mapa, Actividad, Rutas, Reportar, Social, Perfil
- `src/store.js` · datos, persistencia y lógica de zonas (historial, estado)
- `src/geo.js` · distancias, áreas, estimación de superficie limpiada
- `src/map.web.js` · mapa simplificado solo para la vista previa web

## Siguiente fase
Backend y cuentas compartidas (para que el mapa sea realmente colectivo), verificación de actividades, ECO REWARDS, tiendas colaboradoras, campañas y reciclaje.
