🧰 Loot Counter — Contador de cofres de Fortnite

Contador de cofres de Fortnite por voz, en español (es-PE).

Funciona como una aplicación web ligera: cuenta la partida actual, mantiene el total del día, permite cumplir una meta de 500 cofres y conserva el historial sin backend ni base de datos.

✨ Características principales
Sin frameworks ni dependencias: HTML5, CSS3 y JavaScript clásico.
Sin servidor obligatorio: puedes abrir index.html directamente.
Datos locales: todo se guarda en LocalStorage de tu navegador.
Voz y controles manuales: si el micrófono falla, los botones siguen funcionando.
🚀 Inicio rápido
Opción 1: abrir directamente

Haz doble clic en index.html.

La aplicación funciona, pero algunos navegadores restringen el acceso al micrófono cuando se utiliza file://.

Si el micrófono no arranca, utiliza la opción 2.

Opción 2: servidor local (recomendado para voz)

Desde la carpeta del proyecto, ejecuta:

bash
# Python 3
python -m http.server 8000

# O con Node.js
npx serve .


Abre en Chrome o Edge:

text
http://localhost:8000

Importante: el micrófono necesita un contexto seguro: https:// o http://localhost. En otros hosts HTTP, el navegador puede bloquearlo.
🎮 Cómo se usa
Pulsa Micrófono y acepta el permiso.
Di «Agarré 3» cada vez que abras cofres.
Di «Reinicio» al terminar una partida. Se guarda la partida (si tiene cofres) y se empieza otra sin perder el total del día.
Consulta mediante voz:
«¿Cuántos voy?»
«¿Cuántos cofres llevo hoy?»
«¿Cuántas partidas llevo?»
Al llegar a la meta, la tarjeta de progreso se completa.

Puedes cambiar la meta desde Configuración → Objetivo diario.

🎤 Activación del micrófono

El micrófono no se inicia automáticamente al cargar la aplicación.

Chrome y otros navegadores exigen un gesto del usuario para iniciar el reconocimiento de voz. Por eso, el primer paso siempre es pulsar el botón del micrófono.

Si el permiso está bloqueado, la aplicación lo recuerda y no insiste hasta que lo actives manualmente.

🔧 Micrófono y diagnóstico

En Configuración → Micrófono puedes:

Ver el diagnóstico del navegador:
Contexto seguro.
Disponibilidad de la API de voz.
Número de entradas detectadas.
Estado del permiso.
Pulsar Permitir / actualizar lista para conceder acceso y enumerar los micrófonos con sus nombres.
Elegir un dispositivo de entrada y pulsar Probar micrófono.
Comprobar el nivel de sonido en tiempo real mediante una barra visual.
Detener la prueba manualmente o esperar a que finalice automáticamente a los 15 segundos.
Abrir la prueba directamente desde el panel mediante Probar micrófono.

Importante sobre los dispositivos de entrada:

El selector sirve para comprobar qué micrófono funciona.

El reconocimiento de Chrome utiliza el micrófono predeterminado del sistema/navegador. Si quieres utilizar otro dispositivo, selecciónalo también como predeterminado en:

Windows → Sonido → Entrada.
Chrome → Configuración de micrófono.

Si el reconocimiento no arranca en 15 segundos, la aplicación corta la espera y muestra «La voz no inició» con un detalle, en lugar de quedarse indefinidamente en «Activando».

Pulsa el micrófono para reintentar.

🗣️ Comandos de voz

La aplicación reconoce diferentes comandos en español.

Acción	Ejemplos que entiende
Sumar cofres	«Agarré 3», «Agarré 5», «Sumar 10», «Sumale 25», «Añadí veinticinco», «Abrí 7 cofres», «Conseguí 8», «Voy a agarrar 4»
Sumar solo con el número	«1», «2», «4», «6», «tres», «diez», «dos cofres»
Restar cofres	«Elimina 1», «Elimina 5», «Quítame dos», «Réstale 4», «Resta 2», «Menos 3»
Partida actual	«¿Cuántos voy?», «¿Cómo voy?», «¿Cuántos cofres llevo en la partida?», «¿Cuántos cofres tengo en esta partida?»
Total de hoy	«¿Cuántos cofres llevo hoy?», «¿Cuánto llevo?», «Total del día», «Cofres de hoy»
Partidas de hoy	«¿Cuántas partidas llevo?», «¿Cuántas partidas?», «Partidas jugadas», «Número de partidas»
Finalizar partida	«Reinicio», «Reiniciar», «Nueva partida», «Siguiente ronda», «Termina la partida», «Fin de partida», «Empezar de cero»
Deshacer	«Deshacer», «Deshaz el último», «Revierte eso», «Anula eso»
Nuevo día	«Nuevo día», «Reiniciar el día», «Reset diario», «Borra las estadísticas»
🔢 Reconocimiento de números

Los números se aceptan en cifras o en palabras, del 1 al 9999.

Ejemplos:

3
«tres»
«veinticinco»
«treinta y cinco»
«ciento veinte»

Si dices solo el número (o el número seguido de «cofre/cofres»), se suma esa cantidad:

«1» suma 1.
«4» suma 4.
«seis» suma 6.
«dos cofres» suma 2.

Las frases cotidianas como «hola», «buenos días», «hoy llevo 3 cofres» o «no agarré nada» no se ejecutan.

Para que un número suelto cuente, debe ser toda la frase:

«hoy llevo 3 cofres» → no suma.
«3 cofres» → sí suma.

El reconocimiento prueba hasta tres alternativas de transcripción y descarta repeticiones para evitar contar dos veces el mismo comando.

🔊 Respuestas habladas

La aplicación responde de manera diferente según la acción:

Acción	Respuesta
Sumar cofres	Sin respuesta hablada (solo confirmación visual).
Restar, reiniciar, deshacer o iniciar un nuevo día	«OK».
Restar sin cofres disponibles	«No hay cofres».
Deshacer sin pasos disponibles	«No hay nada que deshacer».
Consultar partida actual	«Llevas N cofres en esta partida».
Consultar total diario	«Hoy llevas N cofres».
Consultar partidas	«Llevas N partidas hoy».

Puedes desactivar las respuestas en Configuración → Respuestas habladas.

También puedes cambiar:

La voz.
La velocidad (0.70×–1.40×).
El volumen.
⚙️ Funciones
📊 Contadores
Partida actual: cofres de la partida en curso.
Total de hoy: partida actual + todas las partidas finalizadas del día.
Meta diaria: 500 por defecto, editable entre 1 y 100 000.
Partidas, mejor partida y promedio: se recalculan en cada cambio.
Progreso: barra, porcentaje, cofres restantes y mensaje al superar la meta.
📏 Reglas de conteo
No se permiten cantidades negativas ni totales por debajo de cero.
Al restar, primero se descuenta de la partida actual; si no alcanza, se descuenta de la partida finalizada más reciente.
Reinicio no guarda partidas vacías y nunca altera el total diario: solo mueve los cofres de «en curso» a «finalizada».
Deshacer revierte el último movimiento y sobrevive a recargas. Se conservan hasta 30 pasos; al cambiar de día se limpia.
Nuevo día archiva el día actual, fusiona registros de la misma fecha si ya existían y reinicia contadores conservando la meta.
El cambio de día es automático a la medianoche local.
Un vigilante revisa la fecha cada 30 segundos y al volver a enfocar la ventana.
📅 Historial y estadísticas
Historial por día con partidas, total, meta y porcentaje de cumplimiento.
Estadísticas del día: total, partidas, promedio, mejor partida y cumplimiento.
Gráfico de los últimos 7 días con CSS puro (sin Chart.js).
El historial se conserva hasta 730 días.
Si utilizaste Nuevo día, la parte archivada del día aparece inmediatamente en el historial y se suma a la jornada actual en el gráfico.
🎨 Interfaz
Tema oscuro con acentos azul eléctrico y violeta.
Efectos glassmorphism y números grandes.
Diseño responsive para escritorio, tablet y móvil.
Modo compacto: muestra solo partida, total, partidas y controles rápidos. Útil como ventana pequeña mientras juegas.
Último comando reconocido, transcripción en vivo e indicador de estado del micrófono.
Sincronización entre pestañas abiertas mediante el evento storage.
💾 Datos y respaldo
Persistencia automática en LocalStorage con la clave lootcounter.state.v1.
Cerrar y volver a abrir la aplicación no borra nada: al cargar se lee el estado guardado.
Se guarda después de cada suma, resta, reinicio, deshacer o cambio de configuración, y también al cerrar la página.
Los datos pertenecen al navegador y al origen donde abres la aplicación.

Por ejemplo:

text
file:///D:/cofres/index.html


y

text
http://127.0.0.1:8765/


son almacenes distintos, igual que Chrome y Opera.

Utiliza siempre la misma forma de abrirla para ver el mismo progreso.

Otras opciones:

Exportación e importación de respaldo en JSON desde Configuración → Datos.
Borrar todo: elimina contadores, historial, meta y preferencias de este navegador (pide confirmación).
Los totales se recalculan al cargar y guardar para evitar inconsistencias entre la partida y el día.
📁 Estructura del proyecto
text
cofres/
│
├── index.html
│   └── Estructura, vistas, diálogos y accesibilidad
│
├── css/
│   └── styles.css
│       └── Tema oscuro, layout, modo compacto y animaciones
│
├── js/
│   ├── storage.js
│   │   └── LocalStorage, saneamiento, import/export
│   │
│   ├── counter.js
│   │   └── Partida, total diario, reinicio, deshacer, cambio de día
│   │
│   ├── statistics.js
│   │   └── Estadísticas, tabla de partidas, gráfico e historial
│   │
│   ├── voice.js
│   │   └── Parser en español, reconocimiento y síntesis de voz
│   │
│   └── app.js
│       └── Inicialización, eventos, configuración y render
│
└── README.md


Los scripts se cargan como archivos clásicos y comparten el espacio de nombres window.LootCounter.

No se utilizan módulos ES para que la aplicación funcione también desde file://.

🔄 Flujo de datos
text
voz / botones
      ↓
Counter (add, subtract, reset, undo, newDay, rollover)
      ↓
state {
  currentMatch,
  matches,
  history,
  undo,
  goal,
  settings
}
      ↓
Storage.save() → LocalStorage
      ↓
Statistics.render() + UI


El total diario siempre se deriva de:

text
currentMatch + suma(matches)


El campo dayTotal se guarda como caché, pero se recalcula al cargar y antes de cada guardado.

🌐 Compatibilidad de voz
Navegador	Reconocimiento	Notas
Chrome escritorio	✅ Recomendado	Usa el servicio de voz del navegador; normalmente requiere internet.
Edge escritorio	✅ Recomendado	Basado en Chromium; misma API.
Chrome Android	✅ Funciona	Puede requerir internet y permiso del micrófono.
Safari / iOS	⚠️ Limitado	La API existe con prefijo webkitSpeechRecognition, pero la escucha continua y los resultados intermedios pueden detenerse. La app intenta reiniciar la escucha.
Firefox	❌ No soportado	No implementa SpeechRecognition. Los controles manuales siguen disponibles.
Opera	❌ No soportado	Expone un webkitSpeechRecognition de relleno, pero no incluye el servicio de reconocimiento de Chrome y normalmente no dispara eventos. Usa Chrome o Edge para la voz; en Opera los botones manuales funcionan.
Navegadores sin micrófono	❌ No soportado	La interfaz muestra «Voz no compatible».
⚠️ Limitaciones importantes
Contexto seguro: el micrófono requiere HTTPS o localhost. Si abres el archivo directamente y el navegador bloquea la captura, sirve la carpeta por HTTP local.
Internet: en Chrome/Edge el reconocimiento suele utilizar un servicio en la nube. Sin conexión, la escucha puede fallar aunque la síntesis de voz siga funcionando.
Permisos: si rechazas el micrófono, la app desactiva la voz y guarda esa preferencia. Puedes volver a activarla con el botón del micrófono.
Precisión: el reconocimiento puede confundir números o palabras parecidas. La app prueba hasta tres alternativas, normaliza tildes y evita ejecutar el mismo comando dos veces en una ventana corta.
Ruido ambiente: habla cerca del micrófono y evita frases que mezclen una consulta con una orden de conteo.
Safari/iOS: la escucha continua no está garantizada; si se detiene, vuelve a pulsar el micrófono.

La síntesis de respuestas utiliza SpeechSynthesis, que suele ser local y funcionar sin internet.

La velocidad, el volumen y la voz se configuran en la aplicación.

🔒 Privacidad
No hay servidor propio, cuentas, analítica ni base de datos externa.
Los contadores, el historial y las preferencias se guardan únicamente en el LocalStorage de tu navegador.
El audio del micrófono lo procesa el servicio de reconocimiento del navegador (en Chrome/Edge, un servicio en la nube).
La aplicación no graba ni almacena audio.
Exporta un respaldo antes de borrar los datos del navegador o cambiar de equipo.
🛠️ Solución de problemas de micrófono
Se queda en «Activando»

Pulsa directamente el botón grande del micrófono.

Si ya estaba pulsado, la aplicación corta la espera a los 15 segundos y muestra «La voz no inició».

Comprueba lo siguiente:

Que la página esté en http://localhost o HTTPS.
Que hayas aceptado el permiso en el candado de la barra de direcciones.
Que vuelvas a pulsar el micrófono.

En Configuración → Micrófono, comprueba el diagnóstico y prueba la entrada.

No aparece mi micrófono en la lista
Pulsa Permitir / actualizar lista.
Chrome solo muestra los nombres de los dispositivos después de conceder permiso.
Si conectaste un micrófono USB, actualiza la lista o recarga la página.
La prueba no detecta sonido
Verifica que el dispositivo elegido sea el correcto.
Comprueba que no esté silenciado en Windows.
Comprueba que otra aplicación no lo esté utilizando en exclusiva.
La barra debe moverse al hablar.
Si el nivel sigue en cero, prueba con el micrófono predeterminado del sistema.
El reconocimiento usa otro micrófono distinto al elegido

Es una limitación del navegador: SpeechRecognition utiliza la entrada predeterminada.

La selección de la aplicación sirve para probar el dispositivo.

Cambia el micrófono predeterminado en:

Windows → Sonido → Entrada.
Chrome → Configuración → Privacidad y seguridad → Micrófono.
El navegador no pide permiso o lo bloqueó antes
Abre el candado de la barra de direcciones.
Entra en Permisos del sitio → Micrófono.
Selecciona Permitir.
Recarga la página.
Pulsa nuevamente el micrófono.
❓ Preguntas frecuentes
¿Se pierde el total del día al pulsar «Reinicio»?

No. Solo se finaliza la partida actual.

El total diario permanece y la partida se guarda si tenía cofres.

¿Qué pasa si un comando se reconoce dos veces?

El controlador descarta resultados repetidos en una ventana de 1.8 segundos y la aplicación evita aplicar el mismo conteo dos veces en 900 ms.

¿Puedo restar más cofres de los que hay en la partida actual?

Sí. Primero se descuenta de la partida actual y luego de las partidas finalizadas más recientes, sin bajar de cero.

¿Dónde veo los días anteriores?

En la pestaña Historial.

También aparecen en el gráfico de los últimos 7 días.

¿Cómo cambio la meta de 500?

Pulsa el engranaje o Editar objetivo, escribe un entero entre 1 y 100 000 y guarda.

¿Puedo usar la aplicación sin voz?

Sí. Los botones +1, +5, +10, −1, −5, Reinicio y Deshacer cubren todas las acciones de conteo.

🧪 Verificación realizada

La aplicación fue comprobada con las siguientes pruebas:

Pruebas funcionales
Pruebas en Node.js del parser (incluidos números sueltos y rechazo de frases mixtas).
Contadores.
Persistencia.
Cambio de día.
Deshacer.
Estadísticas.
Deduplicación de voz.
Pruebas automatizadas de voz
Prueba en Chrome con micrófono simulado: «1», «4», «6» y «dos cofres» suman.
Una frase como «hoy llevo 3 cofres» no suma.
Sumar no pronuncia «OK» y restar sí.
Prueba en Chrome con micrófono falso: arranque sin autoactivación, selector de micrófonos, permiso, prueba de nivel de entrada, persistencia del dispositivo, recarga y corte por timeout cuando el reconocimiento no responde.
Pruebas de interfaz
Render inicial.
Sumas y restas manuales.
Finalizar partida.
Deshacer.
Edición de meta.
Modo compacto.
Pestañas.
Estadísticas.
Recarga con persistencia.
Nuevo día.
Historial.
Cambio automático de día.
Comprobaciones adicionales
Comprobación manual del flujo real: pulsar el micrófono pasa a Escuchando en Chrome; antes, el arranque automático se quedaba en Activando.
Ejecución de node --check sobre los cinco archivos JavaScript.

Para repetir una verificación básica, abre la consola del navegador y comprueba que window.LootCounter contiene:

javascript
window.LootCounter.Storage
window.LootCounter.Counter
window.LootCounter.Statistics
window.LootCounter.Voice


Loot Counter — Contabiliza tus cofres, controla tus partidas y alcanza tu objetivo diario. 🧰
