/* ===========================================================
   ACE Fire LA — Quote Follow-Up Dashboard
   Static site, no backend. Talks directly to the Google Sheets
   API v4 from the browser using an OAuth Client ID (no secret).
   =========================================================== */

const DEFAULTS = {
  clientId: '',
  spreadsheetId: '1MxU4WRuLojqFEBclaEJZTKODDOBArcywN9YR3EECW9w',
  sheetName: 'Quotes',
  textThreshold: 14,
  emailThreshold: 10,
  callThreshold: 5,
};

const SCOPES = 'https://www.googleapis.com/auth/spreadsheets';

// Column layout of the Quotes tab (A=1 ... Q=17)
const COL = {
  quoteNum: 'A', name: 'B', email: 'C', phone: 'D', title: 'E', link: 'F',
  expDate: 'G', total: 'H', daysToExp: 'I', status: 'J',
  sentEmail: 'K', text: 'L', call: 'M', notes: 'N',
};

let CONFIG = loadConfig();
let tokenClient = null;
let accessToken = null;
let allRows = [];
let activeFilter = 'all';
let activeRow = null;

// ---------- Config persistence ----------
function loadConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem('aceDashboardConfig') || '{}');
    return { ...DEFAULTS, ...saved };
  } catch (e) {
    return { ...DEFAULTS };
  }
}
function saveConfig(cfg) {
  localStorage.setItem('aceDashboardConfig', JSON.stringify(cfg));
}

// ---------- Boot ----------
window.addEventListener('DOMContentLoaded', () => {
  populateSettingsForm();
  wireStaticEvents();

  if (!CONFIG.clientId) {
    showStatus('Add your Google OAuth Client ID in Settings to get started.', true);
    openSettings();
    return;
  }

  initGis();
});

function initGis() {
  tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: CONFIG.clientId,
    scope: SCOPES,
    callback: (resp) => {
      if (resp.error) {
        showStatus('Sign-in failed: ' + resp.error, true);
        return;
      }
      accessToken = resp.access_token;
      onSignedIn();
    },
  });
}

function onSignedIn() {
  document.getElementById('signInBtn').classList.add('hidden');
  document.getElementById('signOutBtn').classList.remove('hidden');
  document.getElementById('signedOutState').classList.add('hidden');
  document.getElementById('app').classList.remove('hidden');
  loadQuotes();
}

function onSignedOut() {
  accessToken = null;
  document.getElementById('signInBtn').classList.remove('hidden');
  document.getElementById('signOutBtn').classList.add('hidden');
  document.getElementById('signedOutState').classList.remove('hidden');
  document.getElementById('app').classList.add('hidden');
}

// ---------- Static event wiring ----------
function wireStaticEvents() {
  document.getElementById('signInBtn').addEventListener('click', () => {
    if (!tokenClient) { initGis(); }
    tokenClient.requestAccessToken({ prompt: accessToken ? '' : 'consent' });
  });
  document.getElementById('signOutBtn').addEventListener('click', () => {
    if (accessToken) google.accounts.oauth2.revoke(accessToken, () => {});
    onSignedOut();
  });
  document.getElementById('refreshBtn').addEventListener('click', () => {
    if (accessToken) loadQuotes();
  });
  document.getElementById('settingsBtn').addEventListener('click', openSettings);
  document.getElementById('settingsClose').addEventListener('click', closeSettings);
  document.getElementById('settingsOverlay').addEventListener('click', closeSettings);
  document.getElementById('settingsSave').addEventListener('click', onSaveSettings);

  document.getElementById('drawerClose').addEventListener('click', closeDrawer);
  document.getElementById('drawerOverlay').addEventListener('click', closeDrawer);

  document.getElementById('searchInput').addEventListener('input', renderTable);
  document.getElementById('sortSelect').addEventListener('change', renderTable);
  document.getElementById('channelFilters').addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    document.querySelectorAll('#channelFilters .chip').forEach(c => c.classList.remove('active'));
    btn.classList.add('active');
    activeFilter = btn.dataset.filter;
    renderTable();
  });
}

// ---------- Settings ----------
function populateSettingsForm() {
  document.getElementById('cfgClientId').value = CONFIG.clientId;
  document.getElementById('cfgSpreadsheetId').value = CONFIG.spreadsheetId;
  document.getElementById('cfgSheetName').value = CONFIG.sheetName;
  document.getElementById('cfgTextThreshold').value = CONFIG.textThreshold;
  document.getElementById('cfgEmailThreshold').value = CONFIG.emailThreshold;
  document.getElementById('cfgCallThreshold').value = CONFIG.callThreshold;
}
function openSettings() {
  document.getElementById('settingsOverlay').classList.remove('hidden');
  document.getElementById('settingsModal').classList.remove('hidden');
}
function closeSettings() {
  document.getElementById('settingsOverlay').classList.add('hidden');
  document.getElementById('settingsModal').classList.add('hidden');
}
function onSaveSettings() {
  const needsReinit = document.getElementById('cfgClientId').value.trim() !== CONFIG.clientId;
  CONFIG = {
    clientId: document.getElementById('cfgClientId').value.trim(),
    spreadsheetId: document.getElementById('cfgSpreadsheetId').value.trim(),
    sheetName: document.getElementById('cfgSheetName').value.trim() || 'Quotes',
    textThreshold: Number(document.getElementById('cfgTextThreshold').value) || 0,
    emailThreshold: Number(document.getElementById('cfgEmailThreshold').value) || 0,
    callThreshold: Number(document.getElementById('cfgCallThreshold').value) || 0,
  };
  saveConfig(CONFIG);
  closeSettings();
  if (needsReinit) {
    onSignedOut();
    initGis();
    showStatus('Client ID updated. Please sign in again.', false);
  } else if (accessToken) {
    loadQuotes();
  }
}

// ---------- Data loading ----------
function showStatus(msg, isError) {
  const bar = document.getElementById('statusBar');
  bar.textContent = msg;
  bar.classList.remove('hidden');
  bar.style.background = isError ? 'var(--danger)' : 'var(--flame-dim)';
  bar.style.color = isError ? '#fff' : '#ffd9c4';
  if (!isError) setTimeout(() => bar.classList.add('hidden'), 3000);
}

async function sheetsGet(range) {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${CONFIG.spreadsheetId}/values/${encodeURIComponent(range)}?majorDimension=ROWS`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) throw await res.json().catch(() => new Error(res.statusText));
  return res.json();
}

async function sheetsPut(range, values) {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${CONFIG.spreadsheetId}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`;
  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ range, majorDimension: 'ROWS', values: [values] }),
  });
  if (!res.ok) throw await res.json().catch(() => new Error(res.statusText));
  return res.json();
}

async function loadQuotes() {
  showStatus('Loading quotes…', false);
  try {
    const range = `${CONFIG.sheetName}!A2:N`;
    const data = await sheetsGet(range);
    const values = data.values || [];
    allRows = values
      .map((r, i) => rowFromValues(r, i + 2))
      .filter(r => r.quoteNum !== '');
    if (allRows.length === 0) {
      await diagnoseEmptyLoad();
      return;
    }
    document.getElementById('statusBar').classList.add('hidden');
    renderTable();
  } catch (err) {
    console.error(err);
    const msg = (err && err.error && err.error.message) || 'Could not load the sheet. Check your Spreadsheet ID, sheet name, and that the signed-in account has access.';
    showStatus(msg, true);
    diagnoseEmptyLoad().catch(() => {});
  }
}

// When a load produces no rows, fetch the spreadsheet's real title and tab
// names so the mismatch (wrong file, wrong tab) is visible on screen. If the
// configured tab differs from a real tab only by case/whitespace, fix the
// config and reload automatically.
async function diagnoseEmptyLoad() {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${CONFIG.spreadsheetId}?fields=properties.title,sheets(properties(title))`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!res.ok) return;
  const meta = await res.json();
  const title = (meta.properties && meta.properties.title) || '(unknown)';
  const tabs = (meta.sheets || []).map(s => s.properties.title);

  const nearMiss = tabs.find(t =>
    t !== CONFIG.sheetName &&
    t.trim().toLowerCase() === CONFIG.sheetName.trim().toLowerCase()
  );
  if (nearMiss) {
    CONFIG.sheetName = nearMiss;
    saveConfig(CONFIG);
    showStatus(`Tab name corrected to "${nearMiss}" — reloading…`, false);
    loadQuotes();
    return;
  }

  renderTable();
  showStatus(
    `No quote rows found in tab "${CONFIG.sheetName}". Connected to spreadsheet "${title}" — its tabs are: ${tabs.join(', ')}. ` +
    'If that is the wrong file or tab, fix the Spreadsheet ID or tab name in Settings.',
    true
  );
}

function rowFromValues(r, rowIndex) {
  return {
    rowIndex,
    quoteNum: r[0] || '',
    name: r[1] || '',
    email: r[2] || '',
    phone: r[3] || '',
    title: r[4] || '',
    link: r[5] || '',
    expDate: r[6] || '',
    total: r[7] || '',
    daysToExp: r[8] === '' || r[8] === undefined ? null : Number(r[8]),
    status: r[9] || '',
    sentEmail: r[10] || '',
    text: r[11] || '',
    call: r[12] || '',
    notes: r[13] || '',
  };
}

// ---------- Channel state logic ----------
const DATE_LIKE = /^\d{1,2}\/\d{1,2}(\/\d{2,4})?$/;

function channelState(value, daysToExp, thresholdDays) {
  const v = (value || '').trim();
  if (v === '') {
    if (daysToExp !== null && daysToExp <= thresholdDays) {
      return { state: 'pending', label: 'Due now' };
    }
    return { state: 'waiting', label: 'Not due yet' };
  }
  if (/^not sent$/i.test(v)) {
    return { state: 'notsent', label: 'Not sent' };
  }
  if (DATE_LIKE.test(v)) {
    return { state: 'sent', label: `Sent ${v}` };
  }
  // Short free text = cancellation reason
  return { state: 'cancelled', label: v };
}

function pillHtml(value, daysToExp, thresholdDays) {
  const s = channelState(value, daysToExp, thresholdDays);
  return `<span class="pill pill-${s.state}">${escapeHtml(s.label)}</span>`;
}

// ---------- Rendering ----------
function heatColor(days) {
  if (days === null) return 'var(--border)';
  if (days < 0) return 'var(--danger)';
  if (days <= 7) return 'var(--flame)';
  if (days <= 14) return 'var(--amber)';
  return 'var(--success)';
}

function daysClass(days) {
  if (days === null) return 'days-ok';
  if (days < 0) return 'days-expired';
  if (days <= 7) return 'days-soon';
  return 'days-ok';
}

function matchesFilter(row) {
  if (activeFilter === 'all') return true;
  const states = [
    channelState(row.text, row.daysToExp, CONFIG.textThreshold).state,
    channelState(row.sentEmail, row.daysToExp, CONFIG.emailThreshold).state,
    channelState(row.call, row.daysToExp, CONFIG.callThreshold).state,
  ];
  return states.includes(activeFilter);
}

function matchesSearch(row, q) {
  if (!q) return true;
  const hay = `${row.quoteNum} ${row.name} ${row.title} ${row.phone} ${row.email}`.toLowerCase();
  return hay.includes(q.toLowerCase());
}

function sortRows(rows, mode) {
  const copy = [...rows];
  switch (mode) {
    case 'days-asc':
      copy.sort((a, b) => (a.daysToExp ?? 9999) - (b.daysToExp ?? 9999));
      break;
    case 'days-desc':
      copy.sort((a, b) => (b.daysToExp ?? -9999) - (a.daysToExp ?? -9999));
      break;
    case 'name':
      copy.sort((a, b) => a.name.localeCompare(b.name));
      break;
    case 'quote':
      copy.sort((a, b) => Number(a.quoteNum) - Number(b.quoteNum));
      break;
  }
  return copy;
}

function renderTable() {
  const q = document.getElementById('searchInput').value;
  const sortMode = document.getElementById('sortSelect').value;

  let rows = allRows.filter(r => matchesFilter(r) && matchesSearch(r, q));
  rows = sortRows(rows, sortMode);

  document.getElementById('rowCount').textContent = rows.length;
  const tbody = document.getElementById('tableBody');
  const empty = document.getElementById('emptyState');

  if (rows.length === 0) {
    tbody.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');

  tbody.innerHTML = rows.map(r => `
    <tr data-row="${r.rowIndex}">
      <td class="col-heat"><span class="heat-bar" style="background:${heatColor(r.daysToExp)}"></span></td>
      <td class="quote-num">#${escapeHtml(r.quoteNum)}</td>
      <td>
        <div class="client-name">${escapeHtml(r.name)}</div>
        <div class="client-sub">${escapeHtml(r.phone)}</div>
      </td>
      <td><span class="job-title" title="${escapeHtml(r.title)}">${escapeHtml(r.title)}</span></td>
      <td>${escapeHtml(formatExpDate(r.expDate))}</td>
      <td class="num"><span class="days-value ${daysClass(r.daysToExp)}">${r.daysToExp === null ? '—' : r.daysToExp}</span></td>
      <td class="num amount">${formatAmount(r.total)}</td>
      <td>${pillHtml(r.text, r.daysToExp, CONFIG.textThreshold)}</td>
      <td>${pillHtml(r.sentEmail, r.daysToExp, CONFIG.emailThreshold)}</td>
      <td>${pillHtml(r.call, r.daysToExp, CONFIG.callThreshold)}</td>
      <td class="row-arrow">›</td>
    </tr>
  `).join('');

  tbody.querySelectorAll('tr').forEach(tr => {
    tr.addEventListener('click', () => openDrawer(Number(tr.dataset.row)));
  });
}

function formatAmount(v) {
  const n = Number(v);
  if (isNaN(n) || v === '') return v || '—';
  return '$' + n.toLocaleString();
}

function formatExpDate(v) {
  if (!v) return '—';
  const d = new Date(v);
  if (isNaN(d.getTime())) return v;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ---------- Drawer (row detail + edit) ----------
function openDrawer(rowIndex) {
  activeRow = allRows.find(r => r.rowIndex === rowIndex);
  if (!activeRow) return;

  document.getElementById('drawerTitle').textContent = `Quote #${activeRow.quoteNum} — ${activeRow.name}`;
  document.getElementById('drawerBody').innerHTML = drawerBodyHtml(activeRow);
  wireDrawerEvents();

  document.getElementById('drawerOverlay').classList.remove('hidden');
  document.getElementById('drawer').classList.remove('hidden');
}
function closeDrawer() {
  document.getElementById('drawerOverlay').classList.add('hidden');
  document.getElementById('drawer').classList.add('hidden');
  activeRow = null;
}

function drawerBodyHtml(r) {
  const channels = [
    { key: 'text', col: COL.text, label: 'Text', value: r.text, threshold: CONFIG.textThreshold },
    { key: 'sentEmail', col: COL.sentEmail, label: 'Email', value: r.sentEmail, threshold: CONFIG.emailThreshold },
    { key: 'call', col: COL.call, label: 'Call', value: r.call, threshold: CONFIG.callThreshold },
  ];

  return `
    <div class="detail-block">
      <label>Job</label>
      <div class="value">${escapeHtml(r.title)}</div>
    </div>
    <div class="detail-block">
      <label>Contact</label>
      <div class="value">${escapeHtml(r.email)}${r.phone ? ' · ' + escapeHtml(r.phone) : ''}</div>
    </div>
    <div class="detail-block">
      <label>Expires</label>
      <div class="value">${escapeHtml(formatExpDate(r.expDate))} (${r.daysToExp === null ? '—' : r.daysToExp} days)</div>
    </div>
    ${r.link ? `<div class="detail-block"><label>Quote link</label><div class="value"><a href="${escapeHtml(r.link)}" target="_blank" rel="noopener">Open quote</a></div></div>` : ''}

    ${channels.map(c => channelEditorHtml(c)).join('')}

    <div class="notes-block">
      <label>Follow-up notes</label>
      <div class="notes-existing">${r.notes ? escapeHtml(r.notes) : 'No notes yet.'}</div>
      <textarea id="newNoteInput" placeholder="Add a note (will be timestamped and appended)"></textarea>
      <button id="addNoteBtn" class="btn btn-primary">Add note</button>
    </div>
  `;
}

function channelEditorHtml(c) {
  const s = channelState(c.value, activeRow.daysToExp, c.threshold);
  return `
    <div class="channel-editor" data-channel="${c.key}" data-col="${c.col}">
      <h3>${c.label}</h3>
      <div class="current-state"><span class="pill pill-${s.state}">${escapeHtml(s.label)}</span></div>
      <div class="edit-row">
        <input type="text" class="channel-input" placeholder="e.g. too high, or leave blank to clear" value="${c.value && !DATE_LIKE.test(c.value) && !/^not sent$/i.test(c.value) ? escapeHtml(c.value) : ''}" />
        <button class="btn btn-ghost channel-save">Save</button>
      </div>
      <div class="hint-text">Type a short reason (1–3 words) to mark this channel cancelled. Clear the field and save to reset it to pending.</div>
    </div>
  `;
}

function wireDrawerEvents() {
  document.querySelectorAll('.channel-editor').forEach(block => {
    block.querySelector('.channel-save').addEventListener('click', async () => {
      const col = block.dataset.col;
      const channel = block.dataset.channel;
      const val = block.querySelector('.channel-input').value.trim();
      try {
        await sheetsPut(`${CONFIG.sheetName}!${col}${activeRow.rowIndex}`, [val]);
        activeRow[channel] = val;
        const idx = allRows.findIndex(r => r.rowIndex === activeRow.rowIndex);
        if (idx > -1) allRows[idx][channel] = val;
        showStatus('Saved.', false);
        document.getElementById('drawerBody').innerHTML = drawerBodyHtml(activeRow);
        wireDrawerEvents();
        renderTable();
      } catch (err) {
        console.error(err);
        showStatus('Could not save — check your access to the sheet.', true);
      }
    });
  });

  const addNoteBtn = document.getElementById('addNoteBtn');
  if (addNoteBtn) {
    addNoteBtn.addEventListener('click', async () => {
      const text = document.getElementById('newNoteInput').value.trim();
      if (!text) return;
      const today = new Date();
      const stamp = `${today.getMonth() + 1}/${today.getDate()}`;
      const entry = `${stamp}: ${text}`;
      const updated = activeRow.notes ? `${activeRow.notes}  ${entry}` : entry;
      try {
        await sheetsPut(`${CONFIG.sheetName}!${COL.notes}${activeRow.rowIndex}`, [updated]);
        activeRow.notes = updated;
        const idx = allRows.findIndex(r => r.rowIndex === activeRow.rowIndex);
        if (idx > -1) allRows[idx].notes = updated;
        showStatus('Note added.', false);
        document.getElementById('drawerBody').innerHTML = drawerBodyHtml(activeRow);
        wireDrawerEvents();
      } catch (err) {
        console.error(err);
        showStatus('Could not save the note — check your access to the sheet.', true);
      }
    });
  }
}
