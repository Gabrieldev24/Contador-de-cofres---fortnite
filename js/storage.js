/* ============================================================
   Loot Counter · storage.js
   Persistencia en LocalStorage + saneamiento de datos.
   Sin dependencias. Compatible con apertura directa (file://).
   ============================================================ */

(function (global) {
  'use strict';

  var LC = global.LootCounter = global.LootCounter || {};

  var STORAGE_KEY = 'lootcounter.state.v1';
  var VERSION = 1;
  var MAX_HISTORY_DAYS = 730;
  var MAX_UNDO_STEPS = 30;
  var MAX_CHESTS = 100000000;

  function isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function pad2(value) {
    return value < 10 ? '0' + value : String(value);
  }

  function todayKey(date) {
    var d = date instanceof Date ? date : new Date();
    if (isNaN(d.getTime())) d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function isValidDateKey(key) {
    if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
    var parts = key.split('-');
    var year = Number(parts[0]);
    var month = Number(parts[1]);
    var day = Number(parts[2]);
    var date = new Date(year, month - 1, day);
    return (
      date.getFullYear() === year &&
      date.getMonth() === month - 1 &&
      date.getDate() === day
    );
  }

  function clampInt(value, min, max, fallback) {
    var n = typeof value === 'number' ? value : Number(value);
    if (!isFinite(n)) return fallback;
    n = Math.floor(n);
    if (n < min) return min;
    if (n > max) return max;
    return n;
  }

  function clampNumber(value, min, max, fallback) {
    var n = typeof value === 'number' ? value : Number(value);
    if (!isFinite(n)) return fallback;
    if (n < min) return min;
    if (n > max) return max;
    n = Math.round(n * 100) / 100;
    return n;
  }

  function makeId(prefix) {
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  function isoTimestamp(value) {
    if (typeof value !== 'string' || !value) return new Date().toISOString();
    var time = Date.parse(value);
    return isNaN(time) ? new Date().toISOString() : new Date(time).toISOString();
  }

  function sanitizeMatch(raw) {
    if (!isObject(raw)) return null;
    var chests = clampInt(raw.chests, 0, MAX_CHESTS, 0);
    if (chests <= 0) return null;
    return {
      id: typeof raw.id === 'string' && raw.id ? raw.id.slice(0, 80) : makeId('match'),
      chests: chests,
      endedAt: isoTimestamp(raw.endedAt)
    };
  }

  function sanitizeMatches(raw) {
    if (!Array.isArray(raw)) return [];
    var result = [];
    for (var i = 0; i < raw.length; i++) {
      var match = sanitizeMatch(raw[i]);
      if (match) result.push(match);
    }
    return result;
  }

  function sumMatches(matches) {
    var total = 0;
    for (var i = 0; i < matches.length; i++) total += matches[i].chests;
    return total;
  }

  function totalOf(state) {
    if (!state) return 0;
    var total = clampInt(state.currentMatch, 0, MAX_CHESTS, 0);
    if (Array.isArray(state.matches)) total += sumMatches(state.matches);
    return total;
  }

  function sanitizeHistoryEntry(raw) {
    if (!isObject(raw) || !isValidDateKey(raw.date)) return null;

    var matches = sanitizeMatches(raw.matches);
    var total = sumMatches(matches);

    // Compatibilidad con datos antiguos que solo guardaban el total.
    if (!matches.length) {
      total = clampInt(raw.total, 0, MAX_CHESTS, 0);
    }
    if (total <= 0) return null;

    return {
      date: raw.date,
      goal: clampInt(raw.goal, 1, 100000, 500),
      total: total,
      matches: matches,
      savedAt: isoTimestamp(raw.savedAt)
    };
  }

  function mergeHistoryEntries(entries) {
    var byDate = new Map();

    for (var i = 0; i < entries.length; i++) {
      var entry = entries[i];
      var existing = byDate.get(entry.date);
      if (!existing) {
        byDate.set(entry.date, entry);
        continue;
      }

      existing.matches = existing.matches.concat(entry.matches);
      if (existing.matches.length) {
        existing.total = sumMatches(existing.matches);
      } else {
        existing.total = clampInt(existing.total + entry.total, 0, MAX_CHESTS, 0);
      }
      existing.goal = entry.goal || existing.goal;
      if (Date.parse(entry.savedAt) > Date.parse(existing.savedAt)) {
        existing.savedAt = entry.savedAt;
      }
    }

    var merged = Array.from(byDate.values());
    merged.sort(function (a, b) { return b.date.localeCompare(a.date); });
    return merged.slice(0, MAX_HISTORY_DAYS);
  }

  function sanitizeHistory(raw) {
    if (!Array.isArray(raw)) return [];
    var entries = [];
    for (var i = 0; i < raw.length; i++) {
      var entry = sanitizeHistoryEntry(raw[i]);
      if (entry) entries.push(entry);
    }
    return mergeHistoryEntries(entries);
  }

  function sanitizeUndo(raw) {
    if (!Array.isArray(raw)) return [];
    var steps = [];

    for (var i = 0; i < raw.length; i++) {
      var item = raw[i];
      if (!isObject(item) || !isValidDateKey(item.dayKey)) continue;

      steps.push({
        label: typeof item.label === 'string' ? item.label.slice(0, 80) : 'Movimiento',
        at: isoTimestamp(item.at),
        dayKey: item.dayKey,
        currentMatch: clampInt(item.currentMatch, 0, MAX_CHESTS, 0),
        matches: sanitizeMatches(item.matches)
      });
    }

    return steps.slice(-MAX_UNDO_STEPS);
  }

  function sanitizeSettings(raw) {
    var source = isObject(raw) ? raw : {};
    return {
      voiceEnabled: typeof source.voiceEnabled === 'boolean' ? source.voiceEnabled : true,
      speakReplies: typeof source.speakReplies === 'boolean' ? source.speakReplies : true,
      rate: clampNumber(source.rate, 0.7, 1.4, 1),
      volume: clampNumber(source.volume, 0, 1, 1),
      voiceURI: typeof source.voiceURI === 'string' ? source.voiceURI.slice(0, 500) : '',
      micDeviceId: typeof source.micDeviceId === 'string' ? source.micDeviceId.slice(0, 200) : '',
      compact: typeof source.compact === 'boolean' ? source.compact : false,
      lang: 'es-PE'
    };
  }

  function createDefaultState(now) {
    var date = now instanceof Date ? now : new Date();
    var iso = date.toISOString();
    return {
      version: VERSION,
      dayKey: todayKey(date),
      dayTotal: 0,
      goal: 500,
      currentMatch: 0,
      matches: [],
      history: [],
      undo: [],
      settings: {
        voiceEnabled: true,
        speakReplies: true,
        rate: 1,
        volume: 1,
        voiceURI: '',
        micDeviceId: '',
        compact: false,
        lang: 'es-PE'
      },
      createdAt: iso,
      updatedAt: iso
    };
  }

  function sanitizeState(raw, now) {
    var defaults = createDefaultState(now);
    if (!isObject(raw)) return defaults;

    var matches = sanitizeMatches(raw.matches);
    var currentMatch = clampInt(raw.currentMatch, 0, MAX_CHESTS, 0);
    var state = {
      version: VERSION,
      dayKey: isValidDateKey(raw.dayKey) ? raw.dayKey : defaults.dayKey,
      dayTotal: 0,
      goal: clampInt(raw.goal, 1, 100000, 500),
      currentMatch: currentMatch,
      matches: matches,
      history: sanitizeHistory(raw.history),
      undo: sanitizeUndo(raw.undo),
      settings: sanitizeSettings(raw.settings),
      createdAt: isoTimestamp(raw.createdAt),
      updatedAt: isoTimestamp(raw.updatedAt)
    };

    // El total diario siempre se recalcula para evitar inconsistencias
    // entre el contador de partida y el acumulado del día.
    state.dayTotal = totalOf(state);
    return state;
  }

  function load() {
    var raw = null;
    try {
      raw = global.localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      return createDefaultState();
    }

    if (!raw) return createDefaultState();

    try {
      return sanitizeState(JSON.parse(raw));
    } catch (error) {
      return createDefaultState();
    }
  }

  function save(state) {
    if (!state) return false;
    state.dayTotal = totalOf(state);
    state.updatedAt = new Date().toISOString();

    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (error) {
      return false;
    }
  }

  function clear() {
    try {
      global.localStorage.removeItem(STORAGE_KEY);
      return true;
    } catch (error) {
      return false;
    }
  }

  function serialize(state) {
    return JSON.stringify({
      app: 'Loot Counter',
      exportedAt: new Date().toISOString(),
      state: state
    }, null, 2);
  }

  function parseImport(text) {
    var parsed = JSON.parse(text);
    var source = isObject(parsed) && isObject(parsed.state) ? parsed.state : parsed;
    return sanitizeState(source);
  }

  function isAvailable() {
    try {
      var testKey = STORAGE_KEY + '.test';
      global.localStorage.setItem(testKey, '1');
      global.localStorage.removeItem(testKey);
      return true;
    } catch (error) {
      return false;
    }
  }

  LC.Storage = {
    STORAGE_KEY: STORAGE_KEY,
    VERSION: VERSION,
    createDefaultState: createDefaultState,
    sanitizeState: sanitizeState,
    load: load,
    save: save,
    clear: clear,
    isAvailable: isAvailable,
    todayKey: todayKey,
    isValidDateKey: isValidDateKey,
    totalOf: totalOf,
    sumMatches: sumMatches,
    serialize: serialize,
    parseImport: parseImport,
    makeId: makeId
  };
})(typeof window !== 'undefined' ? window : globalThis);
