// Renderização de cada aba. Cada função recebe o elemento raiz (#tab-content) e o desenha do zero.

let ui = {
  selectedCharacterId: null,
  selectedLocationId: null,
  selectedChapterId: null,
  selectedSceneId: null,
  timelineMode: 'narrativa', // 'narrativa' | 'cronologica'
};

function el(tag, attrs = {}, children = []) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k === 'html') e.innerHTML = v;
    else e.setAttribute(k, v);
  }
  (Array.isArray(children) ? children : [children]).forEach(c => {
    if (c == null) return;
    e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  });
  return e;
}

function statusBadge(value, list) {
  const found = list.find(s => s.value === value) || { label: value || '—' };
  return el('span', { class: `badge badge-${value || 'none'}` }, found.label);
}

// ================= DASHBOARD =================
function renderDashboard(root) {
  const total = totalWordCount();
  const goal = state.project.wordGoal || 0;
  const pct = goal ? Math.min(100, Math.round((total / goal) * 100)) : 0;
  const chapters = sortedChapters();

  root.appendChild(el('div', { class: 'view dashboard' }, [
    el('h1', {}, 'Visão geral'),
    el('div', { class: 'card' }, [
      el('label', {}, 'Título do livro'),
      el('input', {
        value: state.project.title, oninput: (e) => { state.project.title = e.target.value; markDirty(); document.getElementById('app-title').textContent = e.target.value; },
      }),
      el('label', {}, 'Autor(a)'),
      el('input', { value: state.project.author, oninput: (e) => { state.project.author = e.target.value; markDirty(); } }),
      el('label', {}, 'Meta de palavras'),
      el('input', { type: 'number', value: goal, oninput: (e) => { state.project.wordGoal = Number(e.target.value) || 0; markDirty(); updateProgressDisplay(); } }),
      el('label', {}, 'Tema visual'),
      el('select', {
        onchange: (e) => { state.project.theme = e.target.value; markDirty(); applyTheme(e.target.value); },
      }, THEMES.map(t => el('option', { value: t.value, ...(t.value === (state.project.theme || 'neutro') ? { selected: 'selected' } : {}) }, t.label))),
    ]),
    el('div', { class: 'card' }, [
      el('h3', { id: 'progress-label' }, progressLabel(total, goal, pct)),
      el('div', { class: 'progress-bar' }, [el('div', { class: 'progress-fill', id: 'progress-fill' })]),
    ]),
    el('div', { class: 'card' }, [
      el('h3', {}, 'Palavras por capítulo'),
      el('table', { class: 'simple-table' }, [
        el('tbody', {}, chapters.map(ch => el('tr', {}, [
          el('td', {}, ch.title),
          el('td', {}, chapterWordCount(ch.id).toLocaleString('pt-BR')),
        ]))),
      ]),
    ]),
    el('div', { class: 'card stats-grid' }, [
      statTile(state.characters.length, 'Personagens'),
      statTile(state.locations.length, 'Locais'),
      statTile(state.chapters.length, 'Capítulos'),
      statTile(state.scenes.length, 'Cenas'),
    ]),
  ]));
  // progress fill width (evita inline style complexo acima)
  root.querySelector('.progress-fill').style.width = pct + '%';
}

function progressLabel(total, goal, pct) {
  return `Progresso: ${total.toLocaleString('pt-BR')} / ${goal.toLocaleString('pt-BR')} palavras (${pct}%)`;
}

// Atualiza a barra/label de progresso sem re-renderizar a aba (evita perder o foco do campo de meta).
function updateProgressDisplay() {
  const total = totalWordCount();
  const goal = state.project.wordGoal || 0;
  const pct = goal ? Math.min(100, Math.round((total / goal) * 100)) : 0;
  const label = document.getElementById('progress-label');
  const fill = document.getElementById('progress-fill');
  if (label) label.textContent = progressLabel(total, goal, pct);
  if (fill) fill.style.width = pct + '%';
}

function statTile(num, label) {
  return el('div', { class: 'stat-tile' }, [el('div', { class: 'stat-num' }, String(num)), el('div', { class: 'stat-label' }, label)]);
}

// ================= PERSONAGENS =================
function renderCharacters(root) {
  if (!ui.selectedCharacterId && state.characters.length) ui.selectedCharacterId = state.characters[0].id;
  const list = el('div', { class: 'list-pane' }, [
    el('button', { class: 'btn-add', onclick: () => { const c = addCharacter(); ui.selectedCharacterId = c.id; renderActiveTab(); } }, '+ Novo personagem'),
    el('div', { class: 'list-items' }, state.characters.map(c => el('div', {
      class: 'list-item' + (c.id === ui.selectedCharacterId ? ' selected' : ''),
      'data-id': c.id,
      onclick: () => { ui.selectedCharacterId = c.id; renderActiveTab(); },
    }, [
      el('span', { class: 'color-dot', style: `background:${c.color}` }),
      el('span', { class: 'list-item-label' }, c.name),
    ]))),
  ]);

  const detail = el('div', { class: 'detail-pane' });
  const c = characterById(ui.selectedCharacterId);
  if (c) {
    detail.appendChild(el('div', { class: 'detail-form' }, [
      el('div', { class: 'detail-header' }, [
        el('input', { class: 'title-input', value: c.name, oninput: (e) => { c.name = e.target.value; markDirty(); renderListItemsOnly(); } }),
        el('button', { class: 'btn-danger', onclick: () => { if (confirm(`Excluir "${c.name}"?`)) { deleteCharacter(c.id); ui.selectedCharacterId = null; renderActiveTab(); } } }, 'Excluir'),
      ]),
      buildImageGallery(c, renderActiveTab),
      labeledInput('Papel na história', c.role, (v) => { c.role = v; markDirty(); }, 'Protagonista, mentor, antagonista…'),
      labeledInput('Status', c.status, (v) => { c.status = v; markDirty(); }, 'Vivo, morto, desaparecido…'),
      labeledInput('Apelidos/outros nomes (separados por vírgula)', c.aliases.join(', '), (v) => { c.aliases = parseTags(v); markDirty(); }),
      labeledInput('Tags (separadas por vírgula)', c.tags.join(', '), (v) => { c.tags = parseTags(v); markDirty(); }, 'ex: vilão, trilogia-2'),
      labeledTextarea('Descrição', c.description, (v) => { c.description = v; markDirty(); }, 'Aparência, personalidade, história…'),
      labeledTextarea('Notas (continuidade, pesquisa, ideias)', c.notes, (v) => { c.notes = v; markDirty(); }),
      el('h3', {}, 'Aparece em'),
      mentionsList(getMentions('character', c.id)),
    ]));
  } else {
    detail.appendChild(el('p', { class: 'empty-state' }, 'Nenhum personagem ainda. Crie o primeiro à esquerda.'));
  }

  root.appendChild(el('div', { class: 'view split' }, [list, detail]));
}

// ================= LOCAIS =================
function renderLocations(root) {
  if (!ui.selectedLocationId && state.locations.length) ui.selectedLocationId = state.locations[0].id;
  const list = el('div', { class: 'list-pane' }, [
    el('button', { class: 'btn-add', onclick: () => { const l = addLocation(); ui.selectedLocationId = l.id; renderActiveTab(); } }, '+ Novo local'),
    el('div', { class: 'list-items' }, state.locations.map(l => el('div', {
      class: 'list-item' + (l.id === ui.selectedLocationId ? ' selected' : ''),
      'data-id': l.id,
      onclick: () => { ui.selectedLocationId = l.id; renderActiveTab(); },
    }, el('span', { class: 'list-item-label' }, l.name)))),
  ]);

  const detail = el('div', { class: 'detail-pane' });
  const l = locationById(ui.selectedLocationId);
  if (l) {
    detail.appendChild(el('div', { class: 'detail-form' }, [
      el('div', { class: 'detail-header' }, [
        el('input', { class: 'title-input', value: l.name, oninput: (e) => { l.name = e.target.value; markDirty(); renderListItemsOnly(); } }),
        el('button', { class: 'btn-danger', onclick: () => { if (confirm(`Excluir "${l.name}"?`)) { deleteLocation(l.id); ui.selectedLocationId = null; renderActiveTab(); } } }, 'Excluir'),
      ]),
      buildImageGallery(l, renderActiveTab),
      labeledInput('Tags (separadas por vírgula)', l.tags.join(', '), (v) => { l.tags = parseTags(v); markDirty(); }, 'ex: reino-norte, interior'),
      labeledTextarea('Descrição', l.description, (v) => { l.description = v; markDirty(); }, 'Geografia, clima, cultura, atmosfera…'),
      labeledTextarea('Notas', l.notes, (v) => { l.notes = v; markDirty(); }),
      el('h3', {}, 'Aparece em'),
      mentionsList(getMentions('location', l.id)),
    ]));
  } else {
    detail.appendChild(el('p', { class: 'empty-state' }, 'Nenhum local ainda. Crie o primeiro à esquerda.'));
  }

  root.appendChild(el('div', { class: 'view split' }, [list, detail]));
}

function mentionsList(mentions) {
  if (!mentions.length) return el('p', { class: 'empty-state' }, 'Ainda não mencionado em nenhuma cena.');
  return el('div', { class: 'mentions-list' }, mentions.map(m => el('div', {
    class: 'mention-item',
    onclick: () => { ui.selectedChapterId = m.chapterId; ui.selectedSceneId = m.sceneId; switchTab('manuscrito'); },
  }, [
    el('div', { class: 'mention-loc' }, `${m.chapterTitle} › ${m.sceneTitle}`),
    el('div', { class: 'mention-snippet' }, m.snippet),
  ])));
}

// ================= GALERIA DE IMAGENS (personagens/locais) =================

// Lê um arquivo de imagem e devolve um data URL já redimensionado/comprimido
// (evita que fotos de câmera/celular, de vários MB, estourem o localStorage).
function fileToCompressedDataUrl(file, maxDim = 1000, quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function buildImageGallery(entity, onChange) {
  if (!entity.images) entity.images = []; // compatibilidade com fichas salvas antes deste recurso
  const wrap = el('div', { class: 'field' });
  wrap.appendChild(el('label', {}, 'Imagens'));

  const grid = el('div', { class: 'image-gallery' });
  entity.images.forEach(img => {
    grid.appendChild(el('div', { class: 'image-thumb' }, [
      el('img', { src: img.dataUrl, onclick: () => openImageLightbox(img.dataUrl) }),
      el('button', {
        class: 'image-remove-btn', title: 'Remover imagem',
        onclick: () => { entity.images = entity.images.filter(i => i.id !== img.id); markDirty(); onChange(); },
      }, '✕'),
    ]));
  });

  const fileInput = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: 'hidden' });
  fileInput.addEventListener('change', async (e) => {
    const files = [...e.target.files];
    for (const file of files) {
      try {
        const dataUrl = await fileToCompressedDataUrl(file);
        entity.images.push({ id: uid('img'), dataUrl });
      } catch (err) {
        alert('Falha ao carregar uma das imagens: ' + err.message);
      }
    }
    markDirty();
    onChange();
    fileInput.value = '';
  });

  grid.appendChild(el('button', { class: 'image-add-btn', onclick: () => fileInput.click() }, '+ Adicionar'));
  wrap.appendChild(grid);
  wrap.appendChild(fileInput);
  return wrap;
}

function openImageLightbox(dataUrl) {
  const overlay = el('div', { class: 'lightbox-overlay', onclick: () => overlay.remove() }, [
    el('img', { src: dataUrl, class: 'lightbox-img' }),
  ]);
  document.body.appendChild(overlay);
}

function labeledInput(label, value, onChange, placeholder = '') {
  return el('div', { class: 'field' }, [
    el('label', {}, label),
    el('input', { value: value || '', placeholder, oninput: (e) => onChange(e.target.value) }),
  ]);
}
function labeledTextarea(label, value, onChange, placeholder = '') {
  return el('div', { class: 'field' }, [
    el('label', {}, label),
    el('textarea', { placeholder, oninput: (e) => onChange(e.target.value) }, value || ''),
  ]);
}

// Atualiza o texto do item selecionado na lista lateral sem re-renderizar
// o painel de detalhe inteiro (que perderia o foco do campo sendo editado).
function renderListItemsOnly() {
  const id = activeTab === 'personagens' ? ui.selectedCharacterId : ui.selectedLocationId;
  const entity = activeTab === 'personagens' ? characterById(id) : locationById(id);
  if (!entity) return;
  const row = document.querySelector(`.list-item[data-id="${id}"]`);
  if (!row) return;
  const label = row.querySelector('.list-item-label');
  if (label) label.textContent = entity.name;
}

// ================= MANUSCRITO =================
function renderManuscript(root) {
  const chapters = sortedChapters();
  if (!ui.selectedChapterId && chapters.length) ui.selectedChapterId = chapters[0].id;

  const tree = el('div', { class: 'list-pane manuscript-tree' }, [
    el('button', { class: 'btn-add', onclick: () => { const ch = addChapter(); ui.selectedChapterId = ch.id; ui.selectedSceneId = null; renderActiveTab(); } }, '+ Novo capítulo'),
  ]);

  chapters.forEach(ch => {
    const scenes = scenesOf(ch.id);
    const chRow = el('div', { class: 'chapter-row' + (ch.id === ui.selectedChapterId && !ui.selectedSceneId ? ' selected' : ''), 'data-id': ch.id }, [
      el('span', { class: 'chapter-title', onclick: () => { ui.selectedChapterId = ch.id; ui.selectedSceneId = null; renderActiveTab(); } }, ch.title),
      el('span', { class: 'row-actions' }, [
        iconBtn('↑', () => { moveChapter(ch.id, -1); renderActiveTab(); }),
        iconBtn('↓', () => { moveChapter(ch.id, 1); renderActiveTab(); }),
        iconBtn('✕', () => { if (confirm(`Excluir capítulo "${ch.title}" e todas as suas cenas?`)) { deleteChapter(ch.id); ui.selectedChapterId = null; renderActiveTab(); } }),
      ]),
    ]);
    tree.appendChild(chRow);
    const sceneList = el('div', { class: 'scene-list' });
    scenes.forEach(sc => {
      sceneList.appendChild(el('div', {
        class: 'scene-row' + (sc.id === ui.selectedSceneId ? ' selected' : ''),
        'data-id': sc.id,
        onclick: () => { ui.selectedChapterId = ch.id; ui.selectedSceneId = sc.id; renderActiveTab(); },
      }, [
        el('span', { class: 'scene-status-dot status-' + sc.status }),
        el('span', { class: 'scene-title' }, sc.title),
        el('span', { class: 'row-actions' }, [
          iconBtn('↑', (e) => { e.stopPropagation(); moveScene(sc.id, -1); renderActiveTab(); }),
          iconBtn('↓', (e) => { e.stopPropagation(); moveScene(sc.id, 1); renderActiveTab(); }),
          iconBtn('✕', (e) => { e.stopPropagation(); if (confirm(`Excluir cena "${sc.title}"?`)) { deleteScene(sc.id); ui.selectedSceneId = null; renderActiveTab(); } }),
        ]),
      ]));
    });
    sceneList.appendChild(el('button', { class: 'btn-add-scene', onclick: () => { const sc = addScene(ch.id); ui.selectedChapterId = ch.id; ui.selectedSceneId = sc.id; renderActiveTab(); } }, '+ Nova cena'));
    tree.appendChild(sceneList);
  });

  const editorPane = el('div', { class: 'detail-pane editor-pane' });
  const scene = sceneById(ui.selectedSceneId);
  const selectedChapter = chapterById(ui.selectedChapterId);
  if (scene) {
    editorPane.appendChild(buildSceneEditorUI(scene));
  } else if (selectedChapter) {
    editorPane.appendChild(buildChapterEditorUI(selectedChapter));
  } else {
    editorPane.appendChild(el('p', { class: 'empty-state' }, 'Selecione ou crie um capítulo para começar.'));
  }

  root.appendChild(el('div', { class: 'view split' }, [tree, editorPane]));
}

function buildChapterEditorUI(ch) {
  const scenes = scenesOf(ch.id);
  return el('div', { class: 'detail-form' }, [
    el('div', { class: 'detail-header' }, [
      el('input', {
        class: 'title-input', value: ch.title,
        oninput: (e) => { ch.title = e.target.value; markDirty(); patchChapterRowTitle(ch.id, e.target.value); },
      }),
      el('span', { class: 'word-count' }, `${chapterWordCount(ch.id).toLocaleString('pt-BR')} palavras`),
    ]),
    el('p', { class: 'hint' }, `${scenes.length} cena(s) neste capítulo. Selecione uma cena à esquerda para escrever, ou crie uma nova.`),
  ]);
}

function patchChapterRowTitle(id, title) {
  const row = document.querySelector(`.chapter-row[data-id="${id}"] .chapter-title`);
  if (row) row.textContent = title;
}

function patchSceneRowTitle(id, title) {
  const row = document.querySelector(`.scene-row[data-id="${id}"] .scene-title`);
  if (row) row.textContent = title;
}

function iconBtn(symbol, onclick) {
  return el('button', { class: 'icon-btn', onclick }, symbol);
}

function buildSceneEditorUI(scene) {
  const wrap = el('div', { class: 'detail-form' });

  wrap.appendChild(el('div', { class: 'detail-header' }, [
    el('input', {
      class: 'title-input', value: scene.title,
      oninput: (e) => { scene.title = e.target.value; markDirty(); patchSceneRowTitle(scene.id, e.target.value); },
    }),
    el('span', { class: 'word-count' }, `${sceneWordCount(scene)} palavras`),
  ]));

  const metaRow = el('div', { class: 'meta-row' });
  const statusSel = el('select', { onchange: (e) => { scene.status = e.target.value; markDirty(); } },
    SCENE_STATUSES.map(s => el('option', { value: s.value, ...(s.value === scene.status ? { selected: 'selected' } : {}) }, s.label)));
  const povSel = el('select', { onchange: (e) => { scene.povCharacterId = e.target.value; markDirty(); } }, [
    el('option', { value: '' }, '— Sem POV definido —'),
    ...state.characters.map(c => el('option', { value: c.id, ...(c.id === scene.povCharacterId ? { selected: 'selected' } : {}) }, c.name)),
  ]);
  metaRow.appendChild(el('div', { class: 'field inline' }, [el('label', {}, 'Status'), statusSel]));
  metaRow.appendChild(el('div', { class: 'field inline' }, [el('label', {}, 'POV (ponto de vista)'), povSel]));
  metaRow.appendChild(el('div', { class: 'field inline' }, [
    el('label', {}, 'Ordem cronológica'),
    el('input', { type: 'number', value: scene.chronOrder, style: 'width:70px', oninput: (e) => { scene.chronOrder = Number(e.target.value) || 0; markDirty(); } }),
  ]));
  metaRow.appendChild(el('div', { class: 'field inline' }, [
    el('label', {}, 'Data / época'),
    el('input', {
      value: scene.storyDate || '', placeholder: 'ex: 1842, ou 15/03, ou "Ano 3 da Era do Dragão"', style: 'width:220px',
      oninput: (e) => { scene.storyDate = e.target.value; markDirty(); },
    }),
  ]));
  wrap.appendChild(metaRow);

  wrap.appendChild(labeledInput('Tags (separadas por vírgula)', scene.tags.join(', '), (v) => { scene.tags = parseTags(v); markDirty(); }, 'ex: ação, flashback'));

  // Toolbar
  const contentDiv = el('div');
  const toolbar = el('div', { class: 'toolbar' }, [
    el('button', { onclick: () => execCmd(contentDiv, 'bold') }, 'Negrito'),
    el('button', { onclick: () => execCmd(contentDiv, 'italic') }, 'Itálico'),
    el('button', {
      onmousedown: (e) => {
        e.preventDefault(); // evita que o clique no botão tire o foco/apague a seleção de texto
        const range = captureSelectionRange(contentDiv);
        if (!range) { alert('Selecione primeiro um trecho no texto (um pronome, um nome, um parágrafo inteiro…) e depois clique aqui para linká-lo.'); return; }
        openEntityPickerMenu(contentDiv, 'character', range);
      },
    }, '🔗 Personagem'),
    el('button', {
      onmousedown: (e) => {
        e.preventDefault();
        const range = captureSelectionRange(contentDiv);
        if (!range) { alert('Selecione primeiro um trecho no texto (um pronome, um nome, um parágrafo inteiro…) e depois clique aqui para linká-lo.'); return; }
        openEntityPickerMenu(contentDiv, 'location', range);
      },
    }, '🔗 Local'),
    el('span', { class: 'hint' }, 'Selecione um trecho (pode ser um pronome ou um parágrafo) e clique em "Personagem"/"Local", ou digite "@" para linkar rápido pelo nome. Ctrl+clique num link para ir até a ficha.'),
  ]);
  wrap.appendChild(toolbar);

  initSceneEditor(contentDiv, scene, (html) => {
    scene.content = html;
    markDirty();
    const wc = wrap.querySelector('.word-count');
    if (wc) wc.textContent = `${sceneWordCount(scene)} palavras`;
  });
  wrap.appendChild(contentDiv);

  wrap.appendChild(labeledTextarea('Notas de continuidade / pesquisa', scene.continuity, (v) => { scene.continuity = v; markDirty(); }, 'ex: "ele já estava com o braço quebrado desde a cena 4"'));

  return wrap;
}

// ================= LINHA DO TEMPO =================
function renderTimeline(root) {
  const scenes = [...state.scenes];
  if (ui.timelineMode === 'narrativa') {
    scenes.sort((a, b) => {
      const ca = chapterById(a.chapterId), cb = chapterById(b.chapterId);
      const co = (ca ? ca.order : 0) - (cb ? cb.order : 0);
      return co !== 0 ? co : a.order - b.order;
    });
  } else {
    scenes.sort((a, b) => (a.chronOrder || 0) - (b.chronOrder || 0));
  }

  root.appendChild(el('div', { class: 'view' }, [
    el('h1', {}, 'Linha do tempo'),
    el('p', { class: 'hint' }, 'Compare a ordem em que a história é contada (narrativa) com a ordem em que os eventos realmente acontecem (cronológica) — útil para flashbacks e narrativas não-lineares.'),
    el('div', { class: 'toolbar' }, [
      el('button', { class: 'btn-toggle' + (ui.timelineMode === 'narrativa' ? ' active' : ''), onclick: () => { ui.timelineMode = 'narrativa'; renderActiveTab(); } }, 'Ordem narrativa'),
      el('button', { class: 'btn-toggle' + (ui.timelineMode === 'cronologica' ? ' active' : ''), onclick: () => { ui.timelineMode = 'cronologica'; renderActiveTab(); } }, 'Ordem cronológica'),
    ]),
    el('div', { class: 'timeline-list' }, scenes.map(sc => {
      const ch = chapterById(sc.chapterId);
      const pov = characterById(sc.povCharacterId);
      return el('div', {
        class: 'timeline-item',
        onclick: () => { ui.selectedChapterId = sc.chapterId; ui.selectedSceneId = sc.id; switchTab('manuscrito'); },
      }, [
        el('div', { class: 'timeline-order' }, ui.timelineMode === 'narrativa' ? (ch ? ch.title : '—') : (sc.storyDate || `#${sc.chronOrder}`)),
        el('div', { class: 'timeline-main' }, [
          el('div', { class: 'timeline-title' }, sc.title),
          el('div', { class: 'timeline-sub' }, [
            sc.storyDate ? `${sc.storyDate} · ` : '',
            pov ? `POV: ${pov.name} · ` : '',
            ch ? ch.title : '',
          ]),
        ]),
        statusBadge(sc.status, SCENE_STATUSES),
      ]);
    })),
  ]));
}

// ================= PLANTAS & PAGAMENTOS =================
function renderPlantPayoff(root) {
  const sceneOptions = (selectedId, onChange) => el('select', { onchange: (e) => onChange(e.target.value) }, [
    el('option', { value: '' }, '— selecione a cena —'),
    ...sortedChapters().flatMap(ch => scenesOf(ch.id).map(sc => el('option', {
      value: sc.id, ...(sc.id === selectedId ? { selected: 'selected' } : {}),
    }, `${ch.title} › ${sc.title}`))),
  ]);

  root.appendChild(el('div', { class: 'view' }, [
    el('h1', {}, 'Plantas & Pagamentos'),
    el('p', { class: 'hint' }, 'Rastreie promessas narrativas: algo "plantado" num capítulo (uma pista, um objeto, uma frase) que precisa ser "pago" (resolvido) depois.'),
    el('button', { class: 'btn-add', onclick: () => { addPlantPayoff(); renderActiveTab(); } }, '+ Nova entrada'),
    el('div', { class: 'pp-list' }, state.plantPayoffs.map(p => el('div', { class: 'card pp-card' }, [
      el('div', { class: 'detail-header' }, [
        el('input', { class: 'title-input', value: p.title, oninput: (e) => { p.title = e.target.value; markDirty(); } }),
        statusToggle(p),
        el('button', { class: 'btn-danger', onclick: () => { if (confirm('Excluir esta entrada?')) { deletePlantPayoff(p.id); renderActiveTab(); } } }, 'Excluir'),
      ]),
      labeledTextarea('Descrição', p.description, (v) => { p.description = v; markDirty(); }, 'O que é plantado e o que se espera que aconteça depois'),
      el('div', { class: 'meta-row' }, [
        el('div', { class: 'field inline' }, [el('label', {}, 'Plantado em'), sceneOptions(p.plantSceneId, (v) => { p.plantSceneId = v; markDirty(); })]),
        el('div', { class: 'field inline' }, [el('label', {}, 'Pago em'), sceneOptions(p.payoffSceneId, (v) => { p.payoffSceneId = v; markDirty(); })]),
      ]),
    ]))),
  ]));
}

function statusToggle(p) {
  return el('select', { onchange: (e) => { p.status = e.target.value; markDirty(); renderActiveTab(); } },
    PLANT_STATUSES.map(s => el('option', { value: s.value, ...(s.value === p.status ? { selected: 'selected' } : {}) }, s.label)));
}

// ================= BUSCA =================
function renderSearch(root) {
  const query = ui.searchQuery || '';
  const resultsContainer = el('div', { class: 'search-results-container' });
  fillSearchResults(resultsContainer, query);

  root.appendChild(el('div', { class: 'view' }, [
    el('h1', {}, 'Busca global'),
    el('input', {
      class: 'search-input-big', value: query, placeholder: 'Buscar em personagens, locais, cenas, tags…',
      oninput: (e) => { ui.searchQuery = e.target.value; fillSearchResults(resultsContainer, e.target.value); },
    }),
    resultsContainer,
  ]));
}

// Atualiza só o bloco de resultados, sem re-renderizar o campo de busca (evitaria perder o foco a cada tecla).
function fillSearchResults(container, query) {
  container.innerHTML = '';
  if (!query) { container.appendChild(el('p', { class: 'hint' }, 'Digite algo para buscar em todo o livro.')); return; }
  container.appendChild(resultsBlock(globalSearch(query)));
}

function resultsBlock(results) {
  const block = el('div', { class: 'search-results' });
  if (results.characters.length) {
    block.appendChild(el('h3', {}, `Personagens (${results.characters.length})`));
    results.characters.forEach(c => block.appendChild(el('div', { class: 'list-item', onclick: () => { ui.selectedCharacterId = c.id; switchTab('personagens'); } }, c.name)));
  }
  if (results.locations.length) {
    block.appendChild(el('h3', {}, `Locais (${results.locations.length})`));
    results.locations.forEach(l => block.appendChild(el('div', { class: 'list-item', onclick: () => { ui.selectedLocationId = l.id; switchTab('locais'); } }, l.name)));
  }
  if (results.scenes.length) {
    block.appendChild(el('h3', {}, `Cenas (${results.scenes.length})`));
    results.scenes.forEach(sc => block.appendChild(el('div', {
      class: 'list-item', onclick: () => { ui.selectedChapterId = sc.chapterId; ui.selectedSceneId = sc.id; switchTab('manuscrito'); },
    }, `${(chapterById(sc.chapterId) || {}).title || '—'} › ${sc.title}`)));
  }
  if (results.plantPayoffs.length) {
    block.appendChild(el('h3', {}, `Plantas & Pagamentos (${results.plantPayoffs.length})`));
    results.plantPayoffs.forEach(p => block.appendChild(el('div', { class: 'list-item', onclick: () => switchTab('plantas') }, p.title)));
  }
  if (!results.characters.length && !results.locations.length && !results.scenes.length && !results.plantPayoffs.length) {
    block.appendChild(el('p', { class: 'empty-state' }, 'Nada encontrado.'));
  }
  return block;
}

// Navegação usada pelo ctrl+clique em links dentro do editor.
function navigateToEntity(type, id) {
  if (type === 'character') { ui.selectedCharacterId = id; switchTab('personagens'); }
  else if (type === 'location') { ui.selectedLocationId = id; switchTab('locais'); }
}
