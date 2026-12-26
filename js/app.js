// Inicialização e roteamento entre abas.
let activeTab = 'dashboard';

const TAB_RENDERERS = {
  dashboard: renderDashboard,
  personagens: renderCharacters,
  locais: renderLocations,
  manuscrito: renderManuscript,
  timeline: renderTimeline,
  plantas: renderPlantPayoff,
  busca: renderSearch,
};

function switchTab(tab) {
  activeTab = tab;
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  renderActiveTab();
}

function renderActiveTab() {
  const root = document.getElementById('tab-content');
  root.innerHTML = '';
  (TAB_RENDERERS[activeTab] || renderDashboard)(root);
}

const THEMES = [
  { value: 'neutro', label: 'Neutro' },
  { value: 'fantasia', label: 'Fantasia' },
  { value: 'scifi', label: 'Sci-Fi' },
  { value: 'noir', label: 'Noir' },
];

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme || 'neutro';
}

async function init() {
  state = await loadData();
  document.getElementById('app-title').textContent = state.project.title || 'Meu Livro';
  applyTheme(state.project.theme);

  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.getElementById('btn-export-json').addEventListener('click', () => exportData(state));
  document.getElementById('btn-export-txt').addEventListener('click', () => exportManuscriptText(state));
  document.getElementById('btn-import-json').addEventListener('click', () => document.getElementById('import-file-input').click());
  document.getElementById('import-file-input').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    importDataFromFile(file, (err, parsed) => {
      if (err) { alert('Arquivo inválido: ' + err.message); return; }
      if (!confirm('Importar irá substituir os dados atuais. Continuar?')) return;
      state = Object.assign(seedData(), parsed, { project: Object.assign(seedData().project, parsed.project || {}) });
      markDirty();
      document.getElementById('app-title').textContent = state.project.title;
      applyTheme(state.project.theme);
      renderActiveTab();
    });
    e.target.value = '';
  });

  setupDiskFolderUI();
  switchTab('dashboard');
}

function setupDiskFolderUI() {
  const btn = document.getElementById('btn-connect-folder');
  if (!FS_SUPPORTED) {
    btn.textContent = 'Pasta local (sem suporte neste navegador)';
    btn.disabled = true;
    btn.title = 'Use Chrome ou Edge para salvar automaticamente em disco. Use Exportar/Importar como alternativa.';
    return;
  }
  updateDiskFolderButton();
  btn.addEventListener('click', async () => {
    try {
      await connectProjectFolder();
      updateDiskFolderButton();
      const ok = await writeDiskData(state);
      setSaveIndicator(ok ? 'diskSaved' : 'error');
    } catch (e) {
      if (e.name !== 'AbortError') alert('Não foi possível conectar a pasta: ' + e.message);
    }
  });
}

function updateDiskFolderButton() {
  const btn = document.getElementById('btn-connect-folder');
  btn.textContent = diskLink.connected ? '📁 Pasta conectada (data/livro.json)' : '📁 Conectar pasta do projeto';
}

window.addEventListener('DOMContentLoaded', init);
