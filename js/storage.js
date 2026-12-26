// Camada de persistência:
//  1) localStorage = cache rápido, sempre disponível, autosave a cada mudança.
//  2) File System Access API (Chrome/Edge) = gravação real em disco, em data/livro.json
//     dentro da pasta do projeto, para então versionar com git.
//  3) Fallback manual (Exportar/Importar JSON) para navegadores sem suporte à API acima.
const STORAGE_KEY = 'scriptorium_data_v1';
const HANDLE_DB_NAME = 'scriptorium_handles';
const HANDLE_STORE = 'handles';
const DATA_FILE_NAME = 'livro.json';

function uid(prefix) {
  const rnd = (crypto.randomUUID ? crypto.randomUUID() : (Date.now().toString(36) + Math.random().toString(36).slice(2)));
  return (prefix ? prefix + '_' : '') + rnd.replace(/-/g, '').slice(0, 12);
}

function seedData() {
  return {
    version: 1,
    project: { title: 'Meu Livro', author: '', wordGoal: 80000, theme: 'neutro' },
    characters: [],
    locations: [],
    chapters: [],
    scenes: [],
    plantPayoffs: [],
  };
}

function loadFromLocalStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return seedData();
    const parsed = JSON.parse(raw);
    const base = seedData();
    return Object.assign(base, parsed, {
      project: Object.assign(base.project, parsed.project || {}),
    });
  } catch (e) {
    console.error('Falha ao carregar dados do localStorage, iniciando vazio.', e);
    return seedData();
  }
}

function saveToLocalStorage(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    console.error('Falha ao salvar no localStorage', e);
  }
}

function setSaveIndicator(status) {
  const el = document.getElementById('save-indicator');
  if (!el) return;
  const map = {
    saving: ['Salvando…', 'saving'],
    saved: ['Salvo', 'saved'],
    diskSaved: ['Salvo em disco', 'saved'],
    error: ['Erro ao salvar', 'error'],
  };
  const [text, cls] = map[status] || map.saved;
  el.textContent = text;
  el.className = 'save-indicator ' + cls;
}

// ---- IndexedDB: guarda o handle do diretório entre sessões ----
function openHandleDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(HANDLE_DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(HANDLE_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(key) {
  const db = await openHandleDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(HANDLE_STORE, 'readonly');
    const req = tx.objectStore(HANDLE_STORE).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key, value) {
  const db = await openHandleDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(HANDLE_STORE, 'readwrite');
    tx.objectStore(HANDLE_STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

const FS_SUPPORTED = typeof window.showDirectoryPicker === 'function';

// Estado da conexão com a pasta em disco.
const diskLink = {
  dirHandle: null,
  fileHandle: null,
  connected: false,
};

async function verifyPermission(handle, mode) {
  const opts = { mode };
  if ((await handle.queryPermission(opts)) === 'granted') return true;
  if ((await handle.requestPermission(opts)) === 'granted') return true;
  return false;
}

// Tenta restaurar a conexão salva de uma sessão anterior, sem pedir diálogo
// (só reusa permissão já concedida; se tiver expirado, fica desconectado até o usuário clicar de novo).
async function tryRestoreDiskLink() {
  if (!FS_SUPPORTED) return false;
  try {
    const dirHandle = await idbGet('projectDir');
    if (!dirHandle) return false;
    const ok = await verifyPermission(dirHandle, 'readwrite');
    if (!ok) return false;
    const fileHandle = await dirHandle.getFileHandle(DATA_FILE_NAME, { create: true });
    diskLink.dirHandle = dirHandle;
    diskLink.fileHandle = fileHandle;
    diskLink.connected = true;
    return true;
  } catch (e) {
    console.warn('Não foi possível restaurar a pasta do projeto automaticamente.', e);
    return false;
  }
}

async function connectProjectFolder() {
  if (!FS_SUPPORTED) throw new Error('Este navegador não suporta conectar pastas (use Chrome ou Edge).');
  const dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
  // Garante/usa uma subpasta "data" dentro da pasta escolhida.
  const dataDir = await dirHandle.getDirectoryHandle('data', { create: true });
  const fileHandle = await dataDir.getFileHandle(DATA_FILE_NAME, { create: true });
  diskLink.dirHandle = dataDir;
  diskLink.fileHandle = fileHandle;
  diskLink.connected = true;
  await idbSet('projectDir', dataDir);
  return true;
}

function disconnectProjectFolder() {
  diskLink.dirHandle = null;
  diskLink.fileHandle = null;
  diskLink.connected = false;
}

async function readDiskData() {
  if (!diskLink.connected) return null;
  try {
    const file = await diskLink.fileHandle.getFile();
    const text = await file.text();
    if (!text.trim()) return null;
    return JSON.parse(text);
  } catch (e) {
    console.error('Falha ao ler data/livro.json', e);
    return null;
  }
}

async function writeDiskData(data) {
  if (!diskLink.connected) return false;
  try {
    const writable = await diskLink.fileHandle.createWritable();
    await writable.write(JSON.stringify(data, null, 2));
    await writable.close();
    return true;
  } catch (e) {
    console.error('Falha ao gravar data/livro.json', e);
    return false;
  }
}

// Carrega o estado inicial: prioriza o arquivo em disco (se já houver pasta conectada
// de sessões anteriores), caindo para o cache do localStorage.
async function loadData() {
  const restored = await tryRestoreDiskLink();
  if (restored) {
    const diskData = await readDiskData();
    if (diskData) {
      const base = seedData();
      const merged = Object.assign(base, diskData, { project: Object.assign(base.project, diskData.project || {}) });
      saveToLocalStorage(merged); // mantém o cache local em sincronia
      return merged;
    }
  }
  return loadFromLocalStorage();
}

let saveTimer = null;
function saveData(data) {
  setSaveIndicator('saving');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    saveToLocalStorage(data);
    if (diskLink.connected) {
      const ok = await writeDiskData(data);
      setSaveIndicator(ok ? 'diskSaved' : 'error');
    } else {
      setSaveIndicator('saved');
    }
  }, 300);
}

function exportData(data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `scriptorium-backup-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function exportManuscriptText(data) {
  const chapters = [...data.chapters].sort((a, b) => a.order - b.order);
  let out = `${data.project.title}\n${data.project.author ? 'por ' + data.project.author : ''}\n\n`;
  for (const ch of chapters) {
    out += `\n\n${'='.repeat(40)}\n${ch.title}\n${'='.repeat(40)}\n`;
    const scenes = data.scenes.filter(s => s.chapterId === ch.id).sort((a, b) => a.order - b.order);
    for (const sc of scenes) {
      const tmp = document.createElement('div');
      tmp.innerHTML = sc.content || '';
      out += `\n\n--- ${sc.title} ---\n\n${tmp.textContent.trim()}\n`;
    }
  }
  const blob = new Blob([out], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${data.project.title.replace(/[^\w\-]+/g, '_')}.txt`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function importDataFromFile(file, callback) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      callback(null, parsed);
    } catch (e) {
      callback(e);
    }
  };
  reader.onerror = () => callback(reader.error);
  reader.readAsText(file);
}
