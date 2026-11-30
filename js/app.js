/* ==========================================================
   Piensa y Ordena - Lógica general
   Este archivo lo usan TODAS las páginas HTML.
   Cada página dice cuál es con: <body data-pagina="nombre">
   ========================================================== */

// Orden del recorrido
const ORDEN = ["inicio", "mapa", "actividad1", "actividad2", "actividad3", "actividad4", "actividad5", "actividad6", "creditos"];

const pagina = document.body.dataset.pagina;

// "inicio" es index.html; las demás se llaman igual que su nombre
function archivo(id) {
  return id === "inicio" ? "index.html" : id + ".html";
}

/* ---- Memoria de la sesión ---- */
function leer(clave, porDefecto) {
  try {
    const valor = sessionStorage.getItem(clave);
    return valor === null ? porDefecto : JSON.parse(valor);
  } catch (error) {
    return porDefecto;
  }
}

function guardar(clave, valor) {
  try {
    sessionStorage.setItem(clave, JSON.stringify(valor));
  } catch (error) { /*sin memoria*/ }
}

const visitadas = leer("visitadas", []);
if (!visitadas.includes(pagina)) {
  visitadas.push(pagina);
  guardar("visitadas", visitadas);
}

/* ==========================================================
   TRES CONTROLES DE SONIDO, INDEPENDIENTES
   - Música: la canción de fondo
   - Voz: narración automática en español (SpeechSynthesis)
   - Efectos: los sonidos de las actividades
   ========================================================== */
let musicaOn  = leer("musica", true);
let vozOn     = leer("voz", true);
let efectosOn = leer("efectos", true);

/* Si renombras la carpeta o la canción, cambia solo esta línea */
const RUTA_MUSICA = "efectos%20sonido/Where_the_Fireflies_Rest.mp3";
const VOLUMEN_MUSICA = 0.25;   // suave, para no tapar la voz
const VOLUMEN_BAJO = 0.08;     // mientras alguien habla

/* ---- Actualiza el aspecto de un botón (activado / silenciado) ---- */
function pintarBoton(id, activo, nombre) {
  const boton = document.getElementById(id);
  if (!boton) return;
  boton.setAttribute("aria-pressed", String(activo));
  boton.setAttribute("aria-label", nombre + (activo ? " activada" : " silenciada"));
}

/* ---- Música de fondo ---- */
const musica = new Audio(RUTA_MUSICA);
musica.loop = true;
musica.preload = "auto";
musica.volume = VOLUMEN_MUSICA;

// Cada página es un archivo distinto: se recuerda por dónde iba la canción
musica.addEventListener("loadedmetadata", function () {
  const t = leer("musicaTiempo", 0);
  if (t > 0 && t < musica.duration) musica.currentTime = t;
});

function guardarTiempoMusica() {
  if (!musica.paused) guardar("musicaTiempo", musica.currentTime);
}
setInterval(guardarTiempoMusica, 1000);
window.addEventListener("pagehide", guardarTiempoMusica);

// Los navegadores no dejan sonar nada hasta el primer toque del niño
function esperarPrimerToque() {
  const arrancar = function () {
    document.removeEventListener("pointerdown", arrancar);
    document.removeEventListener("keydown", arrancar);
    iniciarMusica();
    if (vozOn && textoPendienteAuto) {
      const pendiente = textoPendienteAuto;
      textoPendienteAuto = "";
      leerTextoConVoz(pendiente);
    }
  };
  document.addEventListener("pointerdown", arrancar);
  document.addEventListener("keydown", arrancar);
}

function iniciarMusica() {
  if (!musicaOn) return;
  const intento = musica.play();
  if (intento && intento.catch) intento.catch(esperarPrimerToque);
}

function fijarMusica(valor) {
  musicaOn = valor;
  guardar("musica", musicaOn);
  if (musicaOn) iniciarMusica(); else musica.pause();
  pintarBoton("btn-musica", musicaOn, "Música");
}

// Si la pestaña se oculta, la música se pausa; al volver, continúa
document.addEventListener("visibilitychange", function () {
  if (document.hidden) {
    musica.pause();
    detenerLecturaVoz();
  } else {
    iniciarMusica();
  }
});

/* ---- Voz (Único botón unificado #btn-voz) ---- */
function fijarVoz(valor) {
  vozOn = valor;
  guardar("voz", vozOn);
  pintarBoton("btn-voz", vozOn, "Voz");

  if (!vozOn) {
    textoPendienteAuto = "";
    detenerLecturaVoz();
  } else {
    // Al encender la Voz, lee automáticamente el diálogo o indicación actual
    leerAutomaticamentePantalla(true);
  }
}

/* ---- Efectos ---- */
function fijarEfectos(valor) {
  efectosOn = valor;
  guardar("efectos", efectosOn);
  pintarBoton("btn-efectos", efectosOn, "Efectos");
}

iniciarMusica();

/* ==========================================================
   EFECTOS DE SONIDO (botón Efectos)
   Para cambiar un sonido, cambia solo el nombre del archivo.
   "ganancia" iguala el volumen de cada archivo (1 = sin cambios).
   ========================================================== */
const CARPETA_EFECTOS = "efectos%20sonido/";

const SONIDOS = {
  click:     { archivo: "minecraft-click-cropped.mp3", ganancia: 3.35 },  // botones y tarjetas
  mover:     { archivo: "mouse-click-test.mp3",        ganancia: 1.48 },  // mover una pieza o un paso
  acierto:   { archivo: "check-mark.mp3",              ganancia: 1.06 },  // algo bien hecho
  error:     { archivo: "cartoon-boing-sfx.mp3",       ganancia: 0.87 },  // algo que no encajó
  nivel:     { archivo: "ta-da.mp3",                   ganancia: 2.60 },  // nivel completado
  siguiente: { archivo: "page-flip.mp3",               ganancia: 2.09 }   // pasar de nivel / de paso
};

let contextoEfectos = null;
const bufferesEfectos = {};
let pendientesEfectos = [];

function cargarEfectos() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try { contextoEfectos = new AC(); } catch (error) { return; }

  Object.keys(SONIDOS).forEach(function (nombre) {
    fetch(CARPETA_EFECTOS + SONIDOS[nombre].archivo)
      .then(function (r) { return r.arrayBuffer(); })
      .then(function (datos) {
        return new Promise(function (ok, mal) { contextoEfectos.decodeAudioData(datos, ok, mal); });
      })
      .then(function (buffer) { bufferesEfectos[nombre] = buffer; })
      .catch(function () { /* si falta un archivo, ese sonido simplemente no suena */ });
  });
}

function sonar(nombre) {
  if (!efectosOn || !contextoEfectos || !bufferesEfectos[nombre]) return;
  try {
    if (contextoEfectos.state === "suspended") contextoEfectos.resume();
    const fuente = contextoEfectos.createBufferSource();
    const volumen = contextoEfectos.createGain();
    fuente.buffer = bufferesEfectos[nombre];
    volumen.gain.value = SONIDOS[nombre].ganancia;
    fuente.connect(volumen);
    volumen.connect(contextoEfectos.destination);
    fuente.start();
  } catch (error) { /*sin sonido*/ }
}

// Si en el mismo instante se acierta y se completa el nivel, solo suena el del nivel
function sonarDiferido(nombre) {
  if (nombre === "nivel") {
    pendientesEfectos.forEach(clearTimeout);
    pendientesEfectos = [];
    sonar("nivel");
    return;
  }
  pendientesEfectos.push(setTimeout(function () { sonar(nombre); }, 0));
}

/* Las actividades llaman a tono() para los pasos sueltos (mover un disco, un paso, una pieza a la caja).
   Los aciertos, errores y niveles suenan desde pixelReaccion(). */
function tono(notas) {
  if (notas.length === 1 && (notas[0] === 660 || notas[0] === 523)) sonarDiferido("mover");
}

/* ---- Sonido al tocar botones y tarjetas ---- */
const BOTONES_CON_SONIDO = ".nav-btn, .boton-secundario, .boton-redondo, .tarjeta-mapa, .boton-volver, .btn-juego, .cerrar";

function activarSonidosInterfaz() {
  document.addEventListener("click", function (evento) {
    const elemento = evento.target.closest(BOTONES_CON_SONIDO);
    if (!elemento || elemento.disabled || elemento.getAttribute("aria-disabled") === "true") return;

    const pasaPagina = elemento.id === "btn-siguiente" || elemento.id === "demo-sig" || elemento.id === "demo-atras";
    sonar(pasaPagina ? "siguiente" : "click");

    // Si es un enlace, se espera un instante para que alcance a oírse antes de cambiar de página
    const enlace = elemento.closest("a[href]");
    if (enlace && efectosOn && !evento.defaultPrevented && !evento.ctrlKey && !evento.metaKey &&
        !evento.shiftKey && evento.button === 0 && !enlace.target && !enlace.hasAttribute("download")) {
      detenerLecturaVoz();
      evento.preventDefault();
      setTimeout(function () { window.location.href = enlace.href; }, 180);
    }
  });
}

/* ---- Íconos de la barra ---- */
const ICONOS = {
  inicio: '<path d="M12 3 2.5 11.5H5V20h5v-6h4v6h5v-8.5h2.5z"/>',
  mapa: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>',
  ayuda: '<circle cx="12" cy="12" r="10"/><text x="12" y="17.5" text-anchor="middle" font-size="15" font-weight="bold" font-family="Trebuchet MS, Verdana, sans-serif" fill="#1a5fb4">?</text>',
  musicaOn: '<path d="M10 3v10.6A3.5 3.5 0 1 0 12 17V7h6V3z"/>',
  musicaOff: '<path d="M10 3v10.6A3.5 3.5 0 1 0 12 17V7h6V3z"/><path class="trazo" d="M4 4l16 16"/>',
  vozOn: '<path d="M12 14a3.5 3.5 0 0 0 3.5-3.5v-5a3.5 3.5 0 0 0-7 0v5A3.5 3.5 0 0 0 12 14z"/><path class="trazo" d="M6 11a6 6 0 0 0 12 0M12 17v4"/>',
  vozOff: '<path d="M12 14a3.5 3.5 0 0 0 3.5-3.5v-5a3.5 3.5 0 0 0-7 0v5A3.5 3.5 0 0 0 12 14z"/><path class="trazo" d="M6 11a6 6 0 0 0 12 0M12 17v4M4 4l16 16"/>',
  efectosOn: '<path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.3 5.8 21l1.6-7L2 9.2l7.1-.6z"/>',
  efectosOff: '<path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.3 5.8 21l1.6-7L2 9.2l7.1-.6z"/><path class="trazo" d="M4 4l16 16"/>',
  sonidoOn: '<path d="M3 9v6h4l5 4V5L7 9z"/><path class="trazo" d="M15.5 8.5a5 5 0 0 1 0 7M18.5 6a9 9 0 0 1 0 12"/>',
  sonidoOff: '<path d="M3 9v6h4l5 4V5L7 9z"/><path class="trazo" d="M16 9.5l5 5M21 9.5l-5 5"/>'
};

function icono(nombre, clase) {
  return '<svg class="icono ' + (clase || "") + '" viewBox="0 0 24 24" aria-hidden="true">' + ICONOS[nombre] + '</svg>';
}

/* ---- Barra de navegación y ayuda ---- */
function crearBarra() {
  document.body.insertAdjacentHTML("beforeend",
    '<nav id="barra" class="barra" aria-label="Navegación principal">' +
      '<div class="barra-grupo">' +
        '<a class="nav-btn" href="' + archivo("inicio") + '">' + icono("inicio") + 'Inicio</a>' +
        '<a class="nav-btn" href="' + archivo("mapa") + '">' + icono("mapa") + 'Mapa</a>' +
      '</div>' +
      '<div class="barra-grupo">' +
        '<button type="button" id="btn-ayuda" class="nav-btn">' + icono("ayuda") + 'Ayuda</button>' +
        '<button type="button" id="btn-musica" class="nav-btn" aria-pressed="' + musicaOn + '" aria-label="Música ' + (musicaOn ? "activada" : "silenciada") + '">' +
          icono("musicaOn", "ico-on") + icono("musicaOff", "ico-off") + 'Música</button>' +
        '<button type="button" id="btn-voz" class="nav-btn" aria-pressed="' + vozOn + '" aria-label="Voz ' + (vozOn ? "activada" : "silenciada") + '">' +
          icono("vozOn", "ico-on") + icono("vozOff", "ico-off") + 'Voz</button>' +
        '<button type="button" id="btn-efectos" class="nav-btn" aria-pressed="' + efectosOn + '" aria-label="Efectos ' + (efectosOn ? "activados" : "silenciados") + '">' +
          icono("efectosOn", "ico-on") + icono("efectosOff", "ico-off") + 'Efectos</button>' +
      '</div>' +
    '</nav>' +

    '<dialog id="ayuda" aria-labelledby="ayuda-titulo">' +
      '<div class="guia-contenido">' +
        '<h2 id="ayuda-titulo">Ayuda</h2>' +
        '<p>Estos son los botones de abajo:</p>' +
        '<ul>' +
          '<li><strong>Inicio</strong> te lleva a la primera pantalla.</li>' +
          '<li><strong>Mapa</strong> te deja elegir a dónde ir.</li>' +
          '<li><strong>Música</strong> enciende o apaga la canción.</li>' +
          '<li><strong>Voz</strong> enciende o apaga la voz.</li>' +
          '<li><strong>Efectos</strong> enciende o apaga los sonidos del juego.</li>' +
          '<li><strong>Ayuda</strong> abre esta ventana.</li>' +
        '</ul>' +
        '<button type="button" class="boton-secundario cerrar">Cerrar</button>' +
      '</div>' +
    '</dialog>');

  document.getElementById("btn-ayuda").addEventListener("click", function () {
    const modalAyuda = document.getElementById("ayuda");
    modalAyuda.showModal();
    if (vozOn) {
      leerTextoConVoz(obtenerTextoVisible(modalAyuda));
    }
  });

  document.getElementById("btn-musica").addEventListener("click", function () {
    fijarMusica(!musicaOn);
  });
  document.getElementById("btn-voz").addEventListener("click", function () {
    fijarVoz(!vozOn);
  });
  document.getElementById("btn-efectos").addEventListener("click", function () {
    fijarEfectos(!efectosOn);
  });
}

/* ---- Ventanas (Guía, Ayuda, Tutoriales y Finales) ---- */
function activarVentanas() {
  const btnGuia = document.getElementById("btn-guia");
  if (btnGuia) {
    btnGuia.addEventListener("click", function () {
      const modalGuia = document.getElementById("guia");
      if (modalGuia) {
        modalGuia.showModal();
        if (vozOn) {
          leerTextoConVoz(obtenerTextoVisible(modalGuia));
        }
      }
    });
  }

  document.querySelectorAll("dialog").forEach(function (ventana) {
    const btnCerrar = ventana.querySelector(".cerrar");
    if (btnCerrar) {
      btnCerrar.addEventListener("click", function () {
        detenerLecturaVoz();
        ventana.close();
      });
    }

    ventana.addEventListener("close", function () {
      detenerLecturaVoz();
    });

    // Cerrar también al tocar fuera de la tarjeta
    ventana.addEventListener("click", function (evento) {
      if (evento.target === ventana) {
        detenerLecturaVoz();
        ventana.close();
      }
    });
  });
}

/* ==========================================================
   CATÁLOGO COMPLETO DE DIÁLOGOS DE PIXEL (Dialogos_Pixel.xlsx)
   ========================================================== */
const DIALOGOS_PIXEL = {
  portada_titulo: "Piensa y Ordena",
  portada_subtitulo: "Mis primeros pasos en lógica y programación",
  portada_aprende: "¡Aprende jugando!",
  portada_btn_comenzar: "Comenzar",
  portada_btn_guia: "Guía",
  guia_titulo: "Cómo moverte",
  guia_inicio: "Toca Inicio para regresar a esta pantalla.",
  guia_mapa: "Toca Mapa para elegir a dónde ir.",
  guia_ayuda: "Toca Ayuda si no sabes qué hacer.",
  guia_musica: "Toca Música para encender o apagar la canción.",
  guia_voz: "Toca Voz para encender o apagar la voz.",
  guia_efectos: "Toca Efectos para encender o apagar los sonidos del juego.",
  guia_btn_cerrar: "Cerrar",
  guiadoc_titulo: "Guía didáctica",
  guiadoc_datos: "Datos del recurso",
  guiadoc_nivel: "Nivel educativo: Primer grado de primaria.",
  guiadoc_asignatura: "Asignatura: Informática, Área 4: Lógica y Programación.",
  guiadoc_dirigido: "Dirigido a: Estudiantes de primer grado, de 6 a 7 años.",
  guiadoc_objetivo: "Objetivo de aprendizaje, Meduca: Reconocer los principios básicos de programación a través de ejemplos simples y juegos interactivos.",
  mapa_titulo: "Mapa de contenidos",
  mapa_consigna: "¿A dónde quieres ir? Toca una tarjeta.",
  mapa_tarjeta1: "Secuencias y algoritmos. ¡Encuentra el camino!",
  mapa_tarjeta2: "Matrices y organización espacial. ¡Completa el tablero!",
  mapa_tarjeta3: "Secuenciación lógica. ¡Ordena las instrucciones!",
  mapa_tarjeta4: "Reconocimiento de patrones. ¡Descubre qué sigue!",
  mapa_tarjeta5: "Resolución de problemas y pensamiento lógico. Torre de Hanói",
  mapa_tarjeta6: "Descomposición de problemas. ¡Construye al robot!",
  mapa_btn_creditos: "Créditos",
  ayuda_titulo: "Ayuda",
  ayuda_intro: "Estos son los botones de abajo:",
  ayuda_inicio: "Inicio te lleva a la primera pantalla.",
  ayuda_mapa: "Mapa te deja elegir a dónde ir.",
  ayuda_musica: "Música enciende o apaga la canción.",
  ayuda_voz: "Voz enciende o apaga la voz.",
  ayuda_efectos: "Efectos enciende o apaga los sonidos del juego.",
  ayuda_ayuda: "Ayuda abre esta ventana.",
  barra_btn_inicio: "Inicio",
  barra_btn_mapa: "Mapa",
  barra_btn_ayuda: "Ayuda",
  barra_btn_musica: "Música",
  barra_btn_voz: "Voz",
  barra_btn_efectos: "Efectos",
  pixel_btn_escuchar: "Escuchar a Pixel",
  pixel_btn_detener: "Detener",
  actividad_btn_volver: "Volver al menú",
  ventana_btn_cerrar: "Cerrar",
  a1_titulo: "¡Encuentra el camino!",
  a1_rotulo: "El camino de Pixel",
  a1_consigna_n1: "Lleva a Pixel hasta la batería.",
  a1_consigna_n2: "Ahora el camino es más largo. ¡Cambia de dirección!",
  a1_consigna_n3: "Cuidado con las rocas: Pixel no puede pasar por ellas.",
  a1_consigna_n4: "Recoge las dos estrellas y después llega a la batería.",
  a1_consigna_n5: "Llega con solo 9 flechas. ¡Busca el camino más corto!",
  a1_msg_gana: "¡Lo lograste! Pixel llegó a la batería.",
  a1_msg_faltan: "Pixel llegó, pero faltan estrellas. ¡Inténtalo otra vez!",
  a1_msg_lejos: "Pixel todavía no llega a la batería. ¡Prueba con más flechas!",
  a1_msg_borde: "¡Ups! Pixel no puede salir del tablero. ¡Prueba otro camino!",
  a1_msg_obstaculo: "¡Ups! Hay una roca en el camino. ¡Prueba otro camino!",
  a1_msg_sinEspacio: "¡Ya no caben más flechas! Quita alguna.",
  a1_msg_sinFlechas: "Pon flechas para armar el camino de Pixel.",
  a1_msg_final: "¡Completaste todos los niveles! Eres un gran programador.",
  a1_btn_jugar: "Jugar",
  a1_btn_borrar: "Borrar",
  a1_btn_reiniciar: "Reiniciar",
  a1_btn_siguiente: "Siguiente nivel",
  a2_titulo: "¡Completa el tablero!",
  a2_rotulo: "Figuras",
  a2_consigna_n1: "Pon la figura que falta. ¡No se repiten en la fila ni en la columna!",
  a2_consigna_n2: "Ahora faltan más figuras. ¡Observa cada fila y cada columna!",
  a2_consigna_n3: "Menos pistas: ¡piensa qué figura cabe en cada lugar!",
  a2_consigna_n4: "Un tablero más grande, con cuatro figuras.",
  a2_consigna_n5: "El gran desafío: ¡cuatro figuras y muchos espacios!",
  a2_msg_inicio: "¡Vamos, tú puedes!",
  a2_msg_bien: "¡Muy bien, encaja!",
  a2_msg_repite: "Esa figura se repite. ¡Mira su fila y su columna!",
  a2_msg_atascado: "Algo no encaja. Toca una figura para cambiarla.",
  a2_msg_elige: "Toca una figura y luego una casilla.",
  a2_msg_sinPiezas: "Ya usaste todas esas figuras.",
  a2_msg_pistaConflicto: "Estas figuras se repiten. ¡Cámbialas!",
  a2_msg_pistaObserva: "Mira esta fila y esta columna.",
  a2_msg_gana: "¡Lo lograste! Completaste el tablero.",
  a2_msg_final: "¡Completaste todos los desafíos!",
  a2_btn_pista: "Pista",
  a2_btn_reiniciar: "Reiniciar",
  a2_btn_siguiente: "Siguiente desafío",
  a3_titulo: "¡Ordena las instrucciones!",
  a3_rotulo_pasos: "Pasos",
  a3_rotulo_tarjetas: "Tarjetas",
  a3_consigna_n1: "Construye la torre. ¡Lo grande va abajo!",
  a3_consigna_n2: "Riega la planta.",
  a3_consigna_n3: "Prepara un sándwich.",
  a3_consigna_n4: "Enciende la máquina.",
  a3_consigna_n5: "Siembra una flor. ¡Necesita agua y sol!",
  a3_tarjeta_m1_1: "Bloque grande",
  a3_tarjeta_m1_2: "Bloque mediano",
  a3_tarjeta_m1_3: "Bloque pequeño",
  a3_tarjeta_m2_1: "Tomar la regadera",
  a3_tarjeta_m2_2: "Acercarse a la planta",
  a3_tarjeta_m2_3: "Echar agua",
  a3_tarjeta_m3_1: "Pan de abajo",
  a3_tarjeta_m3_2: "Queso",
  a3_tarjeta_m3_3: "Jamón",
  a3_tarjeta_m3_4: "Pan de arriba",
  a3_tarjeta_m4_1: "Abrir la tapa",
  a3_tarjeta_m4_2: "Poner la batería",
  a3_tarjeta_m4_3: "Conectar el cable",
  a3_tarjeta_m4_4: "Presionar el botón",
  a3_tarjeta_m5_1: "Cavar con la pala",
  a3_tarjeta_m5_2: "Poner la semilla",
  a3_tarjeta_m5_3: "Tapar con tierra",
  a3_tarjeta_m5_4: "Regar",
  a3_tarjeta_m5_5: "Dar sol",
  a3_msg_inicio: "Pon las tarjetas en orden y toca el botón verde.",
  a3_msg_faltan: "Faltan tarjetas por poner.",
  a3_msg_elige: "Toca una tarjeta y luego un lugar.",
  a3_msg_fallo: "¡Uy! A este paso le faltaba algo antes. ¡Prueba otro orden!",
  a3_msg_pistaFalla: "Mira: este paso va antes.",
  a3_msg_pistaSigue: "Prueba con esta tarjeta aquí.",
  a3_msg_listo: "¡Ya puedes tocar el botón verde!",
  a3_msg_gana: "¡Misión cumplida!",
  a3_msg_final: "¡Completaste todas las misiones!",
  a3_btn_pista: "Pista",
  a3_btn_reiniciar: "Reiniciar",
  a3_btn_siguiente: "Siguiente misión",
  a4_titulo: "¡Descubre qué sigue!",
  a4_rotulo: "Piezas",
  a4_consigna_n1: "¿Qué figura sigue?",
  a4_consigna_n2: "¿Qué fruta sigue?",
  a4_consigna_n3: "Construye el patrón con las piezas.",
  a4_consigna_n4: "Dos estrellas y una luna... ¿qué sigue?",
  a4_consigna_n5: "Una pieza no sigue el patrón. ¡Cámbiala!",
  a4_consigna_n6: "Una pieza no sigue el patrón. ¡Cámbiala!",
  a4_consigna_n7: "Sol, luna, estrella... ¿qué sigue?",
  a4_consigna_n8: "La estrella va creciendo. ¡Sigue creciendo!",
  a4_consigna_n9: "La flecha va girando. ¿Hacia dónde sigue?",
  a4_consigna_n10: "Cambian la forma y el tamaño. ¿Cuál sigue?",
  a4_msg_inicio: "¡Mira bien y descubre qué sigue!",
  a4_msg_bien: "¡Muy bien, encaja!",
  a4_msg_mal: "Mira cómo se repite el patrón.",
  a4_msg_malCambio: "Mira cómo va cambiando.",
  a4_msg_elige: "Toca una pieza y luego un lugar.",
  a4_msg_sinPiezas: "Ya usaste todas esas piezas.",
  a4_msg_pistaCiclo: "Fíjate en los grupos que se repiten.",
  a4_msg_pistaCambio: "Fíjate en cómo cambia cada figura.",
  a4_msg_gana: "¡Descubriste el patrón!",
  a4_msg_final: "¡Descubriste todos los patrones!",
  a4_btn_pista: "Pista",
  a4_btn_reiniciar: "Reiniciar",
  a4_btn_siguiente: "Siguiente desafío",
  a5_titulo: "¡La torre de los discos!",
  a5_consigna: "Lleva toda la torre a la varilla de la estrella.",
  a5_msg_inicio: "Toca un disco y llévalo a otra varilla.",
  a5_msg_elige: "Toca la varilla que tiene el disco.",
  a5_msg_bien: "¡Muy bien!",
  a5_msg_noCabe: "Ahí no cabe: ¡hay un disco más pequeño!",
  a5_msg_soloArriba: "Solo se mueve el disco de arriba.",
  a5_msg_pistaTotal: "Mueve este disco a esa varilla.",
  a5_msg_pistaDisco: "Prueba con este disco.",
  a5_msg_gana: "¡Lo lograste! Toda la torre llegó.",
  a5_msg_deshecho: "Vuelve a intentarlo.",
  a5_tut_titulo: "Cómo se juega",
  a5_tut_paso1: "Toca el disco de arriba.",
  a5_tut_paso2: "Toca otra varilla para llevarlo.",
  a5_tut_paso3: "El disco grande no va sobre el pequeño.",
  a5_tut_paso4: "Lleva toda la torre a la varilla de la estrella.",
  a5_final_titulo: "¡Lo lograste!",
  a5_final_texto: "Completaste los 10 niveles. ¡Eres un gran estratega!",
  a5_btn_siguiente: "Siguiente nivel",
  a5_btn_deshacer: "Deshacer",
  a5_btn_reiniciar: "Reiniciar",
  a5_btn_pista: "Pista",
  a5_btn_como: "¿Cómo?",
  a5_btn_ajugar: "¡A jugar!",
  a5_btn_otravez: "Jugar otra vez",
  a6_titulo: "¡Construye al robot!",
  a6_rotulo_piezas: "Piezas",
  a6_rotulo_caja: "Caja de sobrantes",
  a6_msg_inicio: "Arma el robot con las piezas.",
  a6_msg_bien: "¡Encaja!",
  a6_msg_otroLugar: "Esa pieza va en otro lugar.",
  a6_msg_sobra: "¡Bien! Esa pieza sobra.",
  a6_msg_seUsa: "Esa pieza sí se usa. ¡Búscale su lugar!",
  a6_msg_elige: "Toca una pieza y luego un lugar.",
  a6_msg_pista: "Mira dónde va esta pieza.",
  a6_msg_gana: "¡El robot cobró vida!",
  a6_msg_final: "¡Construiste los 10 robots!",
  a6_tut_titulo: "Cómo se juega",
  a6_tut_paso1: "Toca una pieza.",
  a6_tut_paso2: "Arrástrala hasta el robot.",
  a6_tut_paso3: "Encaja en su lugar.",
  a6_tut_paso4: "¡Completa el robot y cobra vida!",
  a6_final_titulo: "¡Lo lograste!",
  a6_final_texto: "Construiste los 10 robots. ¡Eres un gran inventor!",
  a6_btn_siguiente: "Siguiente robot",
  a6_btn_pista: "Pista",
  a6_btn_reiniciar: "Reiniciar",
  a6_btn_como: "¿Cómo?",
  a6_btn_ajugar: "¡A jugar!",
  a6_btn_otravez: "Jugar otra vez"
};

/* Equivalencias exactas entre "Texto en pantalla" y "Texto para la voz (TTS)" */
const ADAPTACIONES_TTS = {
  "Objetivo de aprendizaje (MEDUCA): Reconocer los principios básicos de programación a través de ejemplos simples y juegos interactivos.": "Objetivo de aprendizaje, Meduca: Reconocer los principios básicos de programación a través de ejemplos simples y juegos interactivos.",
  "Secuencias y algoritmos / ¡Encuentra el camino!": "Secuencias y algoritmos. ¡Encuentra el camino!",
  "Matrices y organización espacial / ¡Completa el tablero!": "Matrices y organización espacial. ¡Completa el tablero!",
  "Secuenciación lógica / ¡Ordena las instrucciones!": "Secuenciación lógica. ¡Ordena las instrucciones!",
  "Reconocimiento de patrones / ¡Descubre qué sigue!": "Reconocimiento de patrones. ¡Descubre qué sigue!",
  "Resolución de problemas y pensamiento lógico / Torre de Hanói": "Resolución de problemas y pensamiento lógico. Torre de Hanói",
  "Descomposición de problemas / ¡Construye al robot!": "Descomposición de problemas. ¡Construye al robot!",
  "1. Toca el disco de arriba.": "Toca el disco de arriba.",
  "2. Toca otra varilla para llevarlo.": "Toca otra varilla para llevarlo.",
  "3. El disco grande no va sobre el pequeño.": "El disco grande no va sobre el pequeño.",
  "4. Lleva toda la torre a la varilla de la estrella.": "Lleva toda la torre a la varilla de la estrella.",
  "1. Toca una pieza.": "Toca una pieza.",
  "2. Arrástrala hasta el robot.": "Arrástrala hasta el robot.",
  "3. Encaja en su lugar.": "Encaja en su lugar.",
  "4. ¡Completa el robot y cobra vida!": "¡Completa el robot y cobra vida!"
};

/* ==========================================================
   SISTEMA NATIVO DE LECTURA AUTOMÁTICA POR VOZ (SpeechSynthesis)
   ========================================================== */
let pixelHablando = false;
let sesionVozId = 0;
let ultimoTextoAutomatico = "";
let timerLecturaAuto = null;
let textoPendienteAuto = "";

function prepararTextoParaVoz(textoBruto) {
  if (!textoBruto || typeof textoBruto !== "string") return "";
  const limpio = textoBruto.replace(/\s+/g, " ").trim();
  if (!limpio) return "";

  if (Object.prototype.hasOwnProperty.call(ADAPTACIONES_TTS, limpio)) {
    return ADAPTACIONES_TTS[limpio];
  }

  const lineas = textoBruto
    .split(/\r?\n+/)
    .map(function (linea) {
      const l = linea.replace(/\s+/g, " ").trim();
      if (!l) return "";
      return Object.prototype.hasOwnProperty.call(ADAPTACIONES_TTS, l) ? ADAPTACIONES_TTS[l] : l;
    })
    .filter(Boolean);

  return lineas.join(". ").replace(/\.\s*\./g, ".");
}

function elegirVozEspanola() {
  if (!("speechSynthesis" in window)) return null;
  const voces = window.speechSynthesis.getVoices().filter(function (v) {
    return v && v.lang && v.lang.toLowerCase().replace("_", "-").startsWith("es");
  });
  if (!voces.length) return null;

  const prioridad = ["es-es", "es-419", "es-mx", "es-us", "es-co", "es-pa", "es-ar", "es-cl", "es-pe"];
  function puntuarVoz(v) {
    const langNorm = v.lang.toLowerCase().replace("_", "-");
    const idx = prioridad.indexOf(langNorm);
    let puntos = idx === -1 ? 5 : 25 - idx;
    if (/google|natural|online|microsoft/i.test(v.name)) puntos += 30;
    if (v.default) puntos += 5;
    return puntos;
  }

  return voces.slice().sort(function (a, b) {
    return puntuarVoz(b) - puntuarVoz(a);
  })[0];
}

if ("speechSynthesis" in window && typeof window.speechSynthesis.onvoiceschanged !== "undefined") {
  window.speechSynthesis.onvoiceschanged = function () {
    window.speechSynthesis.getVoices();
    if (vozOn && textoPendienteAuto && !pixelHablando) {
      const pendiente = textoPendienteAuto;
      textoPendienteAuto = "";
      leerTextoConVoz(pendiente);
    }
  };
}

function actualizarIndicadorHabla(activo) {
  pixelHablando = activo;
  musica.volume = activo ? VOLUMEN_BAJO : VOLUMEN_MUSICA;
  const circulo = document.getElementById("pixel-circulo");
  if (circulo) circulo.classList.toggle("habla", activo);
  const btnVoz = document.getElementById("btn-voz");
  if (btnVoz) btnVoz.classList.toggle("voz-hablando", activo);
}

function detenerLecturaVoz() {
  sesionVozId++;
  if (timerLecturaAuto) {
    clearTimeout(timerLecturaAuto);
    timerLecturaAuto = null;
  }
  if ("speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch (error) { /* ignorar si no está activo */ }
  }
  actualizarIndicadorHabla(false);
}

function pixelDejaDeHablar() {
  detenerLecturaVoz();
}

function detenerVozPixel() {
  detenerLecturaVoz();
}

function leerTextoConVoz(textoOClave) {
  if (!vozOn || !("speechSynthesis" in window)) return false;

  let textoBruto = "";
  if (textoOClave && Object.prototype.hasOwnProperty.call(DIALOGOS_PIXEL, textoOClave)) {
    textoBruto = DIALOGOS_PIXEL[textoOClave];
  } else if (typeof textoOClave === "string") {
    textoBruto = textoOClave;
  }

  const textoFinal = prepararTextoParaVoz(textoBruto);
  if (!textoFinal) return false;

  detenerLecturaVoz();

  const idActual = ++sesionVozId;
  const utterance = new SpeechSynthesisUtterance(textoFinal);
  const vozEspanola = elegirVozEspanola();

  if (vozEspanola) {
    utterance.voice = vozEspanola;
    utterance.lang = vozEspanola.lang;
  } else {
    utterance.lang = "es-ES";
  }

  utterance.rate = 0.92;
  utterance.pitch = 1.08;
  utterance.volume = 1;

  utterance.onstart = function () {
    if (idActual !== sesionVozId) return;
    textoPendienteAuto = "";
    actualizarIndicadorHabla(true);
  };

  utterance.onend = function () {
    if (idActual !== sesionVozId) return;
    actualizarIndicadorHabla(false);
  };

  utterance.onerror = function (evento) {
    if (idActual !== sesionVozId) return;
    actualizarIndicadorHabla(false);
    if (evento && (evento.error === "not-allowed" || evento.error === "interrupted") && vozOn) {
      textoPendienteAuto = textoFinal;
      esperarPrimerToque();
    }
  };

  try {
    if (window.speechSynthesis.paused) window.speechSynthesis.resume();
    window.speechSynthesis.speak(utterance);
  } catch (error) {
    actualizarIndicadorHabla(false);
    return false;
  }

  return true;
}

function leerDialogo(clave) {
  return leerTextoConVoz(clave);
}

function activarEscuchar() {
  document.querySelectorAll("[data-leer], #btn-pixel-voz, .btn-pixel-voz").forEach(function (boton) {
    boton.hidden = true;
    boton.style.display = "none";
    boton.setAttribute("aria-hidden", "true");
  });
}

/* ---- Pixel en un círculo, arriba a la derecha (mapa y actividades) ---- */
const VIDEOS_PIXEL = {
  idle:    "video/idle.mp4",
  acierto: "video/acierto.mp4",
  nivel:   "video/nivel completo.mp4",
  error:   "video/intentalo_otra_vez.mp4"
};

const REACCIONES_CON_SONIDO = false;
const PRIORIDAD_PIXEL = { idle: 0, acierto: 1, error: 1, nivel: 2 };
const videosPixel = {};
let reaccionActual = null;

function terminarReaccion() {
  if (!reaccionActual) return;
  const v = videosPixel[reaccionActual];
  reaccionActual = null;
  v.pause();
  v.classList.add("oculto");
  try { v.currentTime = 0; } catch (error) { /*aún no carga*/ }
}

function pixelReaccion(nombre) {
  sonarDiferido(nombre);
  const v = videosPixel[nombre];
  if (!v) return;
  if (reaccionActual && PRIORIDAD_PIXEL[reaccionActual] > PRIORIDAD_PIXEL[nombre]) return;
  if (reaccionActual) terminarReaccion();

  reaccionActual = nombre;
  v.muted = !(REACCIONES_CON_SONIDO && vozOn);
  try { v.currentTime = 0; } catch (error) { /*aún no carga*/ }
  v.classList.remove("oculto");
  const intento = v.play();
  if (intento && intento.catch) intento.catch(terminarReaccion);
}

function crearVideoPixel(nombre) {
  const v = document.createElement("video");
  v.className = "pixel-video" + (nombre === "idle" ? "" : " oculto");
  v.src = encodeURI(VIDEOS_PIXEL[nombre]);
  v.muted = true;
  v.defaultMuted = true;
  v.loop = (nombre === "idle");
  v.playsInline = true;
  v.preload = "auto";
  v.disablePictureInPicture = true;
  v.setAttribute("aria-hidden", "true");
  if (nombre !== "idle") {
    v.addEventListener("ended", terminarReaccion);
    v.addEventListener("error", terminarReaccion);
  }
  videosPixel[nombre] = v;
  return v;
}

function crearPixel() {
  if (document.getElementById("pixel-circulo")) return;
  document.body.classList.add("con-pixel");

  const estilo = document.createElement("style");
  estilo.textContent =
    ".pixel-circulo{position:fixed;top:0.6rem;right:0.8rem;z-index:4;width:4.2rem;height:4.2rem;overflow:hidden;" +
      "background:#e2f1fd url('img/pixel.png') 52% 14% / 180% no-repeat;" +
      "border:0.25rem solid #1a5fb4;border-radius:50%;box-shadow:0 0.2rem 0.5rem rgba(0,0,0,0.25);}" +
    ".pixel-video{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:cover;transform:scale(1.2);pointer-events:none;}" +
    ".pixel-video.oculto{visibility:hidden;}" +
    "body.con-pixel .interna{padding-top:5.3rem;}" +
    ".pixel-circulo.habla{animation:pixelHabla 0.9s ease-in-out infinite;}" +
    "@keyframes pixelHabla{0%,100%{box-shadow:0 0 0 0 rgba(255,201,51,0.95);}50%{box-shadow:0 0 0 0.6rem rgba(255,201,51,0);}}" +
    "@media (prefers-reduced-motion:reduce){.pixel-circulo.habla{animation:none;box-shadow:0 0 0 0.35rem #ffc933;}}" +
    "@media (max-width:640px){.pixel-circulo{width:3.4rem;height:3.4rem;top:0.4rem;right:0.5rem;}" +
      "body.con-pixel .interna{padding-top:4.4rem;}}" +
    "@media (max-height:560px){.pixel-circulo{width:3.2rem;height:3.2rem;top:0.4rem;right:0.6rem;}" +
      "body.con-pixel .interna{padding-top:4.2rem;}}";
  document.head.appendChild(estilo);

  document.body.insertAdjacentHTML("afterbegin",
    '<div id="pixel-circulo" class="pixel-circulo" role="img" aria-label="Pixel, tu amigo robot"></div>');
  const circulo = document.getElementById("pixel-circulo");

  const idle = crearVideoPixel("idle");
  idle.autoplay = true;
  circulo.appendChild(idle);
  const intento = idle.play();
  if (intento && intento.catch) {
    intento.catch(function () {
      document.addEventListener("pointerdown", function () { idle.play(); }, { once: true });
    });
  }
  ["acierto", "error", "nivel"].forEach(function (nombre) {
    circulo.appendChild(crearVideoPixel(nombre));
  });
}

/* ==========================================================
   DETECCIÓN Y LECTURA AUTOMÁTICA DEL CONTEXTO EN PANTALLA
   Separa claramente:
   1. Consignas (.consigna / #consigna): se leen UNA SOLA VEZ al
      entrar a la pantalla o cambiar de nivel/misión/desafío.
   2. Retroalimentación (#mensaje / .mensaje): lee ÚNICAMENTE el
      mensaje nuevo de retroalimentación (aciertos, errores, pistas,
      nivel ganado) SIN volver a repetir la consigna del nivel.
   3. Ventanas modales (Guía, Ayuda, Tutorial ¿Cómo?, Final).
   ========================================================== */
let ultimaConsignaLeida = "";
let ultimoMensajeLeido = "";

function obtenerTextoVisible(elemento) {
  if (!elemento) return "";
  if (elemento.hidden || elemento.getAttribute("aria-hidden") === "true") return "";
  const estilo = window.getComputedStyle(elemento);
  if (estilo.display === "none" || estilo.visibility === "hidden") return "";
  return (elemento.innerText || elemento.textContent || "").trim();
}

// Obtiene únicamente la consigna / indicación principal del nivel
function obtenerConsignaActual() {
  const partes = [];
  const selectoresConsigna = [
    ".consigna",
    "#consigna",
    "[data-consigna]"
  ];

  selectoresConsigna.forEach(function (selector) {
    document.querySelectorAll(selector).forEach(function (el) {
      const txt = obtenerTextoVisible(el);
      if (txt && !partes.includes(txt)) partes.push(txt);
    });
  });

  if (partes.length > 0) {
    return partes.join(". ");
  }

  // Respaldo por página si no existe elemento de consigna explícito
  const respaldosPorPagina = {
    inicio: [DIALOGOS_PIXEL.portada_titulo, DIALOGOS_PIXEL.portada_subtitulo, DIALOGOS_PIXEL.portada_aprende].join(". "),
    mapa: [DIALOGOS_PIXEL.mapa_titulo, DIALOGOS_PIXEL.mapa_consigna].join(". "),
    actividad1: [DIALOGOS_PIXEL.a1_titulo, DIALOGOS_PIXEL.a1_consigna_n1].join(". "),
    actividad2: [DIALOGOS_PIXEL.a2_titulo, DIALOGOS_PIXEL.a2_consigna_n1].join(". "),
    actividad3: [DIALOGOS_PIXEL.a3_titulo, DIALOGOS_PIXEL.a3_consigna_n1].join(". "),
    actividad4: [DIALOGOS_PIXEL.a4_titulo, DIALOGOS_PIXEL.a4_consigna_n1].join(". "),
    actividad5: [DIALOGOS_PIXEL.a5_titulo, DIALOGOS_PIXEL.a5_consigna].join(". "),
    actividad6: [DIALOGOS_PIXEL.a6_titulo, DIALOGOS_PIXEL.a6_msg_inicio].join(". ")
  };

  const tituloPagina = obtenerTextoVisible(document.getElementById("titulo-pagina") || document.querySelector("h1"));
  if (tituloPagina) return tituloPagina;

  return respaldosPorPagina[pagina] || "";
}

// Obtiene únicamente el mensaje de retroalimentación actual (#mensaje / .mensaje)
function obtenerMensajeRetroalimentacion() {
  const partes = [];
  document.querySelectorAll("#mensaje, .mensaje").forEach(function (el) {
    const txt = obtenerTextoVisible(el);
    if (txt && !partes.includes(txt)) partes.push(txt);
  });
  return partes.join(". ");
}

function leerAutomaticamentePantalla(forzar) {
  if (!vozOn || !("speechSynthesis" in window)) return;

  // 1. Si hay un modal abierto, leer el modal
  const dialogoAbierto = document.querySelector("dialog[open]");
  if (dialogoAbierto) {
    const textoModal = obtenerTextoVisible(dialogoAbierto);
    if (textoModal) {
      leerTextoConVoz(textoModal);
    }
    return;
  }

  // 2. Consigna de la pantalla o del nuevo nivel
  const consigna = obtenerConsignaActual();
  if (!consigna) return;
  if (!forzar && consigna === ultimaConsignaLeida) return;

  ultimaConsignaLeida = consigna;
  // Al cambiar de nivel, también reiniciamos el último mensaje leído y capturamos el mensaje inicial si existe
  const msgInicial = obtenerMensajeRetroalimentacion();
  ultimoMensajeLeido = msgInicial;

  leerTextoConVoz(consigna);
}

// Lee ÚNICAMENTE la retroalimentación cuando cambia (#mensaje / .mensaje), SIN repetir la consigna
function leerRetroalimentacionSiCambio() {
  if (!vozOn || !("speechSynthesis" in window)) return;
  if (document.querySelector("dialog[open]")) return;

  const msg = obtenerMensajeRetroalimentacion();
  if (!msg || msg === ultimoMensajeLeido) return;

  // Evitar leer textos neutros de selección repetitivos en cada clic si no son retroalimentación
  const mensajesNeutrosSeleccion = [
    DIALOGOS_PIXEL.a2_msg_elige,
    DIALOGOS_PIXEL.a3_msg_elige,
    DIALOGOS_PIXEL.a4_msg_elige,
    DIALOGOS_PIXEL.a5_msg_elige,
    DIALOGOS_PIXEL.a6_msg_elige
  ];
  if (mensajesNeutrosSeleccion.includes(msg)) {
    ultimoMensajeLeido = msg;
    return;
  }

  ultimoMensajeLeido = msg;
  leerTextoConVoz(msg);
}

// Observa cambios en:
// - Ventanas modales (<dialog open>)
// - Consigna del nivel (.consigna / #consigna) -> lee SOLO la consigna nueva
// - Retroalimentación (#mensaje / .mensaje) -> lee SOLO la retroalimentación nueva (sin repetir la consigna)
function observarCambiosAutomaticos() {
  if (typeof MutationObserver === "undefined") return;

  const observador = new MutationObserver(function (mutaciones) {
    if (!vozOn) return;

    let modalAbierto = false;
    let consignaCambio = false;
    let mensajeCambio = false;

    for (let i = 0; i < mutaciones.length; i++) {
      const m = mutaciones[i];
      if (m.type === "attributes" && m.target && m.target.tagName === "DIALOG" && m.target.hasAttribute("open")) {
        modalAbierto = true;
        break;
      }
      const nodo = m.target && m.target.nodeType === Node.TEXT_NODE ? m.target.parentElement : m.target;
      if (!nodo || !nodo.closest) continue;

      if (nodo.closest(".consigna, #consigna, [data-consigna]")) {
        consignaCambio = true;
      }
      if (nodo.closest("#mensaje, .mensaje")) {
        mensajeCambio = true;
      }
    }

    if (modalAbierto) {
      if (timerLecturaAuto) clearTimeout(timerLecturaAuto);
      timerLecturaAuto = setTimeout(function () {
        leerAutomaticamentePantalla(true);
      }, 80);
    } else if (consignaCambio) {
      if (timerLecturaAuto) clearTimeout(timerLecturaAuto);
      timerLecturaAuto = setTimeout(function () {
        leerAutomaticamentePantalla(false);
      }, 80);
    } else if (mensajeCambio) {
      if (timerLecturaAuto) clearTimeout(timerLecturaAuto);
      timerLecturaAuto = setTimeout(function () {
        leerRetroalimentacionSiCambio();
      }, 80);
    }
  });

  observador.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["open"]
  });
}

// Lectura automática de tarjetas del mapa al pasar sobre ellas o enfocarlas
function activarLecturaTarjetas() {
  document.querySelectorAll(".tarjeta-mapa, [data-dialogo]").forEach(function (tarjeta) {
    tarjeta.addEventListener("pointerenter", function () {
      if (!vozOn) return;
      const clave = tarjeta.dataset.dialogo;
      const texto = clave || obtenerTextoVisible(tarjeta);
      if (texto) leerTextoConVoz(texto);
    });
    tarjeta.addEventListener("focus", function () {
      if (!vozOn) return;
      const clave = tarjeta.dataset.dialogo;
      const texto = clave || obtenerTextoVisible(tarjeta);
      if (texto) leerTextoConVoz(texto);
    });
  });
}

// Detener inmediatamente la lectura al cambiar de pantalla, pestaña o salir de la página
window.addEventListener("pagehide", detenerLecturaVoz);
window.addEventListener("beforeunload", detenerLecturaVoz);
window.addEventListener("hashchange", detenerLecturaVoz);
window.addEventListener("popstate", detenerLecturaVoz);

/* ---- Arranque ---- */
if (pagina !== "inicio") crearBarra();
if (pagina === "mapa" || (pagina && pagina.indexOf("actividad") === 0)) crearPixel();
activarVentanas();
activarEscuchar();
cargarEfectos();
activarSonidosInterfaz();
activarLecturaTarjetas();
observarCambiosAutomaticos();

// Iniciar lectura automática UNA sola vez al entrar a la pantalla
window.addEventListener("DOMContentLoaded", function () {
  setTimeout(function () { leerAutomaticamentePantalla(false); }, 150);
});
if (document.readyState !== "loading") {
  setTimeout(function () { leerAutomaticamentePantalla(false); }, 150);
}