/* ============================================================
   Loot Counter · voice.js
   - Parser de comandos en español (es-PE) con variantes naturales.
   - Reconocimiento continuo con reinicio automático y deduplicación.
   - Síntesis de voz breve.
   Sin dependencias externas.
   ============================================================ */

(function (global) {
  'use strict';

  var LC = global.LootCounter = global.LootCounter || {};
  var DEDUPE_WINDOW_MS = 1800;
  var START_TIMEOUT_MS = 15000;

  /* ------------------------ Normalización ------------------------ */

  function normalizeText(text) {
    var value = String(text == null ? '' : text).toLowerCase();
    if (typeof value.normalize === 'function') {
      value = value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }
    return value
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\ba garre\b/g, 'agarre')
      .replace(/\ba garro\b/g, 'agarro')
      .replace(/\bre inicio\b/g, 'reinicio')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* ------------------------ Números en español ------------------------ */

  var UNITS = {
    cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4,
    cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9
  };

  var TEENS = {
    diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15,
    dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19
  };

  var VEINTIS = {
    veintiuno: 21, veintiun: 21, veintiuna: 21, veintidos: 22,
    veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26,
    veintisiete: 27, veintiocho: 28, veintinueve: 29
  };

  var TENS = {
    veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50,
    sesenta: 60, setenta: 70, ochenta: 80, noventa: 90
  };

  var HUNDREDS = {
    cien: 100, ciento: 100,
    doscientos: 200, doscientas: 200,
    trescientos: 300, trescientas: 300,
    cuatrocientos: 400, cuatrocientas: 400,
    quinientos: 500, quinientas: 500,
    seiscientos: 600, seiscientas: 600,
    setecientos: 700, setecientas: 700,
    ochocientos: 800, ochocientas: 800,
    novecientos: 900, novecientas: 900
  };

  function own(object, key) {
    return Object.prototype.hasOwnProperty.call(object, key);
  }

  function parseBelowHundred(tokens, index) {
    var token = tokens[index];
    if (!token) return null;

    if (own(TEENS, token)) {
      return { value: TEENS[token], next: index + 1 };
    }

    if (own(VEINTIS, token)) {
      return { value: VEINTIS[token], next: index + 1 };
    }

    if (own(TENS, token)) {
      var value = TENS[token];
      var next = index + 1;

      if (tokens[next] === 'y') next++;

      if (tokens[next] && own(UNITS, tokens[next])) {
        var unit = UNITS[tokens[next]];
        if (unit > 0) {
          value += unit;
          next++;
        }
      }

      return { value: value, next: next };
    }

    if (own(UNITS, token)) {
      return { value: UNITS[token], next: index + 1 };
    }

    return null;
  }

  function parseNumberAt(tokens, index) {
    var token = tokens[index];
    if (!token) return null;

    if (/^\d+$/.test(token)) {
      return { value: parseInt(token, 10), next: index + 1 };
    }

    if (own(HUNDREDS, token)) {
      var value = HUNDREDS[token];
      var next = index + 1;
      var below = parseBelowHundred(tokens, next);
      if (below) {
        value += below.value;
        next = below.next;
      }
      return { value: value, next: next };
    }

    return parseBelowHundred(tokens, index);
  }

  function extractNumber(text) {
    var tokens = normalizeText(text).split(' ');
    for (var i = 0; i < tokens.length; i++) {
      var parsed = parseNumberAt(tokens, i);
      if (parsed && parsed.value > 0) {
        return {
          value: Math.min(parsed.value, 9999),
          index: i,
          text: tokens.slice(i, parsed.next).join(' ')
        };
      }
    }
    return null;
  }

  // Comando corto: el enunciado completo es solo un número, opcionalmente
  // seguido de "cofre"/"cofres". Se exige que no sobre ninguna palabra para
  // no convertir frases como «hoy llevo 3 cofres» en un comando de suma.
  function parseBareAdd(norm) {
    var tokens = norm.split(' ').filter(Boolean);
    if (!tokens.length) return 0;

    var parsed = parseNumberAt(tokens, 0);
    if (!parsed) return 0;

    var next = parsed.next;
    if (next < tokens.length) {
      if (tokens[next] !== 'cofre' && tokens[next] !== 'cofres') return 0;
      next++;
    }

    if (next !== tokens.length) return 0;
    if (!parsed.value || parsed.value < 1) return 0;

    return Math.min(parsed.value, 9999);
  }

  /* ------------------------ Parser de comandos ------------------------ */

  var RE_NEW_DAY_DIRECT = /\b(nuevo dia|dia nuevo|nueva jornada|reset diario|reinicio diario)\b/;
  var RE_NEW_DAY_STATS = /\b(borra|borrar|reinicia|reiniciar|reset\w*|limpia|limpiar) (las )?estadisticas\b/;
  var RE_NEW_DAY_CONTEXT = /\b(dia|diario|jornada)\b/;
  var RE_NEW_DAY_VERB = /\b(nuevo|nueva|reinici\w*|reset\w*|borra\w*|limpia\w*|comenz\w*|empez\w*|inici\w*|cambiar|terminar|finalizar|cerrar|siguiente)\b/;

  var RE_UNDO = /\b(deshac\w*|deshaz\w*|revert\w*|reviert\w*|anul\w*|corrige)\b/;
  var RE_UNDO_PHRASE = /\b(cancelar|quita|borra|elimina) (el |la )?ultim[oa]\b/;

  var RE_COUNT_WORD = /\b(cuant\w*|numero|total)\b|\bcomo voy\b/;
  var RE_MATCH = /\b(partida|partidas|ronda|rondas|match|matches)\b/;
  var RE_CHEST = /\bcofres?\b/;
  var RE_TODAY = /\b(hoy|dia|diario|jornada)\b/;
  var RE_VOY = /\bvoy\b/;

  var RE_RESET = /\b(reinici\w*|reset|nueva partida|partida nueva|otra partida|siguiente partida|nueva ronda|otra ronda|siguiente ronda|nuevo match|otro match|fin de partida)\b/;
  var RE_RESET_CONTEXT = /\b(termin\w*|finaliz\w*|cerr\w*|acab\w*)\b/;
  var RE_RESET_FRESH = /\b(empezar|comenzar|iniciar) (de nuevo|de cero|otra vez)\b/;

  var RE_ADD = /\b(agarre|agarro|agarra|agarrar|cogi|coji|coger|consegui|consigo|conseguir|encontre|encuentro|encontrar|abri|abro|abrir|tome|tomo|tomar|suma|sumar|sume|sumo|sumale|sumame|agrega|agregue|agregar|agregale|agregame|agrego|anota|anote|anotar|anotale|anotame|anoto|registra|registre|registrar|registrale|registrame|registro|anade|anadi|anadir|anadele|anademe|aumenta|aumentar|aumentale|sube|subir|subele|saque|saquee|lootie|lootee|looteo|lootear|recogi|recojo|recoger|obtuve|obtengo|obtener|gane|gano|ganar|conte|contar)\b/;

  var RE_SUB = /\b(elimina|elimine|elimino|eliminar|eliminame|eliminale|quita|quite|quito|quitar|quitale|quitame|resta|reste|resto|restar|restale|restame|remueve|remover|remueveme|borra|borrar|borrale|borrame|descuenta|descontar|descuentame|baja|bajar|bajame|bajale|reduce|reducir|reduceme|saca|sacar|menos)\b/;

  function firstMatchIndex(regex, text) {
    var match = regex.exec(text);
    return match ? match.index : Infinity;
  }

  function parseCommand(text) {
    var norm = normalizeText(text);
    if (!norm) return null;

    var result = {
      raw: String(text == null ? '' : text).trim(),
      normalized: norm,
      type: '',
      amount: 0
    };

    // 1) Nuevo día (debe ir antes que "Reinicio")
    if (
      RE_NEW_DAY_DIRECT.test(norm) ||
      RE_NEW_DAY_STATS.test(norm) ||
      (RE_NEW_DAY_CONTEXT.test(norm) && RE_NEW_DAY_VERB.test(norm))
    ) {
      result.type = 'newDay';
      return result;
    }

    // 2) Deshacer
    if (RE_UNDO.test(norm) || RE_UNDO_PHRASE.test(norm)) {
      result.type = 'undo';
      return result;
    }

    var countWord = RE_COUNT_WORD.test(norm);
    var mentionsMatch = RE_MATCH.test(norm);
    var mentionsChest = RE_CHEST.test(norm);
    var mentionsToday = RE_TODAY.test(norm);
    var mentionsVoy = RE_VOY.test(norm);

    // 3) ¿Cuántas partidas llevo?
    if (
      mentionsMatch &&
      (countWord || /\bjugad\w*/.test(norm) || /\bllevo\b/.test(norm) || /\btengo\b/.test(norm)) &&
      !mentionsChest &&
      !mentionsVoy
    ) {
      result.type = 'matches';
      return result;
    }

    // 4) ¿Cuántos voy? / consulta de la partida actual
    var asksCurrent =
      /\bcomo voy\b/.test(norm) ||
      (/\bcuant\w*\b/.test(norm) && mentionsVoy) ||
      (mentionsMatch && (mentionsChest || /\besta\b/.test(norm) || /\ben curso\b/.test(norm)));

    if (asksCurrent) {
      result.type = 'current';
      return result;
    }

    // 5) ¿Cuántos cofres llevo? / total del día
    var asksToday =
      countWord ||
      /\bcofres? (de|del) hoy\b/.test(norm) ||
      /\bcofres? (de|del) dia\b/.test(norm) ||
      /\btotal (de|del) (hoy|dia)\b/.test(norm) ||
      /\bcomo (vamos|estamos)\b/.test(norm);

    if (asksToday) {
      result.type = 'today';
      return result;
    }

    // 6) Reinicio / finalizar partida
    if (
      RE_RESET.test(norm) ||
      (RE_MATCH.test(norm) && RE_RESET_CONTEXT.test(norm)) ||
      RE_RESET_FRESH.test(norm)
    ) {
      result.type = 'reset';
      return result;
    }

    // 7) Sumar / restar cofres
    var addIndex = firstMatchIndex(RE_ADD, norm);
    var subIndex = firstMatchIndex(RE_SUB, norm);

    if (addIndex === Infinity && subIndex === Infinity) {
      // Última opción: decir solo «1», «2» o «cuatro cofres» también suma.
      // Solo se acepta si toda la frase es el número (y, quizá, "cofres").
      var bareAmount = parseBareAdd(norm);
      if (!bareAmount) return null;
      result.type = 'add';
      result.amount = bareAmount;
      return result;
    }

    var number = extractNumber(norm);
    if (!number) return null;

    result.amount = number.value;
    result.type = addIndex <= subIndex ? 'add' : 'subtract';
    return result;
  }

  /* ------------------------ Controlador de voz ------------------------ */

  function VoiceController(options) {
    this.options = options || {};
    this.lang = this.options.lang || 'es-PE';
    this.SpeechRecognition = global.SpeechRecognition || global.webkitSpeechRecognition || null;
    this.recognition = null;
    this.enabled = false;
    this.running = false;
    this.starting = false;
    this.status = 'idle';
    this.statusDetail = '';
    this.retryTimer = null;
    this.watchdog = null;
    this.startupTimer = null;
    this.lastStartAt = 0;
    this.lastInterimAt = 0;
    this.cooldownUntil = 0;
    this.recent = new Map();
    this.voices = [];
    this._voicesBound = false;

    this._buildRecognition();
    this._setupVoices();
  }

  VoiceController.prototype.isSupported = function () {
    return !!this.SpeechRecognition;
  };

  VoiceController.prototype._setStatus = function (code, detail) {
    this.status = code;
    this.statusDetail = detail || '';
    if (typeof this.options.onStatus === 'function') {
      try {
        this.options.onStatus(code, this.statusDetail);
      } catch (error) {
        if (global.console) global.console.error(error);
      }
    }
  };

  VoiceController.prototype._buildRecognition = function () {
    if (!this.SpeechRecognition) {
      this._setStatus('unsupported');
      return;
    }

    var self = this;

    try {
      var recognition = new this.SpeechRecognition();
      recognition.lang = this.lang;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 3;

      recognition.onstart = function () {
        self.running = true;
        self.starting = false;
        self._clearStartupTimer();
        self._setStatus('listening');
      };

      recognition.onresult = function (event) {
        self._handleResult(event);
      };

      recognition.onerror = function (event) {
        self._handleError(event);
      };

      recognition.onend = function () {
        self._handleEnd();
      };

      this.recognition = recognition;
    } catch (error) {
      this.recognition = null;
      this._setStatus('unsupported', error && error.message);
    }
  };

  VoiceController.prototype._handleResult = function (event) {
    var finals = [];
    var interim = '';

    for (var i = event.resultIndex; i < event.results.length; i++) {
      var result = event.results[i];
      if (!result) continue;

      if (result.isFinal) {
        finals.push(result);
      } else if (result[0]) {
        interim += ' ' + result[0].transcript;
      }
    }

    var now = Date.now();
    if (interim.trim() && now - this.lastInterimAt > 100) {
      this.lastInterimAt = now;
      if (typeof this.options.onInterim === 'function') {
        try {
          this.options.onInterim(interim.trim());
        } catch (error) {
          if (global.console) global.console.error(error);
        }
      }
    }

    for (var f = 0; f < finals.length; f++) {
      var finalResult = finals[f];
      var chosenText = '';
      var chosenCommand = null;

      // Se prueban las alternativas del reconocimiento: si la primera
      // no es un comando, puede que la segunda sí lo sea.
      for (var a = 0; a < finalResult.length; a++) {
        var alternative = finalResult[a];
        if (!alternative || !alternative.transcript) continue;
        var transcript = alternative.transcript.trim();
        if (!transcript) continue;

        var command = parseCommand(transcript);
        if (command) {
          chosenText = transcript;
          chosenCommand = command;
          break;
        }
        if (!chosenText) chosenText = transcript;
      }

      if (!chosenText) continue;

      var key = normalizeText(chosenText);
      var lastSeen = this.recent.get(key);

      // Evita ejecutar dos veces el mismo comando por resultados
      // repetidos del reconocimiento.
      if (lastSeen && now - lastSeen < DEDUPE_WINDOW_MS) continue;
      this.recent.set(key, now);

      if (this.recent.size > 40) {
        this.recent.forEach(function (time, storedKey) {
          if (now - time > 12000) this.recent.delete(storedKey);
        }, this);
      }

      if (typeof this.options.onResult === 'function') {
        try {
          this.options.onResult(chosenText, chosenCommand, { at: now });
        } catch (error) {
          if (global.console) global.console.error(error);
        }
      }
    }
  };

  VoiceController.prototype._handleError = function (event) {
    var code = (event && event.error) || 'error';
    this._clearStartupTimer();

    if (code === 'not-allowed' || code === 'service-not-allowed') {
      this.enabled = false;
      this.running = false;
      this.starting = false;
      this._clearTimers();
      this._setStatus('denied', 'Permiso de micrófono denegado');
      if (typeof this.options.onEnabledChange === 'function') {
        try {
          this.options.onEnabledChange(false);
        } catch (error) {
          if (global.console) global.console.error(error);
        }
      }
      return;
    }

    if (code === 'audio-capture') {
      this._setStatus('no-mic', 'No se detectó un micrófono');
      this.cooldownUntil = Date.now() + 3000;
      this._scheduleRestart(3000);
      return;
    }

    if (code === 'network') {
      this._setStatus('network', 'El servicio de voz no está disponible');
      this.cooldownUntil = Date.now() + 3000;
      this._scheduleRestart(3000);
      return;
    }

    if (code === 'no-speech') {
      // Silencio: el reinicio lo maneja onend.
      return;
    }

    if (code === 'aborted') {
      if (!this.enabled) this._setStatus('idle');
      return;
    }

    this._setStatus('error', code);
    this.cooldownUntil = Date.now() + 2000;
    this._scheduleRestart(2000);
  };

  VoiceController.prototype._handleEnd = function () {
    this.running = false;
    this.starting = false;
    this._clearStartupTimer();

    if (this.enabled) {
      this._setStatus('restarting');
      this._scheduleRestart(400);
    } else {
      this._setStatus('idle');
    }
  };

  VoiceController.prototype._startRecognition = function () {
    if (!this.enabled || !this.recognition) return;
    if (this.running || this.starting) return;

    var now = Date.now();
    if (now < this.cooldownUntil) {
      this._scheduleRestart(this.cooldownUntil - now);
      return;
    }
    if (now - this.lastStartAt < 300) {
      this._scheduleRestart(350);
      return;
    }

    this.starting = true;
    this.lastStartAt = now;
    this._armStartupTimer();

    try {
      this.recognition.start();
    } catch (error) {
      this.starting = false;
      this._clearStartupTimer();

      if (error && error.name === 'NotAllowedError') {
        this.enabled = false;
        this._clearTimers();
        this._setStatus('denied', 'Permiso de micrófono denegado');
        if (typeof this.options.onEnabledChange === 'function') {
          this.options.onEnabledChange(false);
        }
      } else if (error && error.name === 'InvalidStateError') {
        this._scheduleRestart(700);
      } else {
        this._scheduleRestart(1200);
      }
    }
  };

  VoiceController.prototype._scheduleRestart = function (delay) {
    if (!this.enabled) return;
    if (this.retryTimer) clearTimeout(this.retryTimer);

    var self = this;
    this.retryTimer = setTimeout(function () {
      self.retryTimer = null;
      self._startRecognition();
    }, Math.max(250, delay || 400));
  };

  VoiceController.prototype._startWatchdog = function () {
    if (this.watchdog) return;
    var self = this;

    // Chrome puede detener el reconocimiento en segundo plano o tras
    // silencios largos. El watchdog lo reactiva si queda inactivo.
    this.watchdog = setInterval(function () {
      if (!self.enabled) return;
      if (!self.running && !self.starting) {
        self._startRecognition();
      }
    }, 8000);
  };

  VoiceController.prototype._armStartupTimer = function () {
    var self = this;
    this._clearStartupTimer();
    this.startupTimer = setTimeout(function () {
      self.startupTimer = null;
      if (!self.enabled || self.running) return;
      if (self.status !== 'starting' && self.status !== 'restarting') return;

      // Si el navegador nunca dispara onstart ni onerror, la interfaz se
      // quedaría para siempre en «Activando». Se corta y se pide reintentar.
      self.enabled = false;
      self.starting = false;
      if (self.recognition) {
        try { self.recognition.abort(); } catch (error) { /* ya detenido */ }
      }
      self._clearTimers();
      self._setStatus('timeout', 'El reconocimiento no inició. Revisa el permiso del micrófono y pulsa de nuevo.');
      if (typeof self.options.onEnabledChange === 'function') {
        try { self.options.onEnabledChange(false); } catch (error) { /* UI */ }
      }
    }, START_TIMEOUT_MS);
  };

  VoiceController.prototype._clearStartupTimer = function () {
    if (this.startupTimer) {
      clearTimeout(this.startupTimer);
      this.startupTimer = null;
    }
  };

  VoiceController.prototype._clearTimers = function () {
    this._clearStartupTimer();
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.watchdog) {
      clearInterval(this.watchdog);
      this.watchdog = null;
    }
  };

  VoiceController.prototype.start = function () {
    if (!this.recognition) {
      this._setStatus('unsupported');
      return false;
    }

    if (this.enabled && (this.running || this.starting)) return true;

    this.enabled = true;
    this.cooldownUntil = 0;
    this._setStatus('starting');
    this._startWatchdog();
    this._startRecognition();
    return true;
  };

  VoiceController.prototype.stop = function () {
    this.enabled = false;
    this.starting = false;
    this._clearTimers();

    if (this.recognition) {
      try {
        this.recognition.abort();
      } catch (error) {
        // El reconocimiento pudo haberse detenido por su cuenta.
      }
    }

    this.running = false;
    this._setStatus('idle');
  };

  VoiceController.prototype.toggle = function () {
    if (this.enabled) {
      this.stop();
      return false;
    }
    return this.start();
  };

  VoiceController.prototype.restart = function () {
    this.stop();
    return this.start();
  };

  VoiceController.prototype.speak = function (text, overrides) {
    if (!text) return false;
    var options = overrides || {};
    if (
      !options.force &&
      typeof this.options.isSpeechEnabled === 'function' &&
      !this.options.isSpeechEnabled()
    ) {
      return false;
    }
    if (!global.speechSynthesis || typeof global.SpeechSynthesisUtterance !== 'function') {
      return false;
    }

    try {
      var synth = global.speechSynthesis;
      if (synth.speaking || synth.pending) synth.cancel();
      if (synth.paused && typeof synth.resume === 'function') synth.resume();

      var utterance = new global.SpeechSynthesisUtterance(String(text));
      utterance.lang = this.lang;
      utterance.rate = options.rate != null && isFinite(options.rate)
        ? options.rate
        : (typeof this.options.getRate === 'function' ? this.options.getRate() : 1);
      utterance.volume = options.volume != null && isFinite(options.volume)
        ? options.volume
        : (typeof this.options.getVolume === 'function' ? this.options.getVolume() : 1);

      var voice = this._pickVoice(options.voiceURI);
      if (voice) utterance.voice = voice;

      synth.speak(utterance);
      return true;
    } catch (error) {
      return false;
    }
  };

  VoiceController.prototype._setupVoices = function () {
    if (!global.speechSynthesis) return;

    var self = this;
    var update = function () {
      try {
        self.voices = global.speechSynthesis.getVoices().slice();
      } catch (error) {
        self.voices = [];
      }
      if (typeof self.options.onVoicesChanged === 'function') {
        try {
          self.options.onVoicesChanged(self.getSpanishVoices());
        } catch (error) {
          if (global.console) global.console.error(error);
        }
      }
    };

    update();

    if (typeof global.speechSynthesis.addEventListener === 'function' && !this._voicesBound) {
      this._voicesBound = true;
      global.speechSynthesis.addEventListener('voiceschanged', update);
    } else {
      global.speechSynthesis.onvoiceschanged = update;
    }
  };

  VoiceController.prototype.getSpanishVoices = function () {
    var voices = this.voices.filter(function (voice) {
      return /^es([-_]|$)/i.test(voice.lang || '');
    });

    var rank = function (voice) {
      var lang = (voice.lang || '').toLowerCase().replace('_', '-');
      if (lang === 'es-pe') return 0;
      if (lang === 'es-419') return 1;
      if (lang === 'es-mx') return 2;
      if (lang === 'es-us') return 3;
      if (lang === 'es-es') return 4;
      return 5;
    };

    voices.sort(function (a, b) {
      var diff = rank(a) - rank(b);
      if (diff !== 0) return diff;
      return (a.name || '').localeCompare(b.name || '');
    });

    return voices;
  };

  VoiceController.prototype._pickVoice = function (voiceURIOverride) {
    var desired = typeof voiceURIOverride === 'string' ? voiceURIOverride : '';
    if (!desired && typeof this.options.getVoiceURI === 'function') {
      try {
        desired = this.options.getVoiceURI() || '';
      } catch (error) {
        desired = '';
      }
    }

    if (desired) {
      for (var i = 0; i < this.voices.length; i++) {
        if (this.voices[i].voiceURI === desired) return this.voices[i];
      }
    }

    var spanish = this.getSpanishVoices();
    return spanish.length ? spanish[0] : null;
  };

  LC.Voice = {
    VoiceController: VoiceController,
    parseCommand: parseCommand,
    normalize: normalizeText,
    extractNumber: extractNumber,
    isSupported: function () {
      return !!(global.SpeechRecognition || global.webkitSpeechRecognition);
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
