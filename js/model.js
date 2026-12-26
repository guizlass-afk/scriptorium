// Estado em memória + operações sobre os dados (CRUD, menções, contagem de palavras, busca).
const SCENE_STATUSES = [
  { value: 'rascunho', label: 'Rascunho' },
  { value: 'revisao', label: 'Em revisão' },
  { value: 'finalizado', label: 'Finalizado' },
];
const PLANT_STATUSES = [
  { value: 'pendente', label: 'Pendente' },
  { value: 'pago', label: 'Pago (resolvido)' },
];

let state = null; // definido em app.js após loadData()

function markDirty() {
  saveData(state);
}

// ---------- Personagens ----------
function addCharacter(name) {
  const c = { id: uid('char'), name: name || 'Novo personagem', aliases: [], role: '', status: '', tags: [], description: '', notes: '', color: randomColor(), images: [] };
  state.characters.push(c);
  markDirty();
  return c;
}
function deleteCharacter(id) {
  state.characters = state.characters.filter(c => c.id !== id);
  state.scenes.forEach(s => { if (s.povCharacterId === id) s.povCharacterId = ''; });
  stripEntityLinks('character', id);
  markDirty();
}

// ---------- Locais ----------
function addLocation(name) {
  const l = { id: uid('loc'), name: name || 'Novo local', tags: [], description: '', notes: '', images: [] };
  state.locations.push(l);
  markDirty();
  return l;
}
function deleteLocation(id) {
  state.locations = state.locations.filter(l => l.id !== id);
  stripEntityLinks('location', id);
  markDirty();
}

function stripEntityLinks(type, id) {
  state.scenes.forEach(s => {
    if (!s.content) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = s.content;
    tmp.querySelectorAll(`.ent-link[data-type="${type}"][data-id="${id}"]`).forEach(span => {
      span.replaceWith(document.createTextNode(span.textContent));
    });
    s.content = tmp.innerHTML;
  });
}

// ---------- Capítulos ----------
function addChapter(title) {
  const order = state.chapters.length ? Math.max(...state.chapters.map(c => c.order)) + 1 : 0;
  const ch = { id: uid('ch'), title: title || `Capítulo ${state.chapters.length + 1}`, order };
  state.chapters.push(ch);
  markDirty();
  return ch;
}
function deleteChapter(id) {
  const sceneIds = state.scenes.filter(s => s.chapterId === id).map(s => s.id);
  state.scenes = state.scenes.filter(s => s.chapterId !== id);
  state.plantPayoffs = state.plantPayoffs.filter(p => !sceneIds.includes(p.plantSceneId) && !sceneIds.includes(p.payoffSceneId));
  state.chapters = state.chapters.filter(c => c.id !== id);
  markDirty();
}
function moveChapter(id, dir) {
  const sorted = [...state.chapters].sort((a, b) => a.order - b.order);
  const idx = sorted.findIndex(c => c.id === id);
  const swapIdx = idx + dir;
  if (swapIdx < 0 || swapIdx >= sorted.length) return;
  [sorted[idx].order, sorted[swapIdx].order] = [sorted[swapIdx].order, sorted[idx].order];
  markDirty();
}

// ---------- Cenas ----------
function addScene(chapterId, title) {
  const siblings = state.scenes.filter(s => s.chapterId === chapterId);
  const order = siblings.length ? Math.max(...siblings.map(s => s.order)) + 1 : 0;
  const maxChron = state.scenes.length ? Math.max(...state.scenes.map(s => s.chronOrder || 0)) : 0;
  const sc = {
    id: uid('sc'), chapterId, title: title || `Cena ${siblings.length + 1}`, order,
    chronOrder: maxChron + 1, storyDate: '', status: 'rascunho', povCharacterId: '', tags: [], content: '<p></p>', continuity: '',
  };
  state.scenes.push(sc);
  markDirty();
  return sc;
}
function deleteScene(id) {
  state.scenes = state.scenes.filter(s => s.id !== id);
  state.plantPayoffs = state.plantPayoffs.filter(p => p.plantSceneId !== id && p.payoffSceneId !== id);
  markDirty();
}
function moveScene(id, dir) {
  const scene = state.scenes.find(s => s.id === id);
  const siblings = state.scenes.filter(s => s.chapterId === scene.chapterId).sort((a, b) => a.order - b.order);
  const idx = siblings.findIndex(s => s.id === id);
  const swapIdx = idx + dir;
  if (swapIdx < 0 || swapIdx >= siblings.length) return;
  [siblings[idx].order, siblings[swapIdx].order] = [siblings[swapIdx].order, siblings[idx].order];
  markDirty();
}

// ---------- Plantas & Pagamentos ----------
function addPlantPayoff(title) {
  const p = { id: uid('pp'), title: title || 'Nova plantação', description: '', plantSceneId: '', payoffSceneId: '', status: 'pendente' };
  state.plantPayoffs.push(p);
  markDirty();
  return p;
}
function deletePlantPayoff(id) {
  state.plantPayoffs = state.plantPayoffs.filter(p => p.id !== id);
  markDirty();
}

// ---------- Utilidades ----------
function randomColor() {
  const palette = ['#6366f1', '#059669', '#d97706', '#db2777', '#0891b2', '#7c3aed', '#dc2626', '#4d7c0f'];
  return palette[Math.floor(Math.random() * palette.length)];
}

function wordCount(html) {
  if (!html) return 0;
  const tmp = document.createElement('div');
  tmp.innerHTML = html;
  const text = tmp.textContent.trim();
  return text ? text.split(/\s+/).length : 0;
}

function sceneWordCount(scene) { return wordCount(scene.content); }
function chapterWordCount(chapterId) {
  return state.scenes.filter(s => s.chapterId === chapterId).reduce((sum, s) => sum + sceneWordCount(s), 0);
}
function totalWordCount() {
  return state.scenes.reduce((sum, s) => sum + sceneWordCount(s), 0);
}

function sortedChapters() { return [...state.chapters].sort((a, b) => a.order - b.order); }
function scenesOf(chapterId) { return state.scenes.filter(s => s.chapterId === chapterId).sort((a, b) => a.order - b.order); }
function sceneById(id) { return state.scenes.find(s => s.id === id); }
function chapterById(id) { return state.chapters.find(c => c.id === id); }
function characterById(id) { return state.characters.find(c => c.id === id); }
function locationById(id) { return state.locations.find(l => l.id === id); }

// Retorna, para uma entidade (personagem ou local), todas as cenas que a mencionam
// (via span .ent-link inserido no editor), com um trecho de contexto.
function getMentions(type, id) {
  const results = [];
  for (const scene of state.scenes) {
    if (!scene.content) continue;
    const tmp = document.createElement('div');
    tmp.innerHTML = scene.content;
    const spans = tmp.querySelectorAll(`.ent-link[data-type="${type}"][data-id="${id}"]`);
    spans.forEach(span => {
      const full = tmp.textContent;
      const idx = full.indexOf(span.textContent);
      const start = Math.max(0, idx - 40);
      const end = Math.min(full.length, idx + span.textContent.length + 40);
      const snippet = (start > 0 ? '…' : '') + full.slice(start, end).trim() + (end < full.length ? '…' : '');
      results.push({
        sceneId: scene.id,
        sceneTitle: scene.title,
        chapterId: scene.chapterId,
        chapterTitle: (chapterById(scene.chapterId) || {}).title || '—',
        snippet,
      });
    });
  }
  return results;
}

// Busca global simples por texto em personagens, locais, cenas e plantas/pagamentos.
function globalSearch(query) {
  const q = query.trim().toLowerCase();
  if (!q) return { characters: [], locations: [], scenes: [], plantPayoffs: [] };
  const matchesTag = tags => (tags || []).some(t => t.toLowerCase().includes(q));
  const characters = state.characters.filter(c =>
    c.name.toLowerCase().includes(q) || (c.description || '').toLowerCase().includes(q) || matchesTag(c.tags));
  const locations = state.locations.filter(l =>
    l.name.toLowerCase().includes(q) || (l.description || '').toLowerCase().includes(q) || matchesTag(l.tags));
  const scenes = state.scenes.filter(s => {
    const tmp = document.createElement('div');
    tmp.innerHTML = s.content || '';
    return s.title.toLowerCase().includes(q) || tmp.textContent.toLowerCase().includes(q) ||
      (s.continuity || '').toLowerCase().includes(q) || matchesTag(s.tags);
  });
  const plantPayoffs = state.plantPayoffs.filter(p =>
    p.title.toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q));
  return { characters, locations, scenes, plantPayoffs };
}

function parseTags(str) {
  return str.split(',').map(t => t.trim()).filter(Boolean);
}
