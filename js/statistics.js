/* ============================================================
   Loot Counter · statistics.js
   Cálculo y render de estadísticas, partidas, gráfico y
   historial de días. Sin Chart.js: CSS puro y ligero.
   ============================================================ */

(function (global) {
  'use strict';

  var LC = global.LootCounter = global.LootCounter || {};

  var numberFmt = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 1 });
  var longDateFmt = new Intl.DateTimeFormat('es-PE', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
  var shortDateFmt = new Intl.DateTimeFormat('es-PE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
  var dayFmt = new Intl.DateTimeFormat('es-PE', { weekday: 'short' });
  var timeFmt = new Intl.DateTimeFormat('es-PE', { hour: '2-digit', minute: '2-digit' });

  var els = null;

  function byId(id) {
    return document.getElementById(id);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function setText(id, value) {
    var node = byId(id);
    if (node) node.textContent = String(value);
  }

  function formatNumber(value) {
    if (!isFinite(value)) return '0';
    return numberFmt.format(value);
  }

  function capitalize(text) {
    if (!text) return '';
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function dateFromKey(key) {
    if (!key || typeof key !== 'string') return new Date();
    var parts = key.split('-');
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 12, 0, 0);
  }

  function formatDateKey(key) {
    return capitalize(longDateFmt.format(dateFromKey(key)));
  }

  function formatShortDateKey(key) {
    return shortDateFmt.format(dateFromKey(key));
  }

  function formatTime(iso) {
    var time = Date.parse(iso);
    if (isNaN(time)) return '';
    return timeFmt.format(new Date(time));
  }

  function percentOf(total, goal) {
    if (!goal || goal <= 0) return 0;
    return (total / goal) * 100;
  }

  function compute(state) {
    var matches = Array.isArray(state.matches) ? state.matches : [];
    var total = LC.Storage.totalOf(state);
    var finishedChests = 0;
    var bestFinished = 0;

    for (var i = 0; i < matches.length; i++) {
      finishedChests += matches[i].chests;
      if (matches[i].chests > bestFinished) bestFinished = matches[i].chests;
    }

    var current = state.currentMatch || 0;
    var goal = state.goal || 500;

    return {
      total: total,
      currentMatch: current,
      matchesCount: matches.length,
      finishedChests: finishedChests,
      average: matches.length ? finishedChests / matches.length : 0,
      best: Math.max(bestFinished, current),
      goal: goal,
      remaining: Math.max(0, goal - total),
      extra: Math.max(0, total - goal),
      progress: percentOf(total, goal),
      completed: total >= goal
    };
  }

  function getLastSevenDays(state, now) {
    var date = now instanceof Date ? now : new Date();
    var todayKey = LC.Storage.todayKey(date);
    var historyByDate = Object.create(null);

    for (var h = 0; h < state.history.length; h++) {
      historyByDate[state.history[h].date] = state.history[h];
    }

    var todayTotal = LC.Storage.totalOf(state);
    var days = [];

    for (var i = 6; i >= 0; i--) {
      var day = new Date(date.getFullYear(), date.getMonth(), date.getDate() - i, 12, 0, 0);
      var key = LC.Storage.todayKey(day);
      var history = historyByDate[key];
      var value = history ? history.total : 0;

      // Si hoy ya tuvo una parte archivada (por "Nuevo día"), se suma
      // la jornada actual para que la barra represente el día completo.
      if (key === state.dayKey) {
        value += todayTotal;
      }

      days.push({
        key: key,
        date: day,
        value: value,
        label: key === todayKey ? 'Hoy' : capitalize(dayFmt.format(day).replace('.', '')),
        isToday: key === todayKey
      });
    }

    return days;
  }

  function init() {
    els = {
      statsDate: byId('statsDate'),
      statsTotal: byId('statsTotal'),
      statsMatches: byId('statsMatches'),
      statsAvg: byId('statsAvg'),
      statsBest: byId('statsBest'),
      statsCompliance: byId('statsCompliance'),
      statsGoal: byId('statsGoal'),
      statsRemaining: byId('statsRemaining'),
      statsInProgress: byId('statsInProgress'),
      matchesTable: byId('matchesTable'),
      matchesTableBody: byId('matchesTableBody'),
      matchesTableLabel: byId('matchesTableLabel'),
      matchesEmpty: byId('matchesEmpty'),
      weekChart: byId('weekChart'),
      chartGoalLabel: byId('chartGoalLabel'),
      recentMatches: byId('recentMatches'),
      recentEmpty: byId('recentEmpty'),
      historySummary: byId('historySummary'),
      historyTotal: byId('historyTotal'),
      historyDays: byId('historyDays'),
      historyBest: byId('historyBest'),
      historyList: byId('historyList'),
      historyEmpty: byId('historyEmpty'),
      historyRange: byId('historyRange')
    };
    return els;
  }

  function renderMatches(state, data) {
    if (!els) return;

    var body = els.matchesTableBody;
    body.textContent = '';

    var hasRows = data.matchesCount > 0 || data.currentMatch > 0;
    var tableWrap = els.matchesTable ? els.matchesTable.parentElement : null;

    if (tableWrap) tableWrap.hidden = !hasRows;
    if (els.matchesEmpty) els.matchesEmpty.hidden = hasRows;

    if (!hasRows) {
      els.matchesTableLabel.textContent = 'Sin partidas';
      return;
    }

    var matches = state.matches;

    for (var i = 0; i < matches.length; i++) {
      var row = el('tr');
      var nameCell = el('td');
      nameCell.appendChild(document.createTextNode('Partida ' + (i + 1)));
      var time = formatTime(matches[i].endedAt);
      if (time) {
        var timeSpan = el('span', 'recent-time', ' · ' + time);
        nameCell.appendChild(timeSpan);
      }
      row.appendChild(nameCell);
      row.appendChild(el('td', 'num', formatNumber(matches[i].chests)));
      body.appendChild(row);
    }

    if (data.currentMatch > 0) {
      var currentRow = el('tr', 'row-current');
      var currentCell = el('td');
      currentCell.appendChild(document.createTextNode('Partida ' + (matches.length + 1)));
      currentCell.appendChild(el('span', 'pill-current', 'En curso'));
      currentRow.appendChild(currentCell);
      currentRow.appendChild(el('td', 'num', formatNumber(data.currentMatch)));
      body.appendChild(currentRow);
    }

    var totalRow = el('tr', 'row-total');
    totalRow.appendChild(el('td', '', 'Total del día'));
    totalRow.appendChild(el('td', 'num', formatNumber(data.total)));
    body.appendChild(totalRow);

    var label = data.matchesCount + (data.matchesCount === 1 ? ' finalizada' : ' finalizadas');
    if (data.currentMatch > 0) label += ' · 1 en curso';
    els.matchesTableLabel.textContent = label;
  }

  function renderRecent(state, data) {
    if (!els) return;

    var list = els.recentMatches;
    list.textContent = '';

    var matches = state.matches;
    var hasMatches = matches.length > 0;

    if (els.recentEmpty) els.recentEmpty.hidden = hasMatches;
    list.hidden = !hasMatches;
    if (!hasMatches) return;

    var limit = Math.min(4, matches.length);
    for (var i = matches.length - 1; i >= matches.length - limit; i--) {
      var match = matches[i];
      var item = el('li', 'recent-item');
      item.appendChild(el('span', 'recent-rank', String(i + 1)));
      var name = el('span', 'recent-name', 'Partida ' + (i + 1));
      var time = formatTime(match.endedAt);
      if (time) {
        name.appendChild(el('span', 'recent-time', ' · ' + time));
      }
      item.appendChild(name);
      var value = el('span', 'recent-value', formatNumber(match.chests));
      value.appendChild(el('small', '', 'cofres'));
      item.appendChild(value);
      list.appendChild(item);
    }
  }

  function renderChart(state, now) {
    if (!els) return;

    var chart = els.weekChart;
    chart.textContent = '';

    var days = getLastSevenDays(state, now);
    var max = state.goal || 500;
    for (var i = 0; i < days.length; i++) {
      if (days[i].value > max) max = days[i].value;
    }
    if (max <= 0) max = 1;

    for (var d = 0; d < days.length; d++) {
      var day = days[d];
      var col = el('div', 'chart-col' + (day.isToday ? ' is-today' : ''));
      col.title = formatDateKey(day.key) + ': ' + formatNumber(day.value) + ' cofres';
      col.appendChild(el('span', 'chart-value', formatNumber(day.value)));

      var barWrap = el('div', 'chart-bar-wrap');
      var bar = el('div', 'chart-bar');
      var height = day.value > 0 ? Math.max(4, (day.value / max) * 100) : 2;
      bar.style.height = height + '%';
      barWrap.appendChild(bar);
      col.appendChild(barWrap);
      col.appendChild(el('span', 'chart-day', day.label));
      chart.appendChild(col);
    }

    if (els.chartGoalLabel) els.chartGoalLabel.textContent = formatNumber(state.goal);
  }

  function buildHistoryTable(entry) {
    var fragment = document.createDocumentFragment();
    var table = el('table', 'data-table');
    var thead = el('thead');
    var headRow = el('tr');
    headRow.appendChild(el('th', '', 'Partida'));
    headRow.appendChild(el('th', 'num', 'Cofres'));
    thead.appendChild(headRow);
    table.appendChild(thead);

    var tbody = el('tbody');
    for (var i = 0; i < entry.matches.length; i++) {
      var row = el('tr');
      row.appendChild(el('td', '', 'Partida ' + (i + 1)));
      row.appendChild(el('td', 'num', formatNumber(entry.matches[i].chests)));
      tbody.appendChild(row);
    }

    var totalRow = el('tr', 'row-total');
    totalRow.appendChild(el('td', '', 'Total'));
    totalRow.appendChild(el('td', 'num', formatNumber(entry.total)));
    tbody.appendChild(totalRow);
    table.appendChild(tbody);
    fragment.appendChild(table);

    var note = el('p', 'history-goal-note');
    note.textContent = 'Meta del día: ' + formatNumber(entry.goal) +
      ' cofres · Cumplimiento: ' + Math.round(percentOf(entry.total, entry.goal)) + '%';
    fragment.appendChild(note);
    return fragment;
  }

  function renderHistory(state) {
    if (!els) return;

    var openDates = Object.create(null);
    var openNodes = els.historyList.querySelectorAll('details[open][data-date]');
    for (var o = 0; o < openNodes.length; o++) {
      openDates[openNodes[o].getAttribute('data-date')] = true;
    }

    // Se incluye el día actual si ya tiene una parte archivada por
    // «Nuevo día», para que ese reinicio sea visible de inmediato.
    var entries = state.history.filter(function (entry) {
      return entry.date <= state.dayKey;
    });

    els.historyList.textContent = '';

    if (!entries.length) {
      els.historyList.hidden = true;
      if (els.historyEmpty) els.historyEmpty.hidden = false;
      if (els.historySummary) els.historySummary.hidden = true;
      if (els.historyRange) els.historyRange.textContent = 'Sin registros';
      return;
    }

    els.historyList.hidden = false;
    if (els.historyEmpty) els.historyEmpty.hidden = true;

    var total = 0;
    var best = 0;
    for (var t = 0; t < entries.length; t++) {
      total += entries[t].total;
      if (entries[t].total > best) best = entries[t].total;
    }

    if (els.historySummary) els.historySummary.hidden = false;
    if (els.historyTotal) els.historyTotal.textContent = formatNumber(total);
    if (els.historyDays) els.historyDays.textContent = formatNumber(entries.length);
    if (els.historyBest) els.historyBest.textContent = formatNumber(best);
    if (els.historyRange) {
      var newest = entries[0].date;
      var oldest = entries[entries.length - 1].date;
      els.historyRange.textContent = newest === oldest
        ? formatShortDateKey(newest)
        : formatShortDateKey(oldest) + ' – ' + formatShortDateKey(newest);
    }

    for (var i = 0; i < entries.length; i++) {
      var entry = entries[i];
      var details = el('details', 'history-item');
      details.setAttribute('data-date', entry.date);
      if (openDates[entry.date]) details.open = true;

      var summary = el('summary');
      summary.appendChild(el('span', 'history-date', formatDateKey(entry.date)));
      summary.appendChild(el('span', 'history-meta',
        entry.matches.length + (entry.matches.length === 1 ? ' partida' : ' partidas')));
      summary.appendChild(el('span', 'history-spacer'));

      var totalEl = el('span', 'history-total', formatNumber(entry.total));
      totalEl.appendChild(el('small', '', 'cofres'));
      summary.appendChild(totalEl);

      var pct = percentOf(entry.total, entry.goal);
      summary.appendChild(el(
        'span',
        'compliance-badge' + (pct >= 100 ? ' is-complete' : ''),
        Math.round(pct) + '%'
      ));
      details.appendChild(summary);

      var body = el('div', 'history-body');
      body.appendChild(buildHistoryTable(entry));
      details.appendChild(body);
      els.historyList.appendChild(details);
    }
  }

  function render(state, now, options) {
    var opts = options || {};
    if (!els || !document.body.contains(els.statsTotal)) init();
    if (!els) return;

    var data = compute(state);
    var date = now instanceof Date ? now : new Date();

    setText('statsDate', formatDateKey(state.dayKey));
    setText('statsTotal', formatNumber(data.total));
    setText('statsMatches', formatNumber(data.matchesCount));
    setText('statsAvg', formatNumber(data.average));
    setText('statsBest', formatNumber(data.best));
    setText('statsCompliance', Math.round(data.progress) + '%');
    setText('statsGoal', 'Meta: ' + formatNumber(data.goal) + ' cofres');

    if (els.statsRemaining) {
      els.statsRemaining.textContent = data.completed
        ? (data.extra > 0
          ? 'Objetivo superado por ' + formatNumber(data.extra) + ' cofres'
          : 'Objetivo diario completado')
        : 'Faltan ' + formatNumber(data.remaining) + ' para la meta';
    }

    if (els.statsInProgress) {
      els.statsInProgress.textContent = data.currentMatch > 0
        ? 'En curso: ' + formatNumber(data.currentMatch) + ' cofres'
        : 'Ninguna en curso';
    }

    renderMatches(state, data);
    renderRecent(state, data);
    renderChart(state, date);
    if (opts.history !== false) renderHistory(state);
  }

  LC.Statistics = {
    init: init,
    render: render,
    compute: compute,
    getLastSevenDays: getLastSevenDays,
    formatNumber: formatNumber,
    formatDateKey: formatDateKey
  };
})(typeof window !== 'undefined' ? window : globalThis);
