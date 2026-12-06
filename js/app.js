/* ============================================================
   Loot Counter · app.js
   Inicialización, eventos de interfaz, configuración, modo
   compacto y conexión entre voz, contadores y estadísticas.
   ============================================================ */

(function (global) {
  'use strict';

  var LC = global.LootCounter;
  var state = null;
  var counter = null;
  var voice = null;
  var els = {};
  var currentView = 'home';
  var lastCommandDisplay = 'Di «Agarré 3»';
  var toastTimer = null;
  var interimTimer = null;
  var confirmResolve = null;
  var storageWarned = false;
  var midnightTimer = null;
  var lastCountCommand = { type: '', amount: 0, at: 0 };
  var micDevices = [];
  var micDiagnosticToken = 0;
  var voiceArmed = false;
  var micTest = {
    starting: false,
    stream: null,
    context: null,
    source: null,
    analyser: null,
    data: null,
    raf: null,
    timer: null,
    heard: false
    
  };
  var key = null;

  var STATUS_META = {
    idle: { status: 'Inactivo', tone: '', label: 'Activar micrófono', hint: 'Pulsa el micrófono y acepta el permiso. Di «Agarré 3» o solo «3».', compact: 'Mic off' },
    starting: { status: 'Activando', tone: 'is-warn', label: 'Activando micrófono…', hint: 'Acepta el permiso del micrófono si el navegador lo pide.', compact: 'Mic…' },
    listening: { status: 'Escuchando', tone: 'is-listening', label: 'Micrófono activo', hint: 'Escuchando comandos… di «Agarré 3» o solo «3»', compact: 'Mic on' },
    restarting: { status: 'Reconectando', tone: 'is-warn', label: 'Reconectando micrófono…', hint: 'Recuperando la escucha…', compact: 'Mic…' },
    denied: { status: 'Sin permiso', tone: 'is-error', label: 'Micrófono bloqueado', hint: 'Permite el micrófono en el navegador', compact: 'Mic ✕' },
    'no-mic': { status: 'Sin micrófono', tone: 'is-error', label: 'No se detecta micrófono', hint: 'Conecta un micrófono y vuelve a intentar', compact: 'Mic ✕' },
    network: { status: 'Sin conexión de voz', tone: 'is-error', label: 'Voz sin conexión', hint: 'El servicio de voz no responde; reintentando', compact: 'Mic ✕' },
    error: { status: 'Error de voz', tone: 'is-error', label: 'Error del micrófono', hint: 'Se reintentará automáticamente', compact: 'Mic ✕' },
    timeout: { status: 'Sin respuesta', tone: 'is-error', label: 'La voz no inició', hint: 'Pulsa el micrófono para reintentar', compact: 'Mic ✕' },
    unsupported: { status: 'No compatible', tone: 'is-warn', label: 'Voz no compatible', hint: 'Usa Chrome o Edge para comandos de voz', compact: 'Sin voz' }
  };

  function byId(id) {
    return document.getElementById(id);
  }

  function setText(node, value) {
    if (node) node.textContent = String(value);
  }

  function formatNumber(value) {
    return LC.Statistics.formatNumber(value);
  }

  function saveState() {
    if (!state) return false;
    var ok = LC.Storage.save(state);
    if (!ok && !storageWarned) {
      storageWarned = true;
      showToast('No se pudo guardar en este navegador. Los datos podrían perderse al cerrar.', 'error');
    }
    return ok;
  }

  function showToast(message, type) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.className = 'toast is-visible' + (type ? ' is-' + type : '');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      els.toast.classList.remove('is-visible');
    }, 3200);
  }

  function bump(node) {
    if (!node) return;
    node.classList.remove('is-bumping');
    // Reinicia la animación aunque lleguen comandos seguidos.
    void node.offsetWidth;
    node.classList.add('is-bumping');
  }

  /* ------------------------ Inicialización ------------------------ */

  function init() {
    state = LC.Storage.load();
    counter = new LC.Counter(state);

    var initialRollover = counter.rolloverIfNeeded(new Date());
    if (initialRollover.changed) {
      LC.Storage.save(state);
    }

    cacheElements();
    LC.Statistics.init();
    bindEvents();
    setCompact(state.settings.compact, false);
    initVoice();
    switchView('home', { noRender: true });
    renderAll();
    setupWatchers();
    changeKey();
    

    if (!LC.Storage.isAvailable()) {
      setTimeout(function () {
        showToast('LocalStorage no está disponible. La app funciona, pero no podrá recordar tus datos.', 'error');
      }, 900);
    }

    if (initialRollover.changed) {
      setTimeout(function () {
        var msg = initialRollover.archived
          ? 'Nuevo día detectado. Se archivaron ' + formatNumber(initialRollover.archived.total) + ' cofres y los contadores volvieron a cero.'
          : 'Nuevo día detectado. Contadores reiniciados.';
        showToast(msg, 'success');
      }, 800);
    }

    // No se inicia el micrófono automáticamente: Chrome y otros navegadores
    // exigen un gesto del usuario (clic) para arrancar el reconocimiento.
    // Si se llamaba a start() desde un temporizador, la interfaz podía
    // quedarse para siempre en «Activando». El primer clic en el botón del
    // micrófono es ahora el que solicita permiso y arranca la escucha.
  }



  function cacheElements() {
    els = {
      tabs: Array.prototype.slice.call(document.querySelectorAll('.tab')),
      views: Array.prototype.slice.call(document.querySelectorAll('[data-view-panel]')),

      micToggle: byId('micToggle'),
      micIconUse: byId('micIconUse'),
      micLabel: byId('micLabel'),
      micHint: byId('micHint'),
      micStatus: byId('micStatus'),
      micStatusText: byId('micStatusText'),
      liveTranscript: byId('liveTranscript'),
      micTestLink: byId('micTestLink'),
      micDiagnostic: byId('micDiagnostic'),
      lastCommandWrap: byId('lastCommandWrap'),
      lastCommandText: byId('lastCommandText'),
      lastCommandAction: byId('lastCommandAction'),

      matchCount: byId('matchCount'),
      currentMatchNumber: byId('currentMatchNumber'),
      matchStateBadge: byId('matchStateBadge'),
      dayCount: byId('dayCount'),
      dayMatchesBadge: byId('dayMatchesBadge'),
      goalInline: byId('goalInline'),
      dayProgressMini: byId('dayProgressMini'),

      progressCard: byId('progressCard'),
      progressValue: byId('progressValue'),
      goalValue: byId('goalValue'),
      progressPct: byId('progressPct'),
      progressBar: byId('progressBar'),
      progressFill: byId('progressFill'),
      progressText: byId('progressText'),
      progressMessage: byId('progressMessage'),
      progressMessageText: byId('progressMessageText'),
      editGoalBtn: byId('editGoalBtn'),

      quickMatches: byId('quickMatches'),
      quickMatchesSub: byId('quickMatchesSub'),
      quickBest: byId('quickBest'),
      quickAvg: byId('quickAvg'),

      undoBtn: byId('undoBtn'),
      resetBtn: byId('resetBtn'),

      compactToggle: byId('compactToggle'),
      settingsToggle: byId('settingsToggle'),
      compactMic: byId('compactMic'),
      compactMicText: byId('compactMicText'),
      compactMatch: byId('compactMatch'),
      compactDay: byId('compactDay'),
      compactMatches: byId('compactMatches'),
      compactProgressFill: byId('compactProgressFill'),
      compactLast: byId('compactLast'),

      toast: byId('toast'),
      confirmDialog: byId('confirmDialog'),
      confirmTitle: byId('confirmTitle'),
      confirmMessage: byId('confirmMessage'),
      confirmAccept: byId('confirmAccept'),
      confirmCancel: byId('confirmCancel'),

      settingsDialog: byId('settingsDialog'),
      settingsForm: byId('settingsForm'),
      settingsClose: byId('settingsClose'),
      settingsCancel: byId('settingsCancel'),
      settingsSave: byId('settingsSave'),
      goalInput: byId('goalInput'),
      micSelect: byId('micSelect'),
      micRefreshBtn: byId('micRefreshBtn'),
      micTestBtn: byId('micTestBtn'),
      micTestPanel: byId('micTestPanel'),
      micTestStatus: byId('micTestStatus'),
      micLevelBar: byId('micLevelBar'),
      micSettingsDiagnostic: byId('micSettingsDiagnostic'),
      speakToggle: byId('speakToggle'),
      voiceSelect: byId('voiceSelect'),
      rateRange: byId('rateRange'),
      rateValue: byId('rateValue'),
      volumeRange: byId('volumeRange'),
      volumeValue: byId('volumeValue'),
      compactToggleSetting: byId('compactToggleSetting'),
      testVoice: byId('testVoice'),
      exportBtn: byId('exportBtn'),
      importBtn: byId('importBtn'),
      importFile: byId('importFile'),
      newDayBtn: byId('newDayBtn'),
      eraseBtn: byId('eraseBtn'),
      inputCount: byId('inputCount')
    };
  }

  function initVoice() {
    voice = new LC.Voice.VoiceController({
      lang: 'es-PE',
      onStatus: function (code) {
        if (code === 'denied' || code === 'timeout') voiceArmed = false;
        updateMicUI();
        if (code === 'denied') {
          if (state.settings.voiceEnabled) {
            state.settings.voiceEnabled = false;
            saveState();
          }
          showToast('Micrófono bloqueado. Revisa el permiso del sitio en el navegador.', 'error');
        } else if (code === 'timeout') {
          if (state.settings.voiceEnabled) {
            state.settings.voiceEnabled = false;
            saveState();
          }
          showToast('La voz no inició. Pulsa el micrófono para reintentar o prueba la entrada en Configuración.', 'error');
        }
      },
      onResult: handleVoiceResult,
      onInterim: handleInterim,
      onVoicesChanged: function (voices) {
        populateVoiceSelect(voices);
      },
      onEnabledChange: function (enabled) {
        state.settings.voiceEnabled = enabled;
        saveState();
        updateMicUI();
      },
      isSpeechEnabled: function () {
        return state.settings.speakReplies;
      },
      getRate: function () {
        return state.settings.rate;
      },
      getVolume: function () {
        return state.settings.volume;
      },
      getVoiceURI: function () {
        return state.settings.voiceURI;
      }
    });

    updateMicUI();
  }
  

  function setupWatchers() {
    scheduleMidnight();
    setInterval(checkDay, 30000);

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      checkDay();
      ensureVoiceRunning();
    });

    global.addEventListener('focus', function () {
      checkDay();
      ensureVoiceRunning();
    });

    global.addEventListener('beforeunload', function () {
      stopMicTest('');
      saveState();
    });

    if (global.navigator && global.navigator.mediaDevices &&
        typeof global.navigator.mediaDevices.addEventListener === 'function') {
      global.navigator.mediaDevices.addEventListener('devicechange', function () {
        if (els.settingsDialog && els.settingsDialog.open) {
          refreshMicDevices(false);
        }
      });
    }

    // Sincroniza dos ventanas abiertas (por ejemplo, panel y modo compacto).
    global.addEventListener('storage', function (event) {
      if (event.key !== LC.Storage.STORAGE_KEY || !event.newValue) return;
      try {
        var next = LC.Storage.load();
        var nextCounter = new LC.Counter(next);
        var changed = nextCounter.rolloverIfNeeded(new Date());
        state = next;
        counter = nextCounter;
        if (changed) LC.Storage.save(state);
        setCompact(state.settings.compact, false);
        renderAll();
      } catch (error) {
        // Si el estado de la otra ventana no es válido, se conserva el local.
      }
    });
  }

  function scheduleMidnight() {
    if (midnightTimer) clearTimeout(midnightTimer);
    var now = new Date();
    var next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 2, 0);
    var wait = Math.max(1000, next.getTime() - now.getTime());
    midnightTimer = setTimeout(function () {
      checkDay();
      scheduleMidnight();
    }, wait);
  }

  function checkDay() {
    if (!counter) return;
    var result = counter.rolloverIfNeeded(new Date());
    if (!result.changed) return;

    saveState();
    renderAll();

    var msg = result.archived
      ? 'Nuevo día iniciado. Se archivaron ' + formatNumber(result.archived.total) + ' cofres del día anterior.'
      : 'Nuevo día iniciado. Contadores reiniciados.';
    showToast(msg, 'success');
  }

  function ensureVoiceRunning() {
    // Solo se reanuda si el usuario ya activó el micrófono en esta página.
    // Un arranque automático sin gesto puede quedar bloqueado en «Activando».
    if (
      voiceArmed &&
      state.settings.voiceEnabled &&
      voice &&
      LC.Voice.isSupported() &&
      !voice.enabled
    ) {
      voice.start();
    }
  }

  /* ------------------------ Eventos ------------------------ */

  function bindEvents() {

    document.addEventListener('click', function (event) {
      var target = event.target;
      if (!target || !target.closest) return;

      var actionEl = target.closest('[data-action]');
      if (actionEl) {
        handleAction(actionEl.getAttribute('data-action'));
        return;
      }

      var addEl = target.closest('[data-add]');
      if (addEl) {
        applyAdd(Number(addEl.getAttribute('data-add')), 'manual');
        return;
      }

      var subEl = target.closest('[data-sub]');
      if (subEl) {
        applySubtract(Number(subEl.getAttribute('data-sub')), 'manual');
        return;
      }

      var viewEl = target.closest('[data-view]');
      if (viewEl) {
        switchView(viewEl.getAttribute('data-view'));
      }
    });

    // // IMPLEMENTACIÓN CORREGIDA: Usamos mouseup y detectamos los botones 3 y 4
    // document.addEventListener('keydown', function (event) {
    //   // event.button === 3 (Atrás / Botón lateral inferior)
    //   // event.button === 4 (Adelante / Botón lateral superior)
    //   if (event.key === 'x' || event.button === 'x') {
    //     event.preventDefault();
    //     applyAdd(1, 'mouse');
    //   }
    // });
    
    // // Evitar que el navegador retroceda o avance de página al presionarlos
    // document.addEventListener('keydown', function (event) {
    //   if (event.button === 'x' || event.button === 'x') {
    //     event.preventDefault();
    //   }
    // });

    if (els.micToggle) {
      els.micToggle.addEventListener('click', toggleVoice);
    }

    if (els.micTestLink) {
      els.micTestLink.addEventListener('click', function () {
        openSettings(false);
        refreshMicDevices(false);
        startMicTest();
      });
    }

    if (els.micSelect) {
      els.micSelect.addEventListener('change', function () {
        state.settings.micDeviceId = els.micSelect.value;
        saveState();
        stopMicTest('Dispositivo cambiado. Pulsa «Probar micrófono» para comprobarlo.');
        updateMicDiagnostic();
      });
    }

    if (els.micRefreshBtn) {
      els.micRefreshBtn.addEventListener('click', async function () {
        els.micRefreshBtn.disabled = true;
        var ok = await refreshMicDevices(true);
        els.micRefreshBtn.disabled = false;
        if (ok) showToast('Lista de micrófonos actualizada.', 'success');
      });
    }

    if (els.micTestBtn) {
      els.micTestBtn.addEventListener('click', function () {
        if (micTest.stream || micTest.starting) {
          stopMicTest('Prueba detenida.');
        } else {
          startMicTest();
        }
      });
    }

    if (els.settingsDialog) {
      els.settingsDialog.addEventListener('close', function () {
        stopMicTest('');
        if (els.micTestPanel) els.micTestPanel.hidden = true;
      });
    }

    if (els.compactToggle) {
      els.compactToggle.addEventListener('click', function () {
        setCompact(!state.settings.compact, true);
        renderAll();
      });
    }

    if (els.settingsToggle) {
      els.settingsToggle.addEventListener('click', function () {
        openSettings(false);
      });
    }

    if (els.editGoalBtn) {
      els.editGoalBtn.addEventListener('click', function () {
        openSettings(true);
      });
    }

    if (els.settingsClose) els.settingsClose.addEventListener('click', closeSettings);
    if (els.settingsCancel) els.settingsCancel.addEventListener('click', closeSettings);
    if (els.settingsForm) {
      els.settingsForm.addEventListener('submit', saveSettings);
    }

    if (els.rateRange) {
      els.rateRange.addEventListener('input', function () {
        els.rateValue.textContent = Number(els.rateRange.value).toFixed(2) + '×';
      });
    }

    if (els.volumeRange) {
      els.volumeRange.addEventListener('input', function () {
        els.volumeValue.textContent = Math.round(Number(els.volumeRange.value) * 100) + '%';
      });
    }

    if (els.testVoice) {
      els.testVoice.addEventListener('click', testVoice);
    }

    if (els.exportBtn) els.exportBtn.addEventListener('click', exportData);
    if (els.importBtn) {
      els.importBtn.addEventListener('click', function () {
        if (els.importFile) els.importFile.click();
      });
    }
    if (els.importFile) {
      els.importFile.addEventListener('change', function () {
        var file = els.importFile.files && els.importFile.files[0];
        if (file) importData(file);
      });
    }
    if (els.newDayBtn) {
      els.newDayBtn.addEventListener('click', async function () {
        var ok = await askConfirm({
          title: 'Reiniciar el día',
          message: 'Se archivará el día actual en el historial y los contadores volverán a cero. El objetivo diario se conserva.',
          confirmLabel: 'Reiniciar día',
          danger: false
        });
        if (!ok) return;
        applyNewDay('manual');
        closeSettings();
      });
    }
    if (els.eraseBtn) {
      els.eraseBtn.addEventListener('click', async function () {
        var ok = await askConfirm({
          title: '¿Borrar todos los datos?',
          message: 'Se eliminarán el total actual, las partidas, el historial, el objetivo y la configuración de este navegador. Esta acción no se puede deshacer.',
          confirmLabel: 'Borrar todo',
          danger: true
        });
        if (!ok) return;
        LC.Storage.clear();
        global.location.reload();
      });
    }

    if (els.confirmAccept) {
      els.confirmAccept.addEventListener('click', function () {
        resolveConfirm(true);
      });
    }
    if (els.confirmCancel) {
      els.confirmCancel.addEventListener('click', function () {
        resolveConfirm(false);
      });
    }
    if (els.confirmDialog) {
      els.confirmDialog.addEventListener('close', function () {
        if (confirmResolve) {
          var resolve = confirmResolve;
          confirmResolve = null;
          resolve(false);
        }
      });
    }

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && els.settingsDialog && els.settingsDialog.open) {
        closeSettings();
      }
    });

    if (window.electronAPI) {
      window.electronAPI.onSumarContador(function () {
        applyAdd(1, 'macro');
      });
    }
    var switchKey = document.getElementById('stop-key'); 
    // 2. LUEGO VERIFICAMOS QUE EXISTA EN LA PÁGINA Y QUE ELECTRON ESTÉ ACTIVO
    if(switchKey && window.electronAPI){
       
      switchKey.addEventListener('click', () => {
        
        
        var inputKey = document.getElementById('inputCount')
        const isActive = switchKey.getAttribute('aria-pressed') === 'true';
        const newState = !isActive;
        
        switchKey.setAttribute('aria-pressed', newState);
        
        if(newState){
          inputKey.disabled = false;
        }else{
          inputKey.disabled = true;

        }
        
        const obj = {
          state : newState,
          key: inputKey.value
        }

        window.electronAPI.desactivarContador(obj);
      });
      
    }
  }

function handleAction(action) {
  switch (action) {
    case 'mic-toggle':
      toggleVoice();
      break;
    case 'compact-exit':
      setCompact(false, true);
      renderAll();
      break;
    case 'settings':
      openSettings(false);
      break;
    case 'undo':
      applyUndo('manual');
      break;
    case 'reset':
      applyReset('manual');
      break;
    // NUEVA ACCIÓN PARA LIMPIAR EL CONTADOR
    case 'clear-match':
      applyClearMatch('manual');
      break;
    case 'new-day':
      applyNewDay('manual');
      break;
    default:
      break;
  }
}





function changeKey(){

  if(els.inputCount){

    let keyOld = els.inputCount.value;

    els.inputCount.addEventListener('input',()=>{

      let keyLatest = els.inputCount.value;
      var switchKey = document.getElementById('stop-key');
      const isActive = switchKey.getAttribute('aria-pressed') === 'true';

      if(keyLatest !== keyOld){
        
        
        const objKeys = {

        valorActual: keyLatest,
        valorAntiguo: keyOld,
        state : isActive
      }
        window.electronAPI.changeKeyCount(objKeys)

        keyOld = keyLatest
      }

      
      
    })
  }
}

// NUEVA FUNCIÓN PARA LIMPIAR LA PARTIDA ACTUAL
function applyClearMatch(source) {
  var result = counter.clearCurrentMatch();
  if (result.ok) {
    saveState();
    renderAll();
    showToast('Contador de partida reiniciado a 0.', 'success');
  }
  return result;
}

  /* ------------------------ Micrófono ------------------------ */

  function isOperaBrowser() {
    var ua = (global.navigator && global.navigator.userAgent) || '';
    return /\bOPR\//.test(ua);
  }

  function toggleVoice() {
    if (!LC.Voice.isSupported()) {
      showToast('Este navegador no admite reconocimiento de voz. Usa Chrome o Edge actualizado.', 'error');
      return;
    }

    if (voice.status === 'timeout') {
      // Tras un arranque sin respuesta se reintenta desde el mismo clic.
      state.settings.voiceEnabled = true;
      saveState();
      voiceArmed = true;
      voice.restart();
      updateMicUI();
      showToast('Reintentando el micrófono…');
      return;
    }

    if (voice.enabled) {
      voiceArmed = false;
      voice.stop();
      state.settings.voiceEnabled = false;
      saveState();
      updateMicUI();
      showToast('Micrófono desactivado.');
      return;
    }

    state.settings.voiceEnabled = true;
    voiceArmed = true;
    saveState();
    voice.start();
    updateMicUI();
  }

  function updateMicUI() {
    var supported = LC.Voice.isSupported();
    var currentStatus = voice ? voice.status : (supported ? 'idle' : 'unsupported');
    var meta = STATUS_META[currentStatus] || STATUS_META.idle;
    var enabled = voice ? voice.enabled : false;
    var listening = currentStatus === 'listening';
    var error = meta.tone === 'is-error';
    var detail = voice && voice.statusDetail ? voice.statusDetail : '';

    document.body.classList.toggle('body-listening', listening);
    document.body.classList.toggle('body-error', error);

    if (els.micStatus) {
      els.micStatus.className = 'status-pill' + (meta.tone ? ' ' + meta.tone : '');
      setText(els.micStatusText, meta.status);
    }

    var label = meta.label;
    var hint = meta.hint;
    if (currentStatus === 'idle' && enabled) {
      label = 'Micrófono en pausa';
      hint = 'Pulsa para reanudar la escucha';
    }

    setText(els.micLabel, supported ? label : 'Voz no compatible');
    setText(els.micHint, supported ? hint : 'Usa Chrome o Edge para comandos de voz');

    // Opera expone la API como marcador de posición, pero no incluye el
    // servicio de voz de Chrome. Se avisa sin bloquear los controles manuales.
    if (isOperaBrowser() && !listening && !enabled && currentStatus !== 'timeout') {
      label = 'Voz limitada en Opera';
      hint = 'Opera no incluye el servicio de voz de Chrome. Usa Chrome o Edge para dictar; aquí puedes contar con los botones.';
      setText(els.micLabel, label);
      setText(els.micHint, hint);
    }

    if (els.micDiagnostic) {
      var showDiagnostic = !!detail && (error || currentStatus === 'timeout');
      els.micDiagnostic.hidden = !showDiagnostic;
      if (showDiagnostic) setText(els.micDiagnostic, 'Detalle: ' + detail);
    }

    if (els.micToggle) {
      els.micToggle.setAttribute('aria-pressed', String(enabled));
      els.micToggle.title = enabled ? 'Desactivar micrófono' : 'Activar micrófono';
    }

    if (els.micIconUse) {
      var activeIcon = enabled && currentStatus !== 'denied' && currentStatus !== 'no-mic';
      els.micIconUse.setAttribute('href', activeIcon ? '#i-mic' : '#i-mic-off');
    }

    if (els.compactMic) {
      els.compactMic.setAttribute('aria-pressed', String(enabled));
    }
    setText(els.compactMicText, supported ? meta.compact : 'Sin voz');
  }

  function handleInterim(text) {
    var norm = LC.Voice.normalize(text);
    if (!norm || norm === 'ok' || norm === 'okay' || norm === 'o k') return;

    if (els.liveTranscript) {
      els.liveTranscript.textContent = 'Escuchando: «' + text + '»';
    }
    if (els.compactLast) {
      els.compactLast.textContent = '«' + text + '»';
    }

    if (interimTimer) clearTimeout(interimTimer);
    interimTimer = setTimeout(clearInterim, 1800);
  }

  function clearInterim() {
    if (interimTimer) {
      clearTimeout(interimTimer);
      interimTimer = null;
    }
    if (els.liveTranscript) els.liveTranscript.textContent = '';
    if (els.compactLast) els.compactLast.textContent = lastCommandDisplay;
  }

  function handleVoiceResult(text, command) {
    clearInterim();

    // El ruido ambiental y la propia voz "OK" no se muestran como
    // comandos: solo interesa el último comando reconocido.
    if (!command) return;

    // Protección extra: el reconocimiento a veces devuelve la misma
    // orden con otra transcripción ("agarré 3" / "agarre tres").
    if (command.type === 'add' || command.type === 'subtract') {
      var now = Date.now();
      if (
        lastCountCommand.type === command.type &&
        lastCountCommand.amount === command.amount &&
        now - lastCountCommand.at < 900
      ) {
        return;
      }
      lastCountCommand = { type: command.type, amount: command.amount, at: now };
    }

    setLastCommand(text, describeCommand(command));

    switch (command.type) {
      case 'add': {
        // Sumar no responde «OK»: la confirmación visual es suficiente y
        // así la voz no se solapa con el siguiente comando.
        applyAdd(command.amount, 'voice');
        break;
      }

      case 'subtract': {
        var subResult = applySubtract(command.amount, 'voice');
        if (subResult.ok) {
          speak('OK');
        } else {
          speak('No hay cofres');
        }
        break;
      }

      case 'reset': {
        applyReset('voice');
        speak('OK');
        break;
      }

      case 'undo': {
        var undoResult = applyUndo('voice');
        speak(undoResult.ok ? 'OK' : 'No hay nada que deshacer');
        break;
      }

      case 'newDay': {
        applyNewDay('voice');
        speak('OK');
        break;
      }

      case 'current': {
        speak('Llevas ' + counter.getSummary().currentMatch + ' cofres en esta partida');
        break;
      }

      case 'today': {
        speak('Hoy llevas ' + counter.getDayTotal() + ' cofres');
        break;
      }

      case 'matches': {
        var count = counter.getMatchesCount();
        speak('Llevas ' + count + (count === 1 ? ' partida hoy' : ' partidas hoy'));
        break;
      }

      default:
        break;
    }
  }

  function describeCommand(command) {
    switch (command.type) {
      case 'add': return '+' + command.amount;
      case 'subtract': return '−' + command.amount;
      case 'current': return 'Partida actual';
      case 'today': return 'Total de hoy';
      case 'matches': return 'Partidas';
      case 'reset': return 'Partida guardada';
      case 'undo': return 'Deshecho';
      case 'newDay': return 'Nuevo día';
      default: return '';
    }
  }

  function setLastCommand(text, action) {
    if (els.lastCommandWrap) els.lastCommandWrap.hidden = false;
    setText(els.lastCommandText, '“' + text + '”');
    setText(els.lastCommandAction, action);
    lastCommandDisplay = '“' + text + '”' + (action ? ' · ' + action : '');
    if (els.compactLast) els.compactLast.textContent = lastCommandDisplay;
  }

  function speak(text) {
    if (voice) voice.speak(text);
  }

  /* ------------------------ Micrófono: selección y prueba ------------------------ */

  function micErrorText(error) {
    var name = error && error.name ? error.name : '';
    if (name === 'NotAllowedError' || name === 'SecurityError') {
      return 'Permiso de micrófono bloqueado. Pulsa el candado de la barra de direcciones y permite el micrófono.';
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return 'No se encontró ningún micrófono conectado.';
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return 'El micrófono está en uso por otra aplicación o Windows lo bloqueó.';
    }
    if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
      return 'El micrófono seleccionado ya no está disponible. Actualiza la lista y elige otro.';
    }
    if (!global.isSecureContext) {
      return 'El micrófono requiere HTTPS o localhost. Abre la app desde un servidor local.';
    }
    return 'No se pudo abrir el micrófono' + (error && error.message ? ': ' + error.message : '.');
  }

  function permissionLabel(value) {
    if (value === 'granted') return 'concedido';
    if (value === 'denied') return 'bloqueado';
    if (value === 'prompt') return 'pendiente (pulsa Permitir)';
    return 'desconocido';
  }

  function updateMicDiagnostic() {
    var token = ++micDiagnosticToken;
    var secure = global.isSecureContext ? 'sí' : 'no (usa HTTPS o localhost)';
    var api = LC.Voice.isSupported() ? 'disponible' : 'no disponible';
    var inputs = micDevices.length
      ? micDevices.length + (micDevices.length === 1 ? ' entrada' : ' entradas')
      : 'sin entradas visibles';
    var selected = 'predeterminado';
    if (els.micSelect && els.micSelect.selectedIndex >= 0) {
      selected = els.micSelect.options[els.micSelect.selectedIndex].textContent;
    }

    var base = 'Contexto seguro: ' + secure +
      ' · API de voz: ' + api +
      ' · Micrófonos: ' + inputs +
      ' · Selección: ' + selected;

    setText(els.micSettingsDiagnostic, base + ' · Permiso: consultando…');

    if (!global.navigator || !global.navigator.permissions ||
        typeof global.navigator.permissions.query !== 'function') {
      setText(els.micSettingsDiagnostic, base + ' · Permiso: no consultable');
      return;
    }

    try {
      global.navigator.permissions.query({ name: 'microphone' }).then(function (status) {
        if (token !== micDiagnosticToken) return;
        setText(els.micSettingsDiagnostic, base + ' · Permiso: ' + permissionLabel(status.state));
      }).catch(function () {
        if (token !== micDiagnosticToken) return;
        setText(els.micSettingsDiagnostic, base + ' · Permiso: no consultable');
      });
    } catch (error) {
      setText(els.micSettingsDiagnostic, base + ' · Permiso: no consultable');
    }
  }

  function populateMicSelect() {
    if (!els.micSelect) return;

    var wanted = (state && state.settings ? state.settings.micDeviceId : '') || '';
    var select = els.micSelect;
    select.textContent = '';

    var auto = document.createElement('option');
    auto.value = '';
    auto.textContent = 'Micrófono predeterminado del sistema/navegador';
    select.appendChild(auto);

    var seen = Object.create(null);
    for (var i = 0; i < micDevices.length; i++) {
      var device = micDevices[i];
      if (!device || !device.deviceId || seen[device.deviceId]) continue;
      seen[device.deviceId] = true;
      var option = document.createElement('option');
      option.value = device.deviceId;
      option.textContent = device.label || ('Micrófono ' + (i + 1));
      select.appendChild(option);
    }

    select.value = wanted;
    if (select.value !== wanted) {
      select.value = '';
      if (state && state.settings) state.settings.micDeviceId = '';
    }
  }

  async function refreshMicDevices(askPermission) {
    if (!global.navigator || !global.navigator.mediaDevices ||
        typeof global.navigator.mediaDevices.enumerateDevices !== 'function') {
      setText(els.micSettingsDiagnostic, 'Este navegador no permite enumerar micrófonos. Usa Chrome o Edge.');
      return false;
    }

    if (askPermission) {
      if (!global.navigator.mediaDevices.getUserMedia) {
        setText(els.micSettingsDiagnostic, 'Este navegador no permite abrir el micrófono.');
        return false;
      }
      try {
        var stream = await global.navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        stream.getTracks().forEach(function (track) { track.stop(); });
      } catch (error) {
        var message = micErrorText(error);
        setText(els.micSettingsDiagnostic, message);
        showToast(message, 'error');
        return false;
      }
    }

    try {
      var devices = await global.navigator.mediaDevices.enumerateDevices();
      micDevices = devices.filter(function (device) {
        return device && device.kind === 'audioinput' && device.deviceId;
      });
    } catch (error) {
      setText(els.micSettingsDiagnostic, 'No se pudo leer la lista de micrófonos: ' + micErrorText(error));
      return false;
    }

    populateMicSelect();
    updateMicDiagnostic();
    return true;
  }

  function stopMicTest(message) {
    if (micTest.raf) {
      cancelAnimationFrame(micTest.raf);
      micTest.raf = null;
    }
    if (micTest.timer) {
      clearTimeout(micTest.timer);
      micTest.timer = null;
    }
    if (micTest.source) {
      try { micTest.source.disconnect(); } catch (error) { /* ya desconectado */ }
      micTest.source = null;
    }
    if (micTest.stream) {
      micTest.stream.getTracks().forEach(function (track) {
        try { track.stop(); } catch (error) { /* ya detenido */ }
      });
      micTest.stream = null;
    }
    if (micTest.context) {
      try {
        if (micTest.context.state !== 'closed') micTest.context.close();
      } catch (error) { /* contexto ya cerrado */ }
      micTest.context = null;
    }

    micTest.analyser = null;
    micTest.data = null;
    micTest.starting = false;
    micTest.heard = false;

    if (els.micLevelBar) els.micLevelBar.style.width = '0%';
    if (els.micTestBtn) {
      els.micTestBtn.disabled = false;
      els.micTestBtn.textContent = 'Probar micrófono';
    }
    if (message) setText(els.micTestStatus, message);
  }

  function loopMicLevel() {
    if (!micTest.analyser || !micTest.data) return;

    micTest.analyser.getByteTimeDomainData(micTest.data);
    var sum = 0;
    for (var i = 0; i < micTest.data.length; i++) {
      var sample = (micTest.data[i] - 128) / 128;
      sum += sample * sample;
    }
    var rms = Math.sqrt(sum / micTest.data.length);
    var level = Math.min(100, Math.round(rms * 320));

    if (els.micLevelBar) els.micLevelBar.style.width = level + '%';
    if (level > 3) micTest.heard = true;

    if (els.micTestStatus) {
      if (level > 3) {
        setText(els.micTestStatus, 'Micrófono funcionando: se detecta sonido (' + level + '%).');
      } else if (micTest.heard) {
        setText(els.micTestStatus, 'Micrófono funcionando. Habla de nuevo para ver el nivel.');
      } else {
        setText(els.micTestStatus, 'Micrófono abierto. Habla ahora…');
      }
    }

    micTest.raf = requestAnimationFrame(loopMicLevel);
  }

  async function startMicTest() {
    if (micTest.starting || micTest.stream) return;

    if (els.micTestPanel) els.micTestPanel.hidden = false;

    if (!global.isSecureContext) {
      var secureMessage = 'El micrófono requiere HTTPS o localhost. Abre la app desde un servidor local.';
      setText(els.micTestStatus, secureMessage);
      showToast(secureMessage, 'error');
      return;
    }
    if (!global.navigator || !global.navigator.mediaDevices ||
        !global.navigator.mediaDevices.getUserMedia) {
      var apiMessage = 'Este navegador no permite probar el micrófono. Usa Chrome o Edge.';
      setText(els.micTestStatus, apiMessage);
      showToast(apiMessage, 'error');
      return;
    }

    var deviceId = els.micSelect ? els.micSelect.value : '';
    var audioConstraints = {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false
    };
    if (deviceId) audioConstraints.deviceId = { exact: deviceId };

    micTest.starting = true;
    if (els.micTestBtn) {
      els.micTestBtn.disabled = true;
      els.micTestBtn.textContent = 'Abriendo…';
    }
    setText(els.micTestStatus, 'Solicitando permiso del micrófono…');

    try {
      var stream = await global.navigator.mediaDevices.getUserMedia({
        audio: audioConstraints,
        video: false
      });

      if (!els.settingsDialog || !els.settingsDialog.open) {
        stream.getTracks().forEach(function (track) { track.stop(); });
        micTest.starting = false;
        stopMicTest('');
        return;
      }

      micTest.stream = stream;
      micTest.starting = false;
      if (els.micTestBtn) {
        els.micTestBtn.disabled = false;
        els.micTestBtn.textContent = 'Detener prueba';
      }

      refreshMicDevices(false);

      var AudioCtor = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtor) throw new Error('AudioContext no disponible');

      micTest.context = new AudioCtor();
      if (micTest.context.state === 'suspended') await micTest.context.resume();
      micTest.source = micTest.context.createMediaStreamSource(stream);
      micTest.analyser = micTest.context.createAnalyser();
      micTest.analyser.fftSize = 2048;
      micTest.analyser.smoothingTimeConstant = 0.75;
      micTest.source.connect(micTest.analyser);
      micTest.data = new Uint8Array(micTest.analyser.fftSize);
      micTest.heard = false;

      setText(els.micTestStatus, 'Micrófono abierto. Habla ahora…');
      micTest.timer = setTimeout(function () {
        stopMicTest(micTest.heard
          ? 'Prueba completada: se detectó sonido.'
          : 'Prueba completada: no se detectó sonido. Revisa el micrófono o el volumen.');
      }, 15000);

      loopMicLevel();
    } catch (error) {
      stopMicTest('');
      var message = micErrorText(error);
      setText(els.micTestStatus, message);
      showToast(message, 'error');
    } finally {
      micTest.starting = false;
    }
  }

  /* ------------------------ Acciones de contador ------------------------ */

  function applyAdd(amount, source) {
    var result = counter.add(amount);
    if (!result.ok) return result;

    saveState();
    renderAll();
    bump(els.matchCount);
    bump(els.dayCount);

    if (result.goalReached) {
      showToast('¡Objetivo diario alcanzado! Llevas ' + formatNumber(result.dayTotal) + ' cofres.', 'success');
    }
    return result;
  }

  function applySubtract(amount, source) {
    var result = counter.subtract(amount);
    if (!result.ok) {
      if (source !== 'voice') showToast('No hay cofres para eliminar.', 'error');
      return result;
    }

    saveState();
    renderAll();
    bump(els.matchCount);
    bump(els.dayCount);
    return result;
  }

  function applyReset(source) {
    var result = counter.resetMatch();
    if (result.changed) {
      saveState();
      renderAll();
      showToast('Partida guardada con ' + formatNumber(result.match.chests) + ' cofres.', 'success');
    } else if (source !== 'voice') {
      showToast('La partida actual todavía no tiene cofres.');
    }
    return result;
  }

  function applyUndo(source) {
    var result = counter.undoLast();
    if (result.ok) {
      saveState();
      renderAll();
      showToast('Deshecho: ' + result.label + '.', 'success');
    } else if (source !== 'voice') {
      showToast('No hay nada que deshacer.');
    }
    return result;
  }

  function applyNewDay(source) {
    var result = counter.newDay(new Date());
    saveState();
    renderAll();

    var message = result.archived
      ? 'Día archivado con ' + formatNumber(result.archived.total) + ' cofres. Nuevo día iniciado.'
      : 'Nuevo día iniciado. Contadores a cero.';
    showToast(message, 'success');
    return result;
  }

  /* ------------------------ Render ------------------------ */

  function renderAll() {
    if (!state || !counter) return;
    var summary = counter.getSummary();
    var goal = state.goal;
    var total = summary.dayTotal;
    var pctRaw = goal > 0 ? (total / goal) * 100 : 0;
    var pctBar = Math.max(0, Math.min(100, pctRaw));
    var pctLabel = Math.round(pctRaw);

    setText(els.matchCount, formatNumber(summary.currentMatch));
    setText(els.dayCount, formatNumber(total));
    setText(els.matchStateBadge, summary.currentMatch > 0 ? 'En curso' : 'Sin registrar');
    setText(els.currentMatchNumber, summary.matchesCount + 1);
    setText(els.dayMatchesBadge,
      summary.matchesCount + (summary.matchesCount === 1 ? ' partida' : ' partidas'));
    setText(els.goalInline, formatNumber(goal));
    setText(els.dayProgressMini, pctLabel + '% del objetivo');

    setText(els.progressValue, formatNumber(total));
    setText(els.goalValue, formatNumber(goal));
    setText(els.progressPct, pctLabel + '%');
    if (els.progressFill) els.progressFill.style.width = pctBar + '%';
    if (els.progressBar) {
      els.progressBar.setAttribute('aria-valuenow', String(Math.round(pctBar)));
      els.progressBar.setAttribute('aria-valuetext', formatNumber(total) + ' de ' + formatNumber(goal) + ' cofres');
    }
    if (els.progressCard) els.progressCard.classList.toggle('is-complete', summary.completed);
    if (els.progressMessage) els.progressMessage.hidden = !summary.completed;
    if (summary.completed) {
      var extra = Math.max(0, total - goal);
      setText(els.progressMessageText,
        '¡Objetivo de ' + formatNumber(goal) + ' cofres alcanzado!' +
        (extra > 0 ? ' Llevas ' + formatNumber(extra) + ' de sobra.' : ''));
    }
    if (els.progressText) {
      els.progressText.textContent = summary.completed
        ? (summary.extra > 0
          ? 'Objetivo completado · ' + formatNumber(summary.extra) + ' cofres de sobra'
          : 'Objetivo diario completado')
        : 'Faltan ' + formatNumber(summary.remaining) + ' cofres para el objetivo';
    }

    setText(els.quickMatches, formatNumber(summary.matchesCount));
    setText(els.quickMatchesSub,
      summary.matchesCount === 1 ? 'partida finalizada hoy' : 'partidas finalizadas hoy');
    setText(els.quickBest, formatNumber(summary.best));
    setText(els.quickAvg, formatNumber(summary.average));

    if (els.compactMatch) setText(els.compactMatch, formatNumber(summary.currentMatch));
    if (els.compactDay) setText(els.compactDay, formatNumber(total));
    if (els.compactMatches) setText(els.compactMatches, formatNumber(summary.matchesCount));
    if (els.compactProgressFill) els.compactProgressFill.style.width = pctBar + '%';

    var subtractButtons = document.querySelectorAll('[data-sub]');
    for (var i = 0; i < subtractButtons.length; i++) {
      subtractButtons[i].disabled = total <= 0;
    }
    var undoButtons = document.querySelectorAll('[data-action="undo"]');
    for (var u = 0; u < undoButtons.length; u++) {
      undoButtons[u].disabled = state.undo.length === 0;
    }
    var resetButtons = document.querySelectorAll('[data-action="reset"]');
    for (var r = 0; r < resetButtons.length; r++) {
      resetButtons[r].disabled = summary.currentMatch <= 0;
    }

    LC.Statistics.render(state, new Date(), { history: currentView === 'history' });

    document.title = formatNumber(summary.currentMatch) + ' / ' + formatNumber(total) + ' · Loot Counter';
    updateMicUI();
  }

  function switchView(view, options) {
    var opts = options || {};
    var valid = false;
    for (var i = 0; i < els.views.length; i++) {
      if (els.views[i].getAttribute('data-view-panel') === view) valid = true;
    }
    if (!valid) return;

    currentView = view;

    for (var v = 0; v < els.views.length; v++) {
      var activeView = els.views[v].getAttribute('data-view-panel') === view;
      els.views[v].hidden = !activeView;
      els.views[v].classList.toggle('is-active', activeView);
    }

    for (var t = 0; t < els.tabs.length; t++) {
      var activeTab = els.tabs[t].getAttribute('data-view') === view;
      els.tabs[t].classList.toggle('is-active', activeTab);
      els.tabs[t].setAttribute('aria-selected', String(activeTab));
    }

    if (!opts.noRender) {
      LC.Statistics.render(state, new Date(), { history: view === 'history' });
      global.scrollTo(0, 0);
    }
  }

  /* ------------------------ Modo compacto ------------------------ */

  function setCompact(enabled, persist) {
    var on = !!enabled;
    state.settings.compact = on;
    document.body.classList.toggle('compact-mode', on);

    if (els.compactToggle) {
      els.compactToggle.setAttribute('aria-pressed', String(on));
      els.compactToggle.title = on ? 'Salir del modo compacto' : 'Activar modo compacto';
      els.compactToggle.setAttribute('aria-label', on ? 'Salir del modo compacto' : 'Activar modo compacto');
    }

    if (persist !== false) saveState();
  }

  /* ------------------------ Configuración ------------------------ */

  function openSettings(focusGoal) {
    if (!els.settingsDialog) return;

    if (els.goalInput) els.goalInput.value = state.goal;
    if (els.speakToggle) els.speakToggle.checked = state.settings.speakReplies;
    if (els.rateRange) els.rateRange.value = state.settings.rate;
    if (els.rateValue) els.rateValue.textContent = Number(state.settings.rate).toFixed(2) + '×';
    if (els.volumeRange) els.volumeRange.value = state.settings.volume;
    if (els.volumeValue) els.volumeValue.textContent = Math.round(state.settings.volume * 100) + '%';
    if (els.compactToggleSetting) els.compactToggleSetting.checked = state.settings.compact;
    if(els.putKey) els.
    populateVoiceSelect(voice ? voice.getSpanishVoices() : []);
    if (els.voiceSelect) {
      els.voiceSelect.value = state.settings.voiceURI || '';
      if (els.voiceSelect.value !== (state.settings.voiceURI || '')) {
        els.voiceSelect.value = '';
      }
    }

    if (els.micTestPanel) els.micTestPanel.hidden = true;
    updateMicDiagnostic();
    refreshMicDevices(false);

    if (els.settingsForm) els.settingsForm.scrollTop = 0;
    openDialog(els.settingsDialog);

    if (focusGoal && els.goalInput) {
      setTimeout(function () {
        els.goalInput.focus();
        els.goalInput.select();
      }, 80);
    }
  }

  function closeSettings() {
    if (!els.settingsDialog) return;
    closeDialog(els.settingsDialog);
  }

  function openDialog(dialog) {
    if (!dialog) return;
    if (dialog.open) return;
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function closeDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.close === 'function') {
      if (dialog.open) dialog.close();
    } else {
      dialog.removeAttribute('open');
    }
  }

  function populateVoiceSelect(voices) {
    if (!els.voiceSelect) return;
    var current = state && state.settings ? state.settings.voiceURI : '';
    var select = els.voiceSelect;

    select.textContent = '';
    var auto = document.createElement('option');
    auto.value = '';
    auto.textContent = 'Automática (español)';
    select.appendChild(auto);

    var seen = Object.create(null);
    for (var i = 0; i < (voices || []).length; i++) {
      var item = voices[i];
      if (!item || !item.voiceURI || seen[item.voiceURI]) continue;
      seen[item.voiceURI] = true;
      var option = document.createElement('option');
      option.value = item.voiceURI;
      option.textContent = (item.name || 'Voz') + ' (' + (item.lang || 'es') + ')';
      select.appendChild(option);
    }

    select.value = current;
    if (select.value !== current) select.value = '';
  }

  function saveSettings(event) {
    if (event) event.preventDefault();

    var goal = Math.floor(Number(els.goalInput ? els.goalInput.value : state.goal));
    if (!isFinite(goal) || goal < 1 || goal > 100000) {
      showToast('El objetivo debe ser un número entero entre 1 y 100.000.', 'error');
      if (els.goalInput) els.goalInput.focus();
      return;
    }

    var rate = Number(els.rateRange ? els.rateRange.value : state.settings.rate);
    if (!isFinite(rate)) rate = 1;
    rate = Math.max(0.7, Math.min(1.4, rate));

    var volume = Number(els.volumeRange ? els.volumeRange.value : state.settings.volume);
    if (!isFinite(volume)) volume = 1;
    volume = Math.max(0, Math.min(1, volume));

    counter.setGoal(goal);
    state.settings.speakReplies = !!(els.speakToggle && els.speakToggle.checked);
    state.settings.rate = rate;
    state.settings.volume = volume;
    state.settings.voiceURI = els.voiceSelect ? els.voiceSelect.value : '';
    state.settings.micDeviceId = els.micSelect ? els.micSelect.value : state.settings.micDeviceId;
    state.settings.compact = !!(els.compactToggleSetting && els.compactToggleSetting.checked);

    saveState();
    closeSettings();
    setCompact(state.settings.compact, false);
    renderAll();
    showToast('Configuración guardada.', 'success');
  }

  function testVoice() {
    if (!global.speechSynthesis || !voice) {
      showToast('La síntesis de voz no está disponible en este navegador.', 'error');
      return;
    }

    var rate = Number(els.rateRange ? els.rateRange.value : state.settings.rate);
    var volume = Number(els.volumeRange ? els.volumeRange.value : state.settings.volume);
    var voiceURI = els.voiceSelect ? els.voiceSelect.value : state.settings.voiceURI;

    var spoken = voice.speak('Llevas 12 cofres en esta partida', {
      rate: isFinite(rate) ? rate : 1,
      volume: isFinite(volume) ? volume : 1,
      voiceURI: voiceURI,
      force: true
    });

    if (!spoken) showToast('No se pudo reproducir la prueba de voz.', 'error');
  }

  /* ------------------------ Respaldo de datos ------------------------ */

  function exportData() {
    try {
      saveState();
      var json = LC.Storage.serialize(state);
      var blob = new Blob([json], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = 'loot-counter-' + state.dayKey + '.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
      showToast('Respaldo exportado.', 'success');
    } catch (error) {
      showToast('No se pudo exportar el respaldo.', 'error');
    }
  }

  async function importData(file) {
    try {
      if (file.size > 5 * 1024 * 1024) {
        showToast('El archivo es demasiado grande para ser un respaldo válido.', 'error');
        return;
      }

      var text = await file.text();
      var imported = LC.Storage.parseImport(text);
      var importedTotal = LC.Storage.totalOf(imported);
      var importedDays = imported.history.length;

      var ok = await askConfirm({
        title: 'Importar respaldo',
        message: 'Se reemplazarán los datos actuales por un respaldo con ' +
          formatNumber(importedTotal) + ' cofres del día y ' +
          formatNumber(importedDays) + ' días de historial.',
        confirmLabel: 'Importar',
        danger: false
      });
      if (!ok) return;

      LC.Storage.save(imported);
      global.location.reload();
    } catch (error) {
      showToast('El archivo no contiene un respaldo válido de Loot Counter.', 'error');
    } finally {
      if (els.importFile) els.importFile.value = '';
    }
  }

  /* ------------------------ Confirmación ------------------------ */

  function askConfirm(options) {
    var opts = options || {};

    if (!els.confirmDialog || typeof els.confirmDialog.showModal !== 'function') {
      return Promise.resolve(global.confirm((opts.title || 'Confirmar') + '\n\n' + (opts.message || '')));
    }

    if (confirmResolve) {
      var previous = confirmResolve;
      confirmResolve = null;
      previous(false);
    }
    if (els.confirmDialog.open) els.confirmDialog.close();

    setText(els.confirmTitle, opts.title || '¿Continuar?');
    setText(els.confirmMessage, opts.message || '');
    setText(els.confirmAccept, opts.confirmLabel || 'Confirmar');
    if (els.confirmAccept) {
      els.confirmAccept.className = 'btn ' + (opts.danger ? 'btn-danger' : 'btn-primary');
    }

    return new Promise(function (resolve) {
      confirmResolve = resolve;
      openDialog(els.confirmDialog);
    });
  }

  function resolveConfirm(value) {
    if (!confirmResolve) return;
    var resolve = confirmResolve;
    confirmResolve = null;
    closeDialog(els.confirmDialog);
    resolve(value);
  }

  /* ------------------------ Arranque ------------------------ */

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
