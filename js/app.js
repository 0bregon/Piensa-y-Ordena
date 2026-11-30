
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
   - Voz: la narración (Escuchar y, más adelante, Pixel)
   - Efectos: los sonidos de las actividades
   ========================================================== */
let musicaOn  = leer("musica", true);
let vozOn     = leer("voz", true);
let efectosOn = leer("efectos", true);

// Voz de Pixel (indicaciones de cada actividad)
let audioIndicaciones = null;
let botonVozPixel = null;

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
  if (document.hidden) musica.pause(); else iniciarMusica();
});

/* ---- Voz ---- */
function fijarVoz(valor) {
  vozOn = valor;
  guardar("voz", vozOn);
  if (!vozOn && "speechSynthesis" in window) { speechSynthesis.cancel(); if (typeof pixelDejaDeHablar === "function") pixelDejaDeHablar(); }
  if (!vozOn) detenerVozPixel();
  pintarBoton("btn-voz", vozOn, "Voz");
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
const BOTONES_CON_SONIDO = ".nav-btn, .boton-secundario, .boton-redondo, .tarjeta-mapa, .boton-volver, .btn-juego, .cerrar, .btn-pixel-voz";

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
    document.getElementById("ayuda").showModal();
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

/* ---- Ventanas (Guía y Ayuda) ---- */
function activarVentanas() {
  const btnGuia = document.getElementById("btn-guia");
  if (btnGuia) {
    btnGuia.addEventListener("click", function () {
      document.getElementById("guia").showModal();
    });
  }

  document.querySelectorAll("dialog").forEach(function (ventana) {
    ventana.querySelector(".cerrar").addEventListener("click", function () {
      ventana.close();
    });

    // Cerrar también al tocar fuera de la tarjeta
    ventana.addEventListener("click", function (evento) {
      if (evento.target === ventana) ventana.close();
    });
  });
}

/* ---- Narración: botón "Escuchar" ---- */
function activarEscuchar() {
  if (!("speechSynthesis" in window)) return;

  document.querySelectorAll("[data-leer]").forEach(function (boton) {
    boton.insertAdjacentHTML("afterbegin", icono("sonidoOn"));
    boton.hidden = false;

    boton.addEventListener("click", function () {
      fijarVoz(true);
      speechSynthesis.cancel();

      const texto = document.getElementById(boton.dataset.leer).innerText;
      const voz = new SpeechSynthesisUtterance(texto);
      voz.lang = "es";
      voz.rate = 0.9;
      const española = speechSynthesis.getVoices().find(function (v) {
        return v.lang.startsWith("es");
      });
      if (española) voz.voice = española;
      voz.onstart = function () { musica.volume = VOLUMEN_BAJO; };
      voz.onend = voz.onerror = function () { musica.volume = VOLUMEN_MUSICA; };
      speechSynthesis.speak(voz);
    });
  });
}

/* ---- Pixel en un círculo, arriba a la derecha (mapa y actividades) ---- */
/* ==========================================================
   PIXEL EN EL CÍRCULO: video de reposo (idle) y reacciones
   Si renombras un video, cambia solo su línea aquí.
   ========================================================== */
const VIDEOS_PIXEL = {
  idle:    "video/idle.mp4",
  acierto: "video/acierto.mp4",
  nivel:   "video/nivel completo.mp4",
  error:   "video/intentalo_otra_vez.mp4"
};

// false = los videos de reacción van siempre en silencio.
// true  = suenan, pero solo si el botón Voz está encendido.
const REACCIONES_CON_SONIDO = false;

// Una reacción más importante no se interrumpe por una menos importante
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

/* Las actividades la llaman así: pixelReaccion("acierto" | "error" | "nivel") */
function pixelReaccion(nombre) {
  detenerVozPixel();                                // si el niño actúa, Pixel deja de hablar
  sonarDiferido(nombre);                            // el efecto de sonido de esta reacción
  const v = videosPixel[nombre];
  if (!v) return;                                   // páginas sin círculo: no hace nada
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
  v.src = encodeURI(VIDEOS_PIXEL[nombre]);            // admite nombres con espacios
  v.muted = true;
  v.defaultMuted = true;
  v.loop = (nombre === "idle");
  v.playsInline = true;
  v.preload = "auto";
  v.disablePictureInPicture = true;
  v.setAttribute("aria-hidden", "true");
  if (nombre !== "idle") {
    v.addEventListener("ended", terminarReaccion);
    v.addEventListener("error", terminarReaccion);    // si el archivo no existe, no pasa nada
  }
  videosPixel[nombre] = v;
  return v;
}

function crearPixel() {
  document.body.classList.add("con-pixel");

  // El estilo va aquí mismo, así no hay que editar estilos.css
  const estilo = document.createElement("style");
  estilo.textContent =
    ".pixel-circulo{position:fixed;top:0.6rem;right:0.8rem;z-index:4;width:4.2rem;height:4.2rem;overflow:hidden;" +
      "background:#e2f1fd url('img/pixel.png') 52% 14% / 180% no-repeat;" +
      "border:0.25rem solid #1a5fb4;border-radius:50%;box-shadow:0 0.2rem 0.5rem rgba(0,0,0,0.25);}" +
    ".pixel-video{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:cover;transform:scale(1.2);pointer-events:none;}" +
    ".pixel-video.oculto{visibility:hidden;}" +
    "body.con-pixel .interna{padding-top:5.3rem;}" +
    "@media (max-width:640px){.pixel-circulo{width:3.4rem;height:3.4rem;top:0.4rem;right:0.5rem;}" +
      "body.con-pixel .interna{padding-top:4.4rem;}}" +
    "@media (max-height:560px){.pixel-circulo{width:3.2rem;height:3.2rem;top:0.4rem;right:0.6rem;}" +
      "body.con-pixel .interna{padding-top:4.2rem;}}";
  document.head.appendChild(estilo);

  document.body.insertAdjacentHTML("afterbegin",
    '<div id="pixel-circulo" class="pixel-circulo" role="img" aria-label="Pixel, tu amigo robot"></div>');
  const circulo = document.getElementById("pixel-circulo");

  // 1.º el idle, para que arranque ya; después las reacciones, ya cargadas y listas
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
   VOZ DE PIXEL: indicaciones de cada actividad
   Un botón abajo; Pixel solo habla si el niño lo toca.
   Sube cada audio a la carpeta "audio" con estos nombres.
   Si un audio no existe, el botón de esa actividad no aparece.
   ========================================================== */
const INDICACIONES_PIXEL = {
  actividad1: "audio/actividad1.mp3",
  actividad2: "audio/actividad2.mp3",
  actividad3: "audio/actividad3.mp3",
  actividad4: "audio/actividad4.mp3",
  actividad5: "audio/actividad5.mp3",
  actividad6: "audio/actividad6.mp3"
};

// Estado visual: música baja, círculo de Pixel "late" y el botón cambia a "Detener"
function marcarHabla(habla) {
  musica.volume = habla ? VOLUMEN_BAJO : VOLUMEN_MUSICA;
  const circulo = document.getElementById("pixel-circulo");
  if (circulo) circulo.classList.toggle("habla", habla);
  if (botonVozPixel) {
    botonVozPixel.setAttribute("aria-pressed", String(habla));
    botonVozPixel.querySelector(".btn-pixel-texto").textContent = habla ? "Detener" : "Escuchar a Pixel";
  }
}

function detenerVozPixel() {
  if (!audioIndicaciones || audioIndicaciones.paused) return;
  audioIndicaciones.pause();
  try { audioIndicaciones.currentTime = 0; } catch (error) { /*aún no carga*/ }
  marcarHabla(false);
}

function alternarVozPixel() {
  if (!audioIndicaciones) return;
  if (!audioIndicaciones.paused) { detenerVozPixel(); return; }

  fijarVoz(true);                                   // tocar el botón enciende la Voz
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  terminarReaccion();
  try { audioIndicaciones.currentTime = 0; } catch (error) { /*aún no carga*/ }
  marcarHabla(true);
  const intento = audioIndicaciones.play();
  if (intento && intento.catch) intento.catch(function () { marcarHabla(false); });
}

function montarBotonVozPixel(ruta) {
  const estilo = document.createElement("style");
  estilo.textContent =
    ".btn-pixel-voz{position:fixed;left:50%;bottom:calc(var(--alto-barra,4.6rem) + 0.7rem);transform:translateX(-50%);z-index:4;" +
      "display:flex;align-items:center;gap:0.5rem;padding:0.55rem 1.3rem;font:inherit;font-size:1.05rem;font-weight:bold;color:#fff;" +
      "background:var(--naranja-oscuro,#c2530a);border:0;border-bottom:0.25rem solid #8f3806;border-radius:2rem;cursor:pointer;" +
      "box-shadow:0 0.2rem 0.6rem rgba(0,0,0,0.3);}" +
    ".btn-pixel-voz .icono{width:1.5rem;height:1.5rem;}" +
    ".btn-pixel-voz[aria-pressed=\"true\"]{background:var(--azul,#1a5fb4);border-bottom-color:var(--azul-oscuro,#134a8e);}" +
    ".btn-pixel-voz:active{transform:translateX(-50%) translateY(0.15rem);}" +
    ".btn-pixel-voz:focus-visible{outline:0.3rem solid var(--tinta,#222);outline-offset:0.15rem;}" +
    "body.con-voz-pixel .interna{padding-bottom:5.5rem;}" +
    ".pixel-circulo.habla{animation:pixel-habla 1s ease-in-out infinite;}" +
    "@keyframes pixel-habla{0%,100%{box-shadow:0 0 0 0 rgba(26,95,180,0.55);}50%{box-shadow:0 0 0 0.6rem rgba(26,95,180,0);}}" +
    "@media (max-width:640px){.btn-pixel-voz{font-size:0.95rem;padding:0.45rem 1rem;}}";
  document.head.appendChild(estilo);

  audioIndicaciones = new Audio(ruta);
  audioIndicaciones.preload = "auto";
  audioIndicaciones.addEventListener("ended", function () { marcarHabla(false); });
  audioIndicaciones.addEventListener("error", function () { marcarHabla(false); });
  window.addEventListener("pagehide", detenerVozPixel);

  document.body.classList.add("con-voz-pixel");
  document.body.insertAdjacentHTML("beforeend",
    '<button type="button" id="btn-pixel-voz" class="btn-pixel-voz" aria-pressed="false">' +
      icono("sonidoOn") + '<span class="btn-pixel-texto">Escuchar a Pixel</span></button>');
  botonVozPixel = document.getElementById("btn-pixel-voz");
  botonVozPixel.addEventListener("click", alternarVozPixel);

  // El botón flota justo encima de la barra de navegación, sea cual sea su alto
  function medirBarra() {
    const barra = document.getElementById("barra");
    if (barra) document.documentElement.style.setProperty("--alto-barra", barra.offsetHeight + "px");
  }
  medirBarra();
  window.addEventListener("resize", medirBarra);
  window.addEventListener("load", medirBarra);
}

function crearBotonVozPixel() {
  const ruta = INDICACIONES_PIXEL[pagina];
  if (!ruta) return;
  // Solo aparece si el audio de esta actividad existe
  fetch(ruta, { method: "HEAD" })
    .then(function (respuesta) { if (respuesta.ok) montarBotonVozPixel(ruta); })
    .catch(function () { /* sin audio, sin botón */ });
}

/* ==========================================================
   VOZ DE PIXEL (voz del navegador)
   Dice las indicaciones SOLO cuando el niño toca el botón.
   Obedece al botón Voz de la barra.
   ========================================================== */
let pixelHablando = false;

// Elige la voz en español que mejor suene (prefiere español latino y voces "naturales")
function elegirVozEspanola() {
  const voces = speechSynthesis.getVoices().filter(function (v) {
    return v.lang.toLowerCase().replace("_", "-").startsWith("es");
  });
  if (!voces.length) return null;
  const prioridad = ["es-419", "es-mx", "es-us", "es-co", "es-pa", "es-ar", "es-cl", "es-pe", "es-es"];
  function puntos(v) {
    const i = prioridad.indexOf(v.lang.toLowerCase().replace("_", "-"));
    let p = i === -1 ? 0 : 20 - i;
    if (/natural|online|google/i.test(v.name)) p += 30;
    return p;
  }
  return voces.sort(function (a, b) { return puntos(b) - puntos(a); })[0];
}

// Qué dice Pixel: la indicación del nivel; si la página no tiene, el mensaje del juego
function textoDeIndicaciones() {
  const fuentes = [document.querySelector(".consigna"), document.getElementById("mensaje"), document.getElementById("titulo-pagina")];
  for (let i = 0; i < fuentes.length; i++) {
    const texto = fuentes[i] ? (fuentes[i].innerText || fuentes[i].textContent || "").trim() : "";
    if (texto) return texto;
  }
  return "";
}

function pintarBotonPixelVoz() {
  const boton = document.getElementById("btn-pixel-voz");
  if (!boton) return;
  boton.setAttribute("aria-pressed", String(pixelHablando));
  boton.querySelector("span").textContent = pixelHablando ? "Detener" : "Escuchar a Pixel";
  const circulo = document.getElementById("pixel-circulo");
  if (circulo) circulo.classList.toggle("habla", pixelHablando);
}

function pixelDejaDeHablar() {
  pixelHablando = false;
  musica.volume = VOLUMEN_MUSICA;
  pintarBotonPixelVoz();
}

function alternarVozPixel() {
  if (pixelHablando) { speechSynthesis.cancel(); pixelDejaDeHablar(); return; }

  const texto = textoDeIndicaciones();
  if (!texto) return;
  fijarVoz(true);                       // si la voz estaba apagada, el niño la pidió: se enciende
  speechSynthesis.cancel();

  const dicho = new SpeechSynthesisUtterance(texto);
  const voz = elegirVozEspanola();
  if (voz) { dicho.voice = voz; dicho.lang = voz.lang; } else { dicho.lang = "es"; }
  dicho.rate = 0.9;
  dicho.pitch = 1.1;
  dicho.onstart = function () {
    pixelHablando = true;
    musica.volume = VOLUMEN_BAJO;
    pintarBotonPixelVoz();
  };
  dicho.onend = dicho.onerror = pixelDejaDeHablar;
  speechSynthesis.speak(dicho);
}

function ajustarAltoBarra() {
  const barra = document.getElementById("barra");
  if (barra) document.documentElement.style.setProperty("--alto-barra", barra.offsetHeight + "px");
}

function crearBotonVozPixel() {
  if (!("speechSynthesis" in window)) return;
  document.body.classList.add("con-voz-pixel");

  const estilo = document.createElement("style");
  estilo.textContent =
    ".btn-pixel-voz{position:fixed;right:0.8rem;bottom:calc(var(--alto-barra,5rem) + 0.7rem);z-index:4;" +
      "display:flex;align-items:center;gap:0.5rem;padding:0.55rem 1.1rem;font:inherit;font-weight:bold;font-size:1.1rem;" +
      "color:#fff;background:var(--azul,#1a5fb4);border:0.2rem solid var(--borde,#12294a);border-radius:2rem;" +
      "box-shadow:0 0.2rem 0.5rem rgba(0,0,0,0.25);cursor:pointer;}" +
    ".btn-pixel-voz svg{width:1.5rem;height:1.5rem;fill:currentColor;stroke:currentColor;}" +
    ".btn-pixel-voz[aria-pressed='true']{background:#e8730f;}" +
    "body.con-voz-pixel .interna{padding-bottom:5.5rem;}" +
    ".pixel-circulo.habla{animation:pixelHabla 0.9s ease-in-out infinite;}" +
    "@keyframes pixelHabla{0%,100%{box-shadow:0 0 0 0 rgba(255,201,51,0.95);}50%{box-shadow:0 0 0 0.6rem rgba(255,201,51,0);}}" +
    "@media (prefers-reduced-motion:reduce){.pixel-circulo.habla{animation:none;box-shadow:0 0 0 0.35rem #ffc933;}}";
  document.head.appendChild(estilo);

  document.body.insertAdjacentHTML("beforeend",
    '<button type="button" id="btn-pixel-voz" class="btn-pixel-voz" aria-pressed="false" ' +
      'aria-label="Escuchar las indicaciones de Pixel">' + icono("sonidoOn") + '<span>Escuchar a Pixel</span></button>');
  document.getElementById("btn-pixel-voz").addEventListener("click", alternarVozPixel);

  ajustarAltoBarra();
  window.addEventListener("resize", ajustarAltoBarra);
  window.addEventListener("pagehide", function () { speechSynthesis.cancel(); });
}

/* ---- Arranque ---- */
if (pagina !== "inicio") crearBarra();
if (pagina === "mapa" || pagina.indexOf("actividad") === 0) crearPixel();
if (pagina.indexOf("actividad") === 0) crearBotonVozPixel();
activarVentanas();
activarEscuchar();
cargarEfectos();
activarSonidosInterfaz();
if (pagina.indexOf("actividad") === 0) crearBotonVozPixel();
