/* ============================================================
   Loot Counter · counter.js
   Contador de partida, total diario, partidas, deshacer y
   transiciones de día. Toda la lógica es independiente del DOM.
   ============================================================ */

(function (global) {
  'use strict';

  var LC = global.LootCounter = global.LootCounter || {};
  var MAX_CHESTS = 100000000;
  var MAX_HISTORY_DAYS = 730;
  var MAX_UNDO_STEPS = 30;

  function clampInt(value, min, max, fallback) {
    var n = typeof value === 'number' ? value : Number(value);
    if (!isFinite(n)) return fallback;
    n = Math.floor(n);
    if (n < min) return min;
    if (n > max) return max;
    return n;
  }

  function totalOf(state) {
    var total = clampInt(state.currentMatch, 0, MAX_CHESTS, 0);
    var matches = Array.isArray(state.matches) ? state.matches : [];
    for (var i = 0; i < matches.length; i++) {
      total += clampInt(matches[i].chests, 0, MAX_CHESTS, 0);
    }
    return total;
  }

  function cloneMatches(matches) {
    return matches.map(function (match) {
      return {
        id: match.id,
        chests: match.chests,
        endedAt: match.endedAt
      };
    });
  }

  function normalizeAmount(value) {
    return clampInt(value, 0, 999999, 0);
  }

  function Counter(state) {
    if (!state) throw new Error('Counter necesita un estado válido');
    this.state = state;
    this.touch();
  }

  Counter.prototype.touch = function () {
    this.state.currentMatch = clampInt(this.state.currentMatch, 0, MAX_CHESTS, 0);
    this.state.dayTotal = totalOf(this.state);
    return this;
  };

  Counter.prototype.getDayTotal = function () {
    return totalOf(this.state);
  };

  Counter.prototype.getMatchesCount = function () {
    return this.state.matches.length;
  };

  Counter.prototype.getSummary = function () {
    var matches = this.state.matches;
    var finishedChests = 0;
    var best = 0;

    for (var i = 0; i < matches.length; i++) {
      var chests = matches[i].chests;
      finishedChests += chests;
      if (chests > best) best = chests;
    }

    var current = this.state.currentMatch;
    if (current > best) best = current;

    return {
      currentMatch: current,
      dayTotal: this.getDayTotal(),
      matchesCount: matches.length,
      finishedChests: finishedChests,
      average: matches.length ? finishedChests / matches.length : 0,
      best: best,
      goal: this.state.goal,
      remaining: Math.max(0, this.state.goal - this.getDayTotal()),
      progress: this.state.goal > 0 ? (this.getDayTotal() / this.state.goal) * 100 : 0,
      completed: this.getDayTotal() >= this.state.goal
    };
  };

  Counter.prototype.snapshot = function (label) {
    return {
      label: label || 'Movimiento',
      at: new Date().toISOString(),
      dayKey: this.state.dayKey,
      currentMatch: this.state.currentMatch,
      matches: cloneMatches(this.state.matches)
    };
  };

  Counter.prototype.pushUndo = function (label) {
    this.state.undo.push(this.snapshot(label));
    if (this.state.undo.length > MAX_UNDO_STEPS) {
      this.state.undo.splice(0, this.state.undo.length - MAX_UNDO_STEPS);
    }
  };

  Counter.prototype.add = function (amount) {
    amount = normalizeAmount(amount);
    if (amount <= 0) {
      return { ok: false, reason: 'invalid-amount' };
    }

    var beforeTotal = this.getDayTotal();
    var goal = this.state.goal;

    this.pushUndo('+' + amount);
    this.state.currentMatch += amount;
    this.touch();

    var afterTotal = this.getDayTotal();

    return {
      ok: true,
      action: 'add',
      amount: amount,
      currentMatch: this.state.currentMatch,
      dayTotal: afterTotal,
      beforeTotal: beforeTotal,
      goalReached: beforeTotal < goal && afterTotal >= goal
    };
  };

  Counter.prototype.subtract = function (amount) {
    amount = normalizeAmount(amount);
    if (amount <= 0) {
      return { ok: false, reason: 'invalid-amount' };
    }
    if (this.getDayTotal() <= 0) {
      return { ok: false, reason: 'empty' };
    }

    var beforeTotal = this.getDayTotal();
    var removed = Math.min(amount, beforeTotal);
    var remaining = removed;
    var fromCurrent = Math.min(this.state.currentMatch, remaining);

    this.pushUndo('-' + removed);

    this.state.currentMatch -= fromCurrent;
    remaining -= fromCurrent;

    // Si la partida actual no tiene suficientes cofres, se descuentan
    // desde la partida finalizada más reciente del día.
    for (var i = this.state.matches.length - 1; i >= 0 && remaining > 0; i--) {
      var take = Math.min(this.state.matches[i].chests, remaining);
      this.state.matches[i].chests -= take;
      remaining -= take;
    }

    this.state.matches = this.state.matches.filter(function (match) {
      return match.chests > 0;
    });

    this.touch();

    return {
      ok: true,
      action: 'subtract',
      amount: removed,
      fromCurrent: fromCurrent,
      currentMatch: this.state.currentMatch,
      dayTotal: this.getDayTotal(),
      beforeTotal: beforeTotal
    };
  };

  // NUEVO MÉTODO EN COUNTER.JS PARA LIMPIAR LA PARTIDA
Counter.prototype.clearCurrentMatch = function () {
  if (this.state.currentMatch <= 0) {
    return { ok: false, reason: 'already-zero' };
  }

  var beforeTotal = this.getDayTotal();
  var clearedAmount = this.state.currentMatch;

  this.pushUndo('-' + clearedAmount + ' (Reinicio)');

  this.state.currentMatch = 0;
  this.touch();

  return {
    ok: true,
    action: 'clear',
    clearedAmount: clearedAmount,
    currentMatch: this.state.currentMatch,
    dayTotal: this.getDayTotal(),
    beforeTotal: beforeTotal
  };
};

  /**
   * Finaliza la partida actual. Solo se guarda si tiene cofres.
   * El total diario no cambia: los cofres pasan de "en curso" a
   * "partida finalizada".
   */
  Counter.prototype.resetMatch = function (now) {
    if (this.state.currentMatch <= 0) {
      return {
        ok: true,
        changed: false,
        currentMatch: 0,
        dayTotal: this.getDayTotal(),
        matchesCount: this.state.matches.length
      };
    }

    var date = now instanceof Date ? now : new Date();
    var match = {
      id: LC.Storage.makeId('match'),
      chests: this.state.currentMatch,
      endedAt: date.toISOString()
    };

    this.pushUndo('Partida de ' + match.chests + ' cofres');
    this.state.matches.push(match);
    this.state.currentMatch = 0;
    this.touch();

    return {
      ok: true,
      changed: true,
      match: match,
      currentMatch: 0,
      dayTotal: this.getDayTotal(),
      matchesCount: this.state.matches.length
    };
  };

  Counter.prototype.undoLast = function () {
    while (this.state.undo.length) {
      var snapshot = this.state.undo.pop();

      // Un movimiento de otro día no se puede restaurar.
      if (snapshot.dayKey !== this.state.dayKey) continue;

      var beforeTotal = this.getDayTotal();
      this.state.currentMatch = snapshot.currentMatch;
      this.state.matches = cloneMatches(snapshot.matches);
      this.touch();

      return {
        ok: true,
        label: snapshot.label,
        beforeTotal: beforeTotal,
        dayTotal: this.getDayTotal(),
        currentMatch: this.state.currentMatch,
        matchesCount: this.state.matches.length
      };
    }

    return { ok: false, reason: 'empty' };
  };

  Counter.prototype.setGoal = function (goal) {
    var numeric = typeof goal === 'number' ? goal : Number(goal);
    if (!isFinite(numeric)) {
      return { ok: false, reason: 'invalid-goal' };
    }
    var value = Math.floor(numeric);
    if (value < 1 || value > 100000) {
      return { ok: false, reason: 'invalid-goal' };
    }
    if (value === this.state.goal) {
      return { ok: false, reason: 'unchanged' };
    }
    this.state.goal = value;
    this.touch();
    return { ok: true, goal: value };
  };

  /**
   * Guarda el día actual en el historial. Si ya existe una entrada
   * para esa fecha (por ejemplo tras pulsar "Nuevo día" dos veces),
   * se combinan los datos para no perder cofres.
   */
  Counter.prototype.archiveCurrentDay = function (now) {
    var total = this.getDayTotal();
    if (total <= 0) return null;

    var date = now instanceof Date ? now : new Date();
    var iso = date.toISOString();
    var archivedMatches = cloneMatches(this.state.matches);

    // Si hay una partida en curso al cambiar de día, se archiva como
    // una partida finalizada más.
    if (this.state.currentMatch > 0) {
      archivedMatches.push({
        id: LC.Storage.makeId('match'),
        chests: this.state.currentMatch,
        endedAt: iso
      });
    }

    var existingIndex = -1;
    for (var i = 0; i < this.state.history.length; i++) {
      if (this.state.history[i].date === this.state.dayKey) {
        existingIndex = i;
        break;
      }
    }

    if (existingIndex >= 0) {
      var existing = this.state.history[existingIndex];
      // Compatibilidad con entradas antiguas que solo guardaban total.
      var baseTotal = existing.matches.length
        ? existing.matches.reduce(function (sum, match) { return sum + match.chests; }, 0)
        : existing.total;
      existing.matches = existing.matches.concat(archivedMatches);
      existing.total = baseTotal + total;
      existing.goal = this.state.goal;
      existing.savedAt = iso;
    } else {
      this.state.history.unshift({
        date: this.state.dayKey,
        goal: this.state.goal,
        total: total,
        matches: archivedMatches,
        savedAt: iso
      });
    }

    this.state.history.sort(function (a, b) {
      return b.date.localeCompare(a.date);
    });
    if (this.state.history.length > MAX_HISTORY_DAYS) {
      this.state.history.length = MAX_HISTORY_DAYS;
    }

    return {
      date: this.state.dayKey,
      total: total,
      matchesCount: archivedMatches.length
    };
  };

  /**
   * Cambio automático de día. Archiva el día anterior y empieza de cero.
   * Devuelve changed=false si aún es el mismo día local.
   */
  Counter.prototype.rolloverIfNeeded = function (now) {
    var date = now instanceof Date ? now : new Date();
    var targetKey = LC.Storage.todayKey(date);

    if (this.state.dayKey === targetKey) {
      return { changed: false };
    }

    var archived = this.archiveCurrentDay(date);

    this.state.dayKey = targetKey;
    this.state.currentMatch = 0;
    this.state.matches = [];
    this.state.undo = [];
    this.touch();

    return {
      changed: true,
      archived: archived,
      dayKey: targetKey
    };
  };

  /**
   * "Nuevo día" manual: archiva lo que haya del día actual y
   * reinicia los contadores diarios, conservando el objetivo.
   */
  Counter.prototype.newDay = function (now) {
    var date = now instanceof Date ? now : new Date();
    var archived = this.archiveCurrentDay(date);

    this.state.dayKey = LC.Storage.todayKey(date);
    this.state.currentMatch = 0;
    this.state.matches = [];
    this.state.undo = [];
    this.touch();

    return {
      changed: true,
      archived: archived,
      dayKey: this.state.dayKey
    };
  };

  LC.Counter = Counter;
  LC.Counter.totalOf = totalOf;
  LC.Counter.normalizeAmount = normalizeAmount;
})(typeof window !== 'undefined' ? window : globalThis);
