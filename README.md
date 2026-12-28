# Último farol ♠

Un juego de cartas multijugador en español sobre faroles, acusaciones y ruleta rusa. Crea una mesa, comparte el código de seis caracteres y juega con 1–3 amigos desde el navegador. También incluye una mesa de práctica contra tres bots.

## Requisitos

- Node.js 18 o posterior y npm.
- Navegador moderno. Para multijugador, cada jugador abre la misma URL del servidor.

## Instalar y ejecutar

```bash
npm install
npm start
```

Abre **http://localhost:3000**. Para probar varias personas en el mismo ordenador, abre esa dirección en varias ventanas/perfiles del navegador (o en otros dispositivos de la misma red usando la IP local del equipo que ejecuta el servidor).

### Jugar con amigos por Internet

Despliega este proyecto en un host Node que permita conexiones WebSocket (por ejemplo, Render, Fly.io o un VPS), configura `PORT` si el proveedor lo requiere y comparte la URL pública. Las salas viven en memoria: el proceso del servidor debe permanecer activo; reiniciarlo cierra las partidas en curso. En producción, usa HTTPS/WSS.

## Cómo se juega

1. Una persona crea una sala y comparte su código. El anfitrión reparte cuando haya al menos dos jugadores.
2. Cada mano anuncia Rey, Reina o As. En tu turno selecciona entre 1 y 3 cartas y juégalas boca abajo declarando implícitamente que coinciden con el objetivo. Los comodines cuentan como cualquier objetivo.
3. El siguiente jugador puede jugar o gritar **¡MENTIROSO!**. Se revelan las cartas de la última jugada: si eran correctas, pierde quien acusó; si había un farol, pierde quien lo hizo.
4. El jugador que pierde aprieta el gatillo. El tambor tiene seis recámaras y una bala; una cámara avanza en cada disparo. Si suena, queda eliminado; si hace clic, sobrevive. La partida termina cuando queda una sola persona.
5. Usa las reacciones rápidas (farol, sospecha y risa) para hablar sin sacar el móvil de la mesa.

## Controles

- Toca o haz clic en tus cartas para seleccionar hasta tres; **Jugar cartas** las baja boca abajo.
- **¡MENTIROSO!** aparece durante tu turno si hay una jugada rival que todavía no se ha desafiado.
- Solo la persona a la que le toca la ruleta puede girar el tambor.
- La mano es privada: el servidor envía a cada navegador únicamente sus propias cartas. Los demás ven el número de cartas y las jugadas permanecen ocultas hasta una acusación.

## Stack y arquitectura

- **Cliente:** HTML, CSS y JavaScript vanilla, con diseño adaptable a móvil.
- **Servidor:** Node.js + Express + Socket.IO. Socket.IO transporta turnos, sala, reacciones y eventos en tiempo real.
- **Estado autoritativo:** `server.js` valida turnos/cartas, gestiona salas en memoria, revela faroles y resuelve eliminaciones. Los bots de práctica ejecutan turnos sencillos en el servidor.

## Prueba rápida

1. Arranca el servidor (`npm start`) y abre la URL en dos ventanas.
2. En la primera, crea mesa; copia el código y en la segunda, únete con él.
3. Pulsa **Repartir y empezar**, juega cartas desde cada ventana y prueba una acusación.
4. En otra pestaña, usa **Practicar contra la casa** para una partida de cuatro plazas contra bots.
5. Health check: visita `http://localhost:3000/health`; debe devolver `{"ok":true}`.

## Archivos principales

- `server.js` — reglas, salas Socket.IO y bots.
- `public/index.html` — pantallas de entrada, sala de espera y mesa.
- `public/style.css` — ambientación y diseño responsive.
- `public/app.js` — controles del navegador y sincronización.
