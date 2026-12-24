(function () {
  var DATA_URL = 'data/players.csv?v=20261224g';
  var REQUIRED = ['Name','Year','PA','PRI','BA','xBA','BA_Diff','SLG','xSLG','SLG_Diff','wOBA','xwOBA','OBA_Diff','BABIP'];
  var NUMERIC_COLS = ['PA','Age','wRC+','PRI','BA','xBA','BA_Diff','SLG','xSLG','SLG_Diff','wOBA','xwOBA','OBA_Diff','BABIP'];
  var DECIMAL_COLS = ['BA','xBA','BA_Diff','SLG','xSLG','SLG_Diff','wOBA','xwOBA','OBA_Diff','BABIP'];
  var TABLE_COLS = ['Name','Team','Position','PA','Age','wRC+','PRI','BA','xBA','BA_Diff','SLG','xSLG','SLG_Diff','wOBA','xwOBA','OBA_Diff','BABIP'];

  var YEARS = ['2026','2025','2024','2023','2022','2021'];
  var TEAMS = [
    ['ARI','Arizona Diamondbacks'],['ATL','Atlanta Braves'],['BAL','Baltimore Orioles'],['BOS','Boston Red Sox'],
    ['CHC','Chicago Cubs'],['CWS','Chicago White Sox'],['CIN','Cincinnati Reds'],['CLE','Cleveland Guardians'],
    ['COL','Colorado Rockies'],['DET','Detroit Tigers'],['HOU','Houston Astros'],['KC','Kansas City Royals'],
    ['LAA','Los Angeles Angels'],['LAD','Los Angeles Dodgers'],['MIA','Miami Marlins'],['MIL','Milwaukee Brewers'],
    ['MIN','Minnesota Twins'],['NYM','New York Mets'],['NYY','New York Yankees'],['ATH','Athletics'],
    ['PHI','Philadelphia Phillies'],['PIT','Pittsburgh Pirates'],['SD','San Diego Padres'],['SF','San Francisco Giants'],
    ['SEA','Seattle Mariners'],['STL','St. Louis Cardinals'],['TB','Tampa Bay Rays'],['TEX','Texas Rangers'],
    ['TOR','Toronto Blue Jays'],['WSH','Washington Nationals']
  ];
  var POSITIONS = ['C','1B','2B','3B','SS','LF','CF','RF','OF','DH'];
  // Common alternate abbreviations so either style in the data file works.
  var TEAM_ALIASES = {OAK:'ATH',ARI:'ARI',AZ:'ARI',CHW:'CWS',CHA:'CWS',CHN:'CHC',KCR:'KC',KCA:'KC',LAN:'LAD',NYA:'NYY',NYN:'NYM',SDP:'SD',SDN:'SD',SFG:'SF',SFN:'SF',SLN:'STL',TBR:'TB',TBA:'TB',WAS:'WSH',WSN:'WSH',ANA:'LAA',FLA:'MIA'};
  var allRows = [];
  var lastFilteredRows = [];
  var sortKey = 'PRI';
  var sortDir = 'desc';
  var hasTeam = false;
  var hasPos = false;

  // ---------- Customize Columns ----------
  var DEFAULT_COLS = TABLE_COLS.slice();
  var COL_LABELS = { Name:'Name', Team:'Team', Position:'Pos', PA:'PA', Age:'Age*', 'wRC+':'wRC+', PRI:'PRI',
    BA:'BA', xBA:'xBA', BA_Diff:'BA Diff', SLG:'SLG', xSLG:'xSLG', SLG_Diff:'SLG Diff',
    wOBA:'wOBA', xwOBA:'xwOBA', OBA_Diff:'OBA Diff', BABIP:'BABIP' };
  var STORE_KEY = 'pri-columns-v1';
  var activeCols = loadCols();
  var originalHead = null, originalColgroup = null;

  function loadCols() {
    try {
      var saved = JSON.parse(window.localStorage.getItem(STORE_KEY) || 'null');
      if (Array.isArray(saved)) {
        var clean = saved.filter(function (c, i) { return DEFAULT_COLS.indexOf(c) !== -1 && c !== 'Name' && saved.indexOf(c) === i; });
        if (clean.length) return ['Name'].concat(clean);
      }
    } catch (e) {}
    return DEFAULT_COLS.slice();
  }
  function saveCols() {
    try {
      if (isCustom()) window.localStorage.setItem(STORE_KEY, JSON.stringify(activeCols.slice(1)));
      else window.localStorage.removeItem(STORE_KEY);
    } catch (e) {}
  }
  function isCustom() { return activeCols.join('|') !== DEFAULT_COLS.join('|'); }

  // Splits one CSV line, honouring "quoted, fields".
  function splitLine(line) {
    var out = [], cur = '', inQ = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line.charAt(i);
      if (inQ) {
        if (ch === '"') {
          if (line.charAt(i + 1) === '"') { cur += '"'; i++; } else { inQ = false; }
        } else { cur += ch; }
      } else if (ch === '"') { inQ = true; }
      else if (ch === ',') { out.push(cur); cur = ''; }
      else { cur += ch; }
    }
    out.push(cur);
    return out;
  }

  function parseCSV(text) {
    var lines = text.replace(/^﻿/, '').trim().split(/\r?\n/);
    var headers = splitLine(lines[0]).map(function (h) { return h.trim(); });
    var rows = [];
    for (var i = 1; i < lines.length; i++) {
      if (!lines[i].trim()) continue;
      var cells = splitLine(lines[i]);
      var row = {};
      headers.forEach(function (h, idx) {
        var raw = cells[idx] !== undefined ? cells[idx].trim() : '';
        row[h] = NUMERIC_COLS.indexOf(h) !== -1 ? (raw === '' ? NaN : parseFloat(raw)) : raw;
      });
      if (row.Team) row.Team = normTeam(row.Team);
      rows.push(row);
    }
    return { headers: headers, rows: rows };
  }

  // Safety net: checks the file before it reaches the table and reports problems on the page.
  function validate(parsed) {
    var warnings = [];
    var missing = REQUIRED.filter(function (c) { return parsed.headers.indexOf(c) === -1; });
    if (missing.length) {
      warnings.push('The data file is missing column(s): ' + missing.join(', ') + '.');
      return { rows: [], warnings: warnings };
    }
    var good = [], badPRI = 0, badPA = 0, noName = 0, seen = {}, dupes = 0;
    parsed.rows.forEach(function (r) {
      if (!r.Name) { noName++; return; }
      if (isNaN(r.PRI) || r.PRI < 0 || r.PRI > 100) { badPRI++; return; }
      if (isNaN(r.PA) || r.PA < 0) { badPA++; return; }
      var key = r.Name + '|' + r.Year + '|' + r.PA;
      if (seen[key]) { dupes++; return; }
      seen[key] = true;
      good.push(r);
    });
    if (noName) warnings.push(noName + ' row(s) with no player name were skipped.');
    if (badPRI) warnings.push(badPRI + ' row(s) with a missing or out-of-range PRI (must be 0 to 100) were skipped.');
    if (badPA) warnings.push(badPA + ' row(s) with a missing or invalid PA were skipped.');
    if (dupes) warnings.push(dupes + ' duplicate row(s) were skipped.');
    if (!good.length) warnings.push('No valid player rows were found in the data file.');
    return { rows: good, warnings: warnings };
  }

  function showWarnings(warnings) {
    if (!warnings.length) return;
    var el = document.createElement('div');
    el.className = 'data-warning';
    el.setAttribute('role', 'alert');
    el.style.cssText = 'background:#FBE9E6; border:1px solid #B93A30; color:#7A1F17; border-radius:8px; padding:12px 16px; margin:0 0 16px; font-size:.9rem; line-height:1.5;';
    el.innerHTML = '<strong>Data check:</strong> ' + warnings.join(' ') +
      ' The table below may be incomplete &mdash; the site owner has been flagged to fix the data file.';
    var bar = document.querySelector('#leaderboard').closest('.wrap-lb').querySelector('.filterbar');
    bar.parentNode.insertBefore(el, bar);
  }

  function uniqueSorted(rows, key) {
    var set = {};
    rows.forEach(function (r) { if (r[key]) set[r[key]] = true; });
    return Object.keys(set).sort();
  }

  function populateFilter(selectEl, values) {
    values.forEach(function (v) {
      var value = Array.isArray(v) ? v[0] : v;
      var label = Array.isArray(v) ? v[1] : v;
      var opt = document.createElement('option');
      opt.value = value;
      opt.textContent = label;
      selectEl.appendChild(opt);
    });
  }

  function normTeam(t) {
    var u = String(t || '').trim().toUpperCase();
    return TEAM_ALIASES[u] || u;
  }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function formatCell(key, value) {
    if (value === undefined || value === null || value === '' || (typeof value === 'number' && isNaN(value))) return '&mdash;';
    if (key === 'PRI') return Number(value).toFixed(1);
    if (key === 'wRC+') return String(Math.round(Number(value)));
    if (DECIMAL_COLS.indexOf(key) !== -1) {
      var s = Number(value).toFixed(3);
      return (value >= 0 && key.indexOf('Diff') !== -1 ? '+' : '') + s;
    }
    return esc(value);
  }

  function priStyle(value) {
    if (value === undefined || value === null || isNaN(value)) return '';
    var bg, color = '#1B2430';
    if (value >= 90)      { bg = '#1B7A3D'; color = '#FAF7EF'; }
    else if (value >= 80) { bg = '#4C9950'; color = '#FAF7EF'; }
    else if (value >= 65) { bg = '#8FC17E'; }
    else if (value >= 55) { bg = '#C7E2A4'; }
    else if (value >= 45) { bg = '#F0D670'; }
    else if (value >= 35) { bg = '#F0A79C'; }
    else if (value >= 20) { bg = '#E0655A'; color = '#FAF7EF'; }
    else                  { bg = '#B93A30'; color = '#FAF7EF'; }
    return 'background-color:' + bg + '; color:' + color + ';';
  }

  function exportToCSV() {
    var cols = ['Name','Year'].concat(activeCols.slice(1).filter(function (c) {
      if (c === 'Team' && !hasTeam) return false;
      if (c === 'Position' && !hasPos) return false;
      return true;
    }));
    var labels = { BA_Diff: 'BA Diff', SLG_Diff: 'SLG Diff', OBA_Diff: 'OBA Diff', Position: 'Position' };
    var headerLabels = cols.map(function (c) { return labels[c] || c; });

    function csvEscape(val) {
      var s = (val === undefined || val === null) ? '' : String(val);
      if (s.indexOf(',') !== -1 || s.indexOf('"') !== -1 || s.indexOf('\n') !== -1) {
        s = '"' + s.replace(/"/g, '""') + '"';
      }
      return s;
    }

    var rows = lastFilteredRows.map(function (r) {
      return cols.map(function (c) {
        var v = r[c];
        if (typeof v === 'number' && isNaN(v)) v = '';
        return csvEscape(v);
      }).join(',');
    });

    var csv = headerLabels.map(csvEscape).join(',') + '\r\n' + rows.join('\r\n');
    var blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    var stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = 'pri-leaderboard-' + stamp + '.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function applyFiltersAndSort() {
    var year = document.getElementById('f-year').value;
    var team = document.getElementById('f-team').value;
    var pos = document.getElementById('f-pos').value;
    var minPA = parseInt(document.getElementById('f-pa').value, 10) || 0;
    var search = document.getElementById('f-search').value.trim().toLowerCase();
    var rookieBox = document.getElementById('f-rookies');
    var rookiesOnly = rookieBox ? rookieBox.checked : false;

    var teamFilterOn = team && hasTeam;
    var posFilterOn = pos && hasPos;
    var notes = [];
    if (team && !hasTeam) notes.push('Team data is not in the data file yet, so the team filter is not applied');
    if (pos && !hasPos) notes.push('Position data is not in the data file yet, so the position filter is not applied');

    var filtered = allRows.filter(function (r) {
      if (year && String(r.Year) !== String(year)) return false;
      if (teamFilterOn && r.Team !== team) return false;
      if (posFilterOn) {
        var plist = String(r.Position).toUpperCase().split(/[\/,]/);
        var want = pos === 'OF' ? ['OF','LF','CF','RF'] : [pos];
        if (!plist.some(function (p) { return want.indexOf(p) !== -1; })) return false;
      }
      if ((r.PA || 0) < minPA) return false;
      if (rookiesOnly && String(r.Rookie).toUpperCase() !== 'Y') return false;
      if (search && (!r.Name || r.Name.toLowerCase().indexOf(search) === -1)) return false;
      return true;
    });

    filtered.sort(function (a, b) {
      var av = a[sortKey], bv = b[sortKey];
      var cmp;
      if (typeof av === 'number' && typeof bv === 'number') {
        cmp = av - bv;
      } else {
        cmp = String(av).localeCompare(String(bv));
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    lastFilteredRows = filtered;
    renderRows(filtered, !year);
    document.getElementById('rowcount').textContent =
      filtered.length + (filtered.length === 1 ? ' player shown' : ' players shown') +
      ' (out of ' + allRows.length + ' total)' + (notes.length ? ' \u2014 ' + notes.join('; ') + '.' : '');
  }

  function renderRows(rows, showYear) {
    var tbody = document.getElementById('leaderboard-body');
    if (rows.length === 0) {
      tbody.innerHTML = '<tr><td colspan="' + activeCols.length + '" style="text-align:center; opacity:.6; padding:24px;">No players match these filters.</td></tr>';
      return;
    }
    var html = rows.map(function (r) {
      var cells = activeCols.map(function (c) {
        if (c === 'Name') {
          var yr = showYear ? ' <span style="opacity:.55; font-size:.78em;">' + esc(r.Year) + '</span>' : '';
          return '<td class="name">' + formatCell(c, r[c]) + yr + '</td>';
        }
        if (c === 'PRI') return '<td style="' + priStyle(r.PRI) + '">' + formatCell(c, r[c]) + '</td>';
        return '<td' + (DECIMAL_COLS.indexOf(c) !== -1 ? ' class="statcol"' : '') + '>' + formatCell(c, r[c]) + '</td>';
      }).join('');
      return '<tr>' + cells + '</tr>';
    }).join('');
    tbody.innerHTML = html;
  }

  function updateSortHeaders() {
    document.querySelectorAll('#leaderboard th[data-key]').forEach(function (th) {
      th.classList.toggle('sorted', th.dataset.key === sortKey);
      var arrow = th.querySelector('.arrow');
      if (!arrow) return;
      if (th.dataset.key === sortKey) {
        arrow.innerHTML = sortDir === 'asc' ? '&uarr;' : '&darr;';
      } else {
        arrow.innerHTML = '&#8597;';
      }
    });
  }

  // Team / Position are optional: when the data file has none, hide their column and filters.
  function applyOptionalColumns(rows) {
    hasTeam = rows.some(function (r) { return r.Team; });
    hasPos = rows.some(function (r) { return r.Position; });
    var table = document.getElementById('leaderboard');
    var hide = [];
    if (!hasTeam) hide.push(2);
    if (!hasPos) hide.push(3);
    if (!hide.length) return;
    var style = document.createElement('style');
    style.textContent = hide.map(function (n) {
      return '#leaderboard thead tr:not(.grouprow) th:nth-child(' + n + '), #leaderboard td:nth-child(' + n + '){display:none;}';
    }).join(' ') + ' #leaderboard td.name{white-space:nowrap;}';
    document.head.appendChild(style);
    var cols = table.querySelectorAll('colgroup col');
    hide.slice().reverse().forEach(function (n) { if (cols[n - 1]) cols[n - 1].parentNode.removeChild(cols[n - 1]); });
    var blank = table.querySelector('.grouprow th.blank');
    if (blank) blank.setAttribute('colspan', String((parseInt(blank.getAttribute('colspan'), 10) || 7) - hide.length));
  }


  // If a browser serves an older cached page without the Age header, add it here
  // so the header row always lines up with the data columns.
  function ensureAgeHeader() {
    var table = document.getElementById('leaderboard');
    if (!table || table.querySelector('th[data-key="Age"]')) return;
    var pa = table.querySelector('th[data-key="PA"]');
    if (!pa) return;
    var th = document.createElement('th');
    th.setAttribute('data-key', 'Age');
    th.setAttribute('data-type', 'number');
    th.innerHTML = 'Age* <span class="arrow">&#8597;</span>';
    pa.parentNode.insertBefore(th, pa.nextSibling);
    var cols = table.querySelectorAll('colgroup col');
    var paIdx = Array.prototype.indexOf.call(pa.parentNode.children, pa);
    if (cols.length > paIdx) {
      var col = document.createElement('col');
      col.style.width = '50px';
      cols[paIdx].parentNode.insertBefore(col, cols[paIdx].nextSibling);
    }
    var blank = table.querySelector('.grouprow th.blank');
    if (blank) blank.setAttribute('colspan', String((parseInt(blank.getAttribute('colspan'), 10) || 4) + 1));
  }

  function syncPriOnly() {
    var on = document.getElementById('f-poronly').checked;
    var table = document.getElementById('leaderboard');
    table.classList.toggle('por-only', on && !isCustom());
    table.classList.toggle('custom-pri', on && isCustom());
  }

  // Default order: the page's original header (group row, section lines). Custom order: one plain header row.
  function applyColumnLayout() {
    var table = document.getElementById('leaderboard');
    var thead = table.querySelector('thead');
    var cg = table.querySelector('colgroup');
    if (isCustom()) {
      table.classList.add('custom');
      thead.innerHTML = '<tr>' + activeCols.map(function (c) {
        return '<th data-key="' + c + '" data-type="' + (NUMERIC_COLS.indexOf(c) !== -1 ? 'number' : 'string') + '"' +
          (DECIMAL_COLS.indexOf(c) !== -1 ? ' class="statcol"' : '') + '>' + esc(COL_LABELS[c] || c) + ' <span class="arrow">&#8597;</span></th>';
      }).join('') + '</tr>';
      if (cg) cg.parentNode.removeChild(cg);
    } else {
      table.classList.remove('custom');
      thead.innerHTML = originalHead;
      if (!cg && originalColgroup !== null) {
        cg = document.createElement('colgroup');
        cg.innerHTML = originalColgroup;
        table.insertBefore(cg, table.firstChild);
      }
    }
    syncPriOnly();
    updateSortHeaders();
  }

  function openColumnPicker() {
    var draft = activeCols.slice(1);
    var selected = null;
    var overlay = document.createElement('div');
    overlay.className = 'colpicker-overlay';
    overlay.innerHTML =
      '<div class="colpicker" role="dialog" aria-modal="true" aria-label="Customize columns">' +
        '<h3>Customize Columns</h3>' +
        '<p class="cp-help">Check a column on the left to add it. Click a column on the right, then use the arrows to change its order. Uncheck it to remove it.</p>' +
        '<div class="cp-lists">' +
          '<div class="cp-col"><div class="cp-title">Available</div><ul class="cp-list" id="cp-avail"></ul></div>' +
          '<div class="cp-col"><div class="cp-title">In the table</div><ul class="cp-list" id="cp-chosen"></ul>' +
            '<div class="cp-move"><button type="button" id="cp-up" aria-label="Move up">&uarr; Up</button>' +
            '<button type="button" id="cp-down" aria-label="Move down">&darr; Down</button></div></div>' +
        '</div>' +
        '<div class="cp-actions">' +
          '<button type="button" class="cp-link" id="cp-default">Restore default</button>' +
          '<span style="flex:1"></span>' +
          '<button type="button" class="cp-btn" id="cp-cancel">Cancel</button>' +
          '<button type="button" class="cp-btn primary" id="cp-apply">Apply</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(overlay);

    function draw() {
      var avail = DEFAULT_COLS.filter(function (c) { return c !== 'Name' && draft.indexOf(c) === -1; });
      overlay.querySelector('#cp-avail').innerHTML = avail.length ? avail.map(function (c) {
        return '<li><label><input type="checkbox" data-add="' + c + '"> ' + esc(COL_LABELS[c] || c) + '</label></li>';
      }).join('') : '<li class="cp-empty">All columns are in the table</li>';
      overlay.querySelector('#cp-chosen').innerHTML =
        '<li class="cp-fixed"><label><input type="checkbox" checked disabled> Name <span class="cp-note">(always first)</span></label></li>' +
        draft.map(function (c) {
          return '<li class="cp-item' + (c === selected ? ' sel' : '') + '" data-key="' + c + '"><label><input type="checkbox" checked data-remove="' + c + '"></label>' +
            '<span class="cp-name">' + esc(COL_LABELS[c] || c) + '</span></li>';
        }).join('');
      var idx = draft.indexOf(selected);
      overlay.querySelector('#cp-up').disabled = idx <= 0;
      overlay.querySelector('#cp-down').disabled = idx === -1 || idx >= draft.length - 1;
    }
    function close() { document.removeEventListener('keydown', onKey); overlay.parentNode.removeChild(overlay); }
    function onKey(e) { if (e.key === 'Escape') close(); }
    document.addEventListener('keydown', onKey);

    overlay.addEventListener('click', function (e) {
      var t = e.target;
      if (t === overlay) { close(); return; }
      if (t.dataset && t.dataset.add) { draft.push(t.dataset.add); selected = t.dataset.add; draw(); return; }
      if (t.dataset && t.dataset.remove) { draft.splice(draft.indexOf(t.dataset.remove), 1); if (selected === t.dataset.remove) selected = null; draw(); return; }
      var item = t.closest ? t.closest('.cp-item') : null;
      if (item && !(t.tagName === 'INPUT')) { selected = item.dataset.key; draw(); return; }
      var i = draft.indexOf(selected);
      if (t.id === 'cp-up' && i > 0) { draft.splice(i - 1, 0, draft.splice(i, 1)[0]); draw(); }
      else if (t.id === 'cp-down' && i !== -1 && i < draft.length - 1) { draft.splice(i + 1, 0, draft.splice(i, 1)[0]); draw(); }
      else if (t.id === 'cp-default') { draft = DEFAULT_COLS.slice(1); selected = null; draw(); }
      else if (t.id === 'cp-cancel') { close(); }
      else if (t.id === 'cp-apply') {
        activeCols = ['Name'].concat(draft);
        saveCols();
        applyColumnLayout();
        applyFiltersAndSort();
        close();
      }
    });
    draw();
  }

  function init(rows) {
    ensureAgeHeader();
    allRows = rows;
    applyOptionalColumns(rows);
    var years = YEARS.slice();
    uniqueSorted(rows, 'Year').forEach(function (y) { if (years.indexOf(y) === -1) years.push(y); });
    years.sort(function (a, b) { return b - a; });
    var known = {}; TEAMS.forEach(function (t) { known[t[0]] = true; });
    var teams = TEAMS.slice();
    uniqueSorted(rows, 'Team').forEach(function (t) { if (!known[t]) teams.push([t, t]); });
    var positions = POSITIONS.slice();
    uniqueSorted(rows, 'Position').forEach(function (p) { if (positions.indexOf(p) === -1 && !/[\/,]/.test(p)) positions.push(p); });
    populateFilter(document.getElementById('f-year'), years);
    populateFilter(document.getElementById('f-team'), teams);
    populateFilter(document.getElementById('f-pos'), positions);

    document.getElementById('f-year').addEventListener('change', applyFiltersAndSort);
    document.getElementById('f-team').addEventListener('change', applyFiltersAndSort);
    document.getElementById('f-pos').addEventListener('change', applyFiltersAndSort);
    document.getElementById('f-pa').addEventListener('change', applyFiltersAndSort);
    document.getElementById('f-search').addEventListener('input', applyFiltersAndSort);
    var rookieBox = document.getElementById('f-rookies');
    if (rookieBox) rookieBox.addEventListener('change', applyFiltersAndSort);

    var priOnly = document.getElementById('f-poronly');
    priOnly.addEventListener('change', syncPriOnly);

    // default Year to the newest season in the data file
    var DEFAULT_YEAR = years.length ? years[0] : '';
    var yearSelect = document.getElementById('f-year');
    yearSelect.value = DEFAULT_YEAR;

    document.getElementById('reset-filters').addEventListener('click', function () {
      document.getElementById('f-year').value = DEFAULT_YEAR;
      document.getElementById('f-team').value = '';
      document.getElementById('f-pos').value = '';
      document.getElementById('f-pa').value = '0';
      document.getElementById('f-search').value = '';
      priOnly.checked = false;
      if (rookieBox) rookieBox.checked = false;
      if (isCustom()) {
        activeCols = DEFAULT_COLS.slice();
        saveCols();
        applyColumnLayout();
      }
      syncPriOnly();
      applyFiltersAndSort();
    });

    document.querySelector('#leaderboard thead').parentNode.addEventListener('click', function (e) {
      var th = e.target.closest ? e.target.closest('th[data-key]') : null;
      if (!th || !th.closest('thead')) return;
      var key = th.dataset.key;
      if (sortKey === key) {
        sortDir = sortDir === 'asc' ? 'desc' : 'asc';
      } else {
        sortKey = key;
        sortDir = 'desc';
      }
      updateSortHeaders();
      applyFiltersAndSort();
    });

    document.getElementById('export-csv').addEventListener('click', exportToCSV);

    var table = document.getElementById('leaderboard');
    originalHead = table.querySelector('thead').innerHTML;
    var cg = table.querySelector('colgroup');
    originalColgroup = cg ? cg.innerHTML : null;
    var custBtn = document.getElementById('customize-cols');
    if (custBtn) custBtn.addEventListener('click', openColumnPicker);
    applyColumnLayout();

    updateSortHeaders();
    applyFiltersAndSort();
  }

  fetch(DATA_URL)
    .then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.text();
    })
    .then(function (text) {
      var result = validate(parseCSV(text));
      showWarnings(result.warnings);
      if (!result.rows.length) {
        document.getElementById('rowcount').textContent = 'No player data could be loaded.';
        return;
      }
      init(result.rows);
    })
    .catch(function (err) {
      document.getElementById('rowcount').textContent = 'Could not load player data (' + err + ').';
      console.error(err);
    });
})();
