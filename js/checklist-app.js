import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js';
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  getDocs,
  runTransaction,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
import { firebaseConfig, loginIdToEmail, emailToLoginId } from './firebase-config.js';

const VENUE_ID = 'kiriyaga';
const STORAGE_KEY = 'souzoku-rakugo-kiriyaga-checklist-v2';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const secondaryApp = initializeApp(firebaseConfig, 'Secondary');
const secondaryAuth = getAuth(secondaryApp);

let currentUser = null;
let currentVenue = null;
let venueUpdatedAt = null;
let masterEditMode = false;
let saveTimer = null;

const ROLE_TABS = {
  admin: ['page-intro', 'page-report', 'page-insights', 'page-checklist', 'page-table', 'page-admin'],
  inputter: ['page-insights', 'page-checklist', 'page-table'],
  viewer: ['page-insights', 'page-checklist', 'page-table'],
};

function canEdit() {
  return currentUser && (currentUser.role === 'admin' || currentUser.role === 'inputter');
}

function canEditMaster() {
  return canEdit() && masterEditMode;
}

function roleLabel(role) {
  return { admin: '管理者', inputter: '入力者', viewer: '閲覧者' }[role] || role;
}

function setReadOnly(readOnly) {
  document.body.classList.toggle('is-readonly', readOnly);
  document.querySelectorAll('#page-checklist input, #page-checklist select, #page-checklist textarea, #page-checklist button.must-toggle').forEach((el) => {
    if (el.id === 'btnMasterEdit') return;
    el.disabled = readOnly;
  });
  document.querySelectorAll('#page-table input, #page-table select').forEach((el) => {
    el.disabled = readOnly;
  });
}

function applyRole(role) {
  const allowed = new Set(ROLE_TABS[role] || []);
  document.querySelectorAll('.nav-tab').forEach((tab) => {
    const page = tab.dataset.page;
    tab.style.display = allowed.has(page) ? '' : 'none';
    tab.dataset.roleScope = allowed.has(page) ? 'allowed' : 'hidden';
  });
  document.querySelectorAll('[data-admin-only]').forEach((el) => {
    el.style.display = role === 'admin' ? '' : 'none';
  });
  document.querySelectorAll('[data-edit-only]').forEach((el) => {
    el.style.display = canEdit() ? '' : 'none';
  });
  setReadOnly(!canEdit());
  const userBar = document.getElementById('userBar');
  if (userBar && currentUser) {
    userBar.textContent = `${currentUser.displayName || currentUser.id}（${roleLabel(role)}）`;
  }
  if (!allowed.has(document.querySelector('.nav-tab.active')?.dataset.page)) {
    const first = document.querySelector('.nav-tab[data-role-scope="allowed"]');
    if (first) showPage(first.dataset.page);
  }
}

function showLogin(message) {
  document.getElementById('loginGate').hidden = false;
  document.getElementById('appRoot').hidden = true;
  const err = document.getElementById('loginError');
  if (err) {
    err.textContent = message || '';
    err.hidden = !message;
  }
}

function showApp() {
  document.getElementById('loginGate').hidden = true;
  document.getElementById('appRoot').hidden = false;
}

function authErrorMessage(code) {
  const map = {
    'auth/invalid-credential': 'IDまたはパスワードが正しくありません',
    'auth/user-not-found': 'IDまたはパスワードが正しくありません',
    'auth/wrong-password': 'IDまたはパスワードが正しくありません',
    'auth/invalid-email': 'IDの形式が正しくありません',
    'auth/too-many-requests': '試行回数が多すぎます。しばらく待ってください',
  };
  return map[code] || 'ログインに失敗しました';
}

async function loadUserProfile(firebaseUser) {
  const ref = doc(db, 'users', firebaseUser.uid);
  let snap = await getDoc(ref);

  if (!snap.exists()) {
    const allUsers = await getDocs(collection(db, 'users'));
    const role = allUsers.empty ? 'admin' : null;
    if (!role) throw new Error('ユーザーが登録されていません。管理者に連絡してください');
    const profile = {
      loginId: emailToLoginId(firebaseUser.email),
      email: firebaseUser.email,
      role,
      displayName: emailToLoginId(firebaseUser.email),
      createdAt: new Date().toISOString(),
    };
    await setDoc(ref, profile);
    snap = await getDoc(ref);
  }

  const data = snap.data();
  return {
    uid: firebaseUser.uid,
    id: data.loginId || emailToLoginId(firebaseUser.email),
    role: data.role,
    displayName: data.displayName || data.loginId,
    email: firebaseUser.email,
  };
}

async function ensureVenue() {
  const ref = doc(db, 'venues', VENUE_ID);
  const snap = await getDoc(ref);
  if (snap.exists()) return;

  if (!canEdit()) throw new Error('会場データがまだ作成されていません');

  await setDoc(ref, {
    id: VENUE_ID,
    name: '桐ヶ谷斎場',
    master: window.DATA,
    state: { meta: { inspectDate: '2026-09-07' }, items: {} },
    updatedAt: new Date().toISOString(),
    updatedBy: currentUser.id,
  });
}

async function loadVenueData() {
  await ensureVenue();
  const ref = doc(db, 'venues', VENUE_ID);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('会場データが見つかりません');

  const venue = snap.data();
  currentVenue = venue;
  venueUpdatedAt = venue.updatedAt;
  window.DATA = venue.master;
  window.state = venue.state || { meta: {}, items: {} };
  document.getElementById('venueName').value = venue.name || '桐ヶ谷斎場';
  restoreMeta();
  renderWhyTable();
  renderChecklist();
  enhanceReportTables();
  updateProgress();
  renderTableView();
  populateMasterAddSelects();
}

async function persistVenue() {
  if (!canEdit() || !currentVenue) return;

  state.meta = {
    inspector: document.getElementById('inspector').value,
    inspectDate: document.getElementById('inspectDate').value,
    globalMemo: document.getElementById('globalMemo').value,
    updatedAt: new Date().toISOString(),
  };

  const ref = doc(db, 'venues', VENUE_ID);
  const payload = {
    name: document.getElementById('venueName').value,
    master: window.DATA,
    state: window.state,
    updatedAt: new Date().toISOString(),
    updatedBy: currentUser.id,
  };

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('会場データが見つかりません');
      const current = snap.data();
      if (venueUpdatedAt && current.updatedAt && current.updatedAt !== venueUpdatedAt) {
        throw new Error('他のユーザーが先に更新しました。再読み込みしてください');
      }
      tx.update(ref, payload);
    });
    venueUpdatedAt = payload.updatedAt;
    document.getElementById('saveStatus').textContent = '自動保存：' + new Date().toLocaleTimeString('ja-JP');
    updateProgress();
    renderTableView();
  } catch (err) {
    document.getElementById('saveStatus').textContent = '保存失敗：' + err.message;
    if (err.message.includes('再読み込み') && confirm(err.message + '\n再読み込みしますか？')) {
      await loadVenueData();
    }
  }
}

function scheduleSave() {
  if (!canEdit()) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => persistVenue(), 400);
  document.getElementById('saveStatus').textContent = '保存中…';
}

function patchSaveState() {
  window.saveState = function patchedSaveState() {
    state.meta = {
      inspector: document.getElementById('inspector').value,
      inspectDate: document.getElementById('inspectDate').value,
      globalMemo: document.getElementById('globalMemo').value,
      updatedAt: new Date().toISOString(),
    };
    if (canEdit()) scheduleSave();
    else updateProgress();
    document.getElementById('saveStatus').textContent = canEdit()
      ? '自動保存：' + new Date().toLocaleTimeString('ja-JP')
      : '閲覧モード';
  };
}

function flattenRows() {
  const rows = [];
  if (!window.DATA) return rows;

  const push = (section, group, item, isVenue) => {
    const s = getItem(item.id);
    rows.push({
      section, group, id: item.id, name: item.name,
      must: isMust(item.id), checked: !!s.checked,
      status: isVenue ? '' : (s.status || ''),
      memo: s.memo || '', isVenue,
    });
  };

  DATA.venueChecks.items.forEach((item) => push(DATA.venueChecks.title, '', item, true));
  DATA.sections.forEach((sec) => {
    sec.groups.forEach((g) => g.items.forEach((item) => push(sec.title, g.name, item, false)));
  });
  return rows;
}

function statusText(value) {
  const opt = STATUS_OPTIONS.find((o) => o.value === value);
  return opt ? opt.label : '未確認';
}

function renderTableView() {
  const tbody = document.getElementById('tableViewBody');
  if (!tbody || !window.DATA) return;

  const filter = document.getElementById('tableFilter')?.value || 'all';
  let rows = flattenRows();
  if (filter === 'must') rows = rows.filter((r) => r.must);
  if (filter === 'open') rows = rows.filter((r) => !r.checked || (r.isVenue ? !r.memo : !r.status));

  tbody.innerHTML = rows.map((r) => `
    <tr data-id="${esc(r.id)}" class="${r.checked ? 'done' : ''}">
      <td>${esc(r.section)}</td><td>${esc(r.group)}</td>
      <td><code>${esc(r.id)}</code></td><td>${esc(r.name)}</td>
      <td>${r.must ? 'はい' : '—'}</td><td>${r.checked ? '☑' : '—'}</td>
      <td>${r.isVenue ? esc(r.memo || '—') : esc(statusText(r.status))}</td>
      <td>${r.isVenue ? '—' : esc(r.memo || '—')}</td>
      <td><button type="button" class="table-goto" data-goto="${esc(r.id)}">詳細</button></td>
    </tr>
  `).join('');

  tbody.querySelectorAll('.table-goto').forEach((btn) => {
    btn.addEventListener('click', () => goToCheckItem(btn.dataset.goto));
  });
}

function exportCsv() {
  const rows = flattenRows();
  const header = ['セクション', 'グループ', '項目ID', '項目名', '下見必須', '確認済', '判定', 'メモ'];
  const lines = [header.join(',')];
  rows.forEach((r) => {
    lines.push([
      r.section, r.group, r.id, r.name,
      r.must ? 'はい' : 'いいえ', r.checked ? 'はい' : 'いいえ',
      r.isVenue ? r.memo : statusText(r.status),
      r.isVenue ? '' : r.memo,
    ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));
  });
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${VENUE_ID}_checklist.csv`;
  a.click();
}

async function loadUsers() {
  const snap = await getDocs(collection(db, 'users'));
  const users = snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
  const tbody = document.getElementById('adminUsersBody');
  tbody.innerHTML = users.map((u) => `
    <tr>
      <td>${esc(u.loginId || u.id)}</td>
      <td>${esc(u.displayName || '')}</td>
      <td>${esc(roleLabel(u.role))}</td>
      <td>
        <button type="button" class="btn-small" data-reset="${esc(u.email)}">PWリセットメール</button>
        <button type="button" class="btn-small" data-role="${esc(u.uid)}" data-current="${esc(u.role)}">ロール変更</button>
        ${u.uid !== currentUser.uid ? `<button type="button" class="btn-small btn-danger" data-delete="${esc(u.uid)}">削除</button>` : ''}
      </td>
    </tr>
  `).join('');

  tbody.querySelectorAll('[data-reset]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await sendPasswordResetEmail(auth, btn.dataset.reset);
        alert('パスワードリセットメールを送信しました');
      } catch (e) {
        alert('送信に失敗しました: ' + e.message);
      }
    });
  });

  tbody.querySelectorAll('[data-role]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const roles = ['viewer', 'inputter', 'admin'];
      const next = prompt('ロールを入力（viewer / inputter / admin）', btn.dataset.current);
      if (!next || !roles.includes(next)) return;
      await updateDoc(doc(db, 'users', btn.dataset.role), { role: next });
      loadUsers();
    });
  });

  tbody.querySelectorAll('[data-delete]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Firestore のユーザープロファイルを削除します。\nFirebase Console の Authentication からも手動削除してください。')) return;
      await deleteDoc(doc(db, 'users', btn.dataset.delete));
      loadUsers();
    });
  });
}

function bindAdminEvents() {
  if (currentUser?.role !== 'admin') return;
  const form = document.getElementById('adminUserForm');
  if (form && !form.dataset.bound) {
    form.dataset.bound = '1';
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const loginId = String(fd.get('id')).trim();
      const password = String(fd.get('password'));
      const role = String(fd.get('role'));
      const displayName = String(fd.get('displayName') || loginId);
      const email = loginIdToEmail(loginId);

      try {
        const cred = await createUserWithEmailAndPassword(secondaryAuth, email, password);
        await signOut(secondaryAuth);
        await setDoc(doc(db, 'users', cred.user.uid), {
          loginId,
          email,
          role,
          displayName,
          createdAt: new Date().toISOString(),
        });
        form.reset();
        loadUsers();
        alert('ユーザーを登録しました');
      } catch (err) {
        alert('登録に失敗しました: ' + (err.code ? authErrorMessage(err.code) : err.message));
      }
    });
    loadUsers();
  }

  const migrateBtn = document.getElementById('btnMigrateLocal');
  if (migrateBtn && !migrateBtn.dataset.bound) {
    migrateBtn.dataset.bound = '1';
    migrateBtn.addEventListener('click', migrateFromLocalStorage);
  }
}

async function migrateFromLocalStorage() {
  let local;
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('souzoku-rakugo-kiriyaga-checklist-v1');
    if (!raw) return alert('localStorage に移行データがありません');
    local = JSON.parse(raw);
  } catch {
    return alert('localStorage の読み込みに失敗しました');
  }
  if (!confirm('ブラウザに保存されていた入力内容を Firestore へ取り込みますか？')) return;

  const ref = doc(db, 'venues', VENUE_ID);
  await updateDoc(ref, {
    state: local,
    updatedAt: new Date().toISOString(),
    updatedBy: currentUser.id,
  });
  await loadVenueData();
  alert('取り込みが完了しました');
}

function bindMasterEdit() {
  const btn = document.getElementById('btnMasterEdit');
  if (!btn || btn.dataset.bound) return;
  btn.dataset.bound = '1';
  btn.addEventListener('click', () => {
    if (!canEdit()) return;
    masterEditMode = !masterEditMode;
    btn.classList.toggle('active', masterEditMode);
    btn.textContent = masterEditMode ? 'マスタ編集：ON' : 'マスタ編集';
    renderChecklist();
  });
}

function enhanceRenderRow() {
  const original = window.renderRow;
  window.renderRow = function enhancedRenderRow(item, isVenue) {
    const tr = original(item, isVenue);
    if (canEditMaster()) {
      const actions = document.createElement('div');
      actions.className = 'master-actions no-print';
      actions.innerHTML = `
        <button type="button" class="btn-small" data-edit-name>名称</button>
        <button type="button" class="btn-small" data-edit-note>備考</button>
        <button type="button" class="btn-small btn-danger" data-delete-item>削除</button>
      `;
      tr.querySelector('.cell-item')?.appendChild(actions);
      actions.querySelector('[data-edit-name]').addEventListener('click', () => {
        const v = prompt('項目名', item.name);
        if (v === null) return;
        item.name = v.trim() || item.name;
        scheduleSave();
        renderChecklist();
      });
      actions.querySelector('[data-edit-note]').addEventListener('click', () => {
        const v = prompt('備考', item.note || '');
        if (v === null) return;
        item.note = v;
        scheduleSave();
        renderChecklist();
      });
      actions.querySelector('[data-delete-item]').addEventListener('click', () => {
        if (!confirm(`「${item.name}」を削除しますか？`)) return;
        deleteMasterItem(item.id);
        scheduleSave();
        renderChecklist();
      });
    }
    return tr;
  };
}

function deleteMasterItem(id) {
  const vi = DATA.venueChecks.items.findIndex((i) => i.id === id);
  if (vi >= 0) return DATA.venueChecks.items.splice(vi, 1);
  DATA.sections.forEach((sec) => {
    sec.groups.forEach((g) => {
      const idx = g.items.findIndex((i) => i.id === id);
      if (idx >= 0) g.items.splice(idx, 1);
    });
  });
}

function addMasterItem() {
  const section = document.getElementById('masterAddSection').value;
  const group = document.getElementById('masterAddGroup').value.trim();
  const name = document.getElementById('masterAddName').value.trim();
  if (!name) return alert('項目名を入力してください');

  const item = { id: 'x' + Date.now().toString(36), name, note: '', ph: '' };
  if (section === 'venue') {
    DATA.venueChecks.items.push(item);
  } else {
    const sec = DATA.sections.find((s) => s.title === section);
    if (!sec) return alert('セクションが見つかりません');
    let g = sec.groups.find((x) => x.name === group);
    if (!g) { g = { name: group || 'その他', items: [] }; sec.groups.push(g); }
    g.items.push(item);
  }
  document.getElementById('masterAddName').value = '';
  scheduleSave();
  renderChecklist();
  renderTableView();
}

function populateMasterAddSelects() {
  const sel = document.getElementById('masterAddSection');
  if (!sel || !window.DATA) return;
  const options = [`<option value="venue">${esc(DATA.venueChecks.title)}</option>`];
  DATA.sections.forEach((s) => options.push(`<option value="${esc(s.title)}">${esc(s.title)}</option>`));
  sel.innerHTML = options.join('');
}

async function handleAuthUser(firebaseUser) {
  if (!firebaseUser) {
    currentUser = null;
    currentVenue = null;
    showLogin();
    return;
  }
  try {
    currentUser = await loadUserProfile(firebaseUser);
    showApp();
    await loadVenueData();
    applyRole(currentUser.role);
    bindAdminEvents();
    populateMasterAddSelects();
  } catch (err) {
    await signOut(auth);
    showLogin(err.message);
  }
}

async function bootstrap() {
  if (firebaseConfig.apiKey === 'YOUR_API_KEY') {
    showLogin('Firebase 設定が未完了です。js/firebase-config.js を編集してください。');
    return;
  }

  patchSaveState();
  enhanceRenderRow();

  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('loginId').value.trim();
    const password = document.getElementById('loginPassword').value;
    try {
      await signInWithEmailAndPassword(auth, loginIdToEmail(id), password);
    } catch (err) {
      showLogin(authErrorMessage(err.code));
    }
  });

  document.getElementById('btnLogout').addEventListener('click', () => signOut(auth));
  document.getElementById('tableFilter')?.addEventListener('change', renderTableView);
  document.getElementById('btnTableCsv')?.addEventListener('click', exportCsv);
  document.getElementById('btnMasterAdd')?.addEventListener('click', addMasterItem);
  document.getElementById('venueName')?.addEventListener('input', debounce(scheduleSave, 400));
  bindMasterEdit();

  onAuthStateChanged(auth, (user) => handleAuthUser(user));
}

const ChecklistApp = { bootstrap, renderTableView, populateMasterAddSelects, scheduleSave };
window.ChecklistApp = ChecklistApp;
ChecklistApp.bootstrap();
