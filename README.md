# 🧰 Loot Counter — Contador de Cofres para Fortnite

Aplicación ligera de escritorio y web para contabilizar cofres de Fortnite mediante **reconocimiento de voz en español (`es-PE`)** o controles rápidos. Mantiene el conteo de la partida actual, el acumulado del día, una meta diaria configurable (500 por defecto) e historial local sin necesidad de backend ni base de datos.

---

## ✨ Características principales

* **Control por voz y manual:** Suma, resta, consulta tus estadísticas o reinicia partidas hablando, o usa los botones rápidos (`+1`, `+5`, `+10`, `-1`, `-5`) y atajos de teclado.
* **Cero dependencias externas en el frontend:** Construido con HTML5, CSS3 y JavaScript vanilla (`window.LootCounter`), empaquetable como app de escritorio con **Electron**.
* **Persistencia 100% local:** Todo se guarda automáticamente en `localStorage` (`lootcounter.state.v1`), con soporte para exportar/importar respaldos en JSON.
* **Modo compacto:** Interfaz oscura con diseño minimalista ideal para mantener en pantalla secundaria o ventana reducida mientras juegas.
* **Estadísticas e historial:** Resumen diario (total, partidas, promedio, mejor partida), barra de progreso hacia la meta y gráfico de los últimos 7 días en CSS puro.

---

## 🚀 Inicio rápido

### Opción 1: Ejecutar con Electron / Servidor local (Recomendado)

Para que el navegador o entorno permita el acceso al micrófono sin bloqueos de seguridad (`file://`), ejecuta el proyecto mediante Node.js o un servidor local:

```bash
# Clonar el repositorio
git clone [https://github.com/Gabrieldev24/Contador-de-cofres---fortnite.git](https://github.com/Gabrieldev24/Contador-de-cofres---fortnite.git)
cd Contador-de-cofres---fortnite

# Instalar dependencias (si usas Electron)
npm install
npm start
