// Editor de cena: contentEditable com negrito/itálico e inserção de links
// para personagens/locais via "@" (autocomplete) ou seleção de texto + botão.

let autocompleteEl = null;
let autocompleteRange = null; // Range correspondente ao texto "@busca" a ser substituído

function initSceneEditor(container, scene, onChange) {
  container.innerHTML = scene.content || '<p></p>';
  container.contentEditable = 'true';
  container.className = 'scene-content';

  container.addEventListener('input', (e) => {
    handleAutocompleteTrigger(container);
    onChange(container.innerHTML);
  });

  container.addEventListener('keydown', (e) => {
    if (autocompleteEl && ['ArrowDown', 'ArrowUp', 'Enter', 'Escape'].includes(e.key)) {
      handleAutocompleteKeydown(e, container, onChange);
    }
  });

  container.addEventListener('blur', () => closeAutocomplete());

  // Clique num link: Ctrl/Cmd+clique navega até a entidade referenciada.
  container.addEventListener('click', (e) => {
    const span = e.target.closest('.ent-link');
    if (span && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      navigateToEntity(span.dataset.type, span.dataset.id);
    }
  });
}

function execCmd(container, command) {
  container.focus();
  document.execCommand(command, false, null);
}

// ---------- Autocomplete "@" ----------
function handleAutocompleteTrigger(container) {
  const sel = window.getSelection();
  if (!sel.rangeCount) return closeAutocomplete();
  const range = sel.getRangeAt(0);
  if (!range.collapsed) return closeAutocomplete();

  const node = range.startContainer;
  if (node.nodeType !== Node.TEXT_NODE) return closeAutocomplete();
  const textBefore = node.textContent.slice(0, range.startOffset);
  const match = textBefore.match(/@([\wÀ-ÿ]*)$/);
  if (!match) return closeAutocomplete();

  const query = match[1].toLowerCase();
  const items = buildEntityOptions(query);
  if (!items.length) return closeAutocomplete();

  const atRange = document.createRange();
  atRange.setStart(node, range.startOffset - match[0].length);
  atRange.setEnd(node, range.startOffset);
  autocompleteRange = atRange;

  showAutocomplete(items, range, container);
}

function buildEntityOptions(query) {
  const chars = state.characters
    .filter(c => c.name.toLowerCase().includes(query))
    .map(c => ({ type: 'character', id: c.id, label: c.name, hint: 'Personagem' }));
  const locs = state.locations
    .filter(l => l.name.toLowerCase().includes(query))
    .map(l => ({ type: 'location', id: l.id, label: l.name, hint: 'Local' }));
  return [...chars, ...locs].slice(0, 8);
}

function showAutocomplete(items, range, container) {
  if (autocompleteEl) autocompleteEl.remove(); // não usar closeAutocomplete(): isso zeraria autocompleteRange, que acabou de ser calculado pelo chamador
  autocompleteEl = document.createElement('div');
  autocompleteEl.className = 'autocomplete-menu';
  items.forEach((item, i) => {
    const row = document.createElement('div');
    row.className = 'autocomplete-item' + (i === 0 ? ' active' : '');
    row.innerHTML = `<span class="ac-label">${escapeHtml(item.label)}</span><span class="ac-hint">${item.hint}</span>`;
    row.dataset.index = i;
    row.addEventListener('mousedown', (e) => {
      e.preventDefault();
      insertEntityLink(container, item);
    });
    autocompleteEl.appendChild(row);
  });
  autocompleteEl._items = items;

  const rect = range.getBoundingClientRect();
  autocompleteEl.style.left = rect.left + window.scrollX + 'px';
  autocompleteEl.style.top = rect.bottom + window.scrollY + 4 + 'px';
  document.body.appendChild(autocompleteEl);
}

function closeAutocomplete() {
  if (autocompleteEl) { autocompleteEl.remove(); autocompleteEl = null; }
  autocompleteRange = null;
}

function handleAutocompleteKeydown(e, container, onChange) {
  const items = autocompleteEl.querySelectorAll('.autocomplete-item');
  let activeIdx = [...items].findIndex(i => i.classList.contains('active'));
  if (e.key === 'Escape') { e.preventDefault(); closeAutocomplete(); return; }
  if (e.key === 'ArrowDown') { e.preventDefault(); activeIdx = (activeIdx + 1) % items.length; }
  if (e.key === 'ArrowUp') { e.preventDefault(); activeIdx = (activeIdx - 1 + items.length) % items.length; }
  if (e.key === 'Enter') {
    e.preventDefault();
    const item = autocompleteEl._items[activeIdx];
    insertEntityLink(container, item);
    onChange(container.innerHTML);
    return;
  }
  items.forEach(i => i.classList.remove('active'));
  items[activeIdx].classList.add('active');
}

function insertEntityLink(container, item) {
  if (!autocompleteRange) return;
  wrapRangeWithEntityLink(container, autocompleteRange, item.type, item.id, item.label);
  closeAutocomplete();
}

// Substitui o conteúdo do range por um span de link para a entidade, preservando
// o texto exibido (displayText) tal como foi digitado/selecionado — pode ser o
// nome completo, um pronome, ou um parágrafo inteiro.
function wrapRangeWithEntityLink(container, range, type, id, displayText) {
  const span = document.createElement('span');
  span.className = 'ent-link';
  span.contentEditable = 'false';
  span.dataset.type = type;
  span.dataset.id = id;
  span.textContent = displayText;

  range.deleteContents();
  range.insertNode(span);
  // Espaço visível + espaço de largura zero (​): o cursor fica posicionado ENTRE os
  // dois caracteres, no meio do nó de texto — não na sua borda. Colado à borda de um
  // elemento contentEditable="false" (ou no fim de um nó de texto de 1 caractere), o
  // Chrome às vezes resolve a digitação seguinte como "dentro do span" (estendendo-o) ou
  // perde a posição do cursor de vez — os dois bugs que isso evita, sem deixar espaço
  // duplo visível no texto.
  const space = document.createTextNode(' ​');
  span.after(space);

  // Se o texto logo depois já começava com um espaço (comum ao linkar uma palavra
  // no meio de uma frase), remove-o para não deixar um espaço duplo no resultado.
  const nextNode = space.nextSibling;
  if (nextNode && nextNode.nodeType === Node.TEXT_NODE && nextNode.textContent.startsWith(' ')) {
    nextNode.textContent = nextNode.textContent.slice(1);
  }

  // container.focus() pode resetar o cursor para o início do conteúdo (comportamento
  // do Chrome ao focar um contentEditable) — por isso focamos ANTES de posicionar a
  // seleção, nunca depois, senão o texto digitado em seguida entra no lugar errado.
  container.focus();
  function placeCaretBetweenSpaces() {
    const sel = window.getSelection();
    const r = document.createRange();
    r.setStart(space, 1);
    r.collapse(true);
    sel.removeAllRanges();
    sel.addRange(r);
  }
  placeCaretBetweenSpaces();

  // O Chrome "corrige" de forma assíncrona (próximo tick) a posição do cursor quando
  // ele fica colado a um elemento contentEditable="false" (nosso span de link) — e essa
  // correção joga o cursor de volta para o início do texto. Por isso reafirmamos a
  // posição correta de novo depois desse ajuste automático do navegador.
  setTimeout(placeCaretBetweenSpaces, 0);

  // Manipulamos o DOM diretamente (sem o usuário digitar), então precisamos
  // disparar 'input' manualmente para sincronizar com o estado (scene.content)
  // — senão o link some assim que o usuário trocar de cena/aba sem digitar mais nada.
  container.dispatchEvent(new Event('input', { bubbles: true }));
}

// Guarda a seleção de texto atual (antes de abrir qualquer menu, que poderia
// colapsá-la) para uso posterior pelo menu de vínculo da toolbar.
function captureSelectionRange(container) {
  const sel = window.getSelection();
  if (!sel.rangeCount || sel.isCollapsed) return null;
  const range = sel.getRangeAt(0);
  if (!container.contains(range.commonAncestorContainer)) return null;
  return range.cloneRange();
}

// ---------- Menu "vincular a..." (botões da toolbar) ----------
let linkMenuEl = null;
let linkMenuOutsideHandler = null;

function closeLinkMenu() {
  if (linkMenuEl) { linkMenuEl.remove(); linkMenuEl = null; }
  if (linkMenuOutsideHandler) { document.removeEventListener('mousedown', linkMenuOutsideHandler, true); linkMenuOutsideHandler = null; }
}

// Abre um menu (parecido com o autocomplete do "@", mas com busca) para escolher
// a qual personagem/local vincular o texto já selecionado (savedRange), sem
// depender de prompt() nativo — que costuma colapsar a seleção antes de conseguirmos usá-la.
function openEntityPickerMenu(container, type, savedRange) {
  closeLinkMenu();
  const options = type === 'character' ? state.characters : state.locations;
  const kindLabel = type === 'character' ? 'personagem' : 'local';
  if (!options.length) {
    alert(type === 'character' ? 'Nenhum personagem cadastrado ainda.' : 'Nenhum local cadastrado ainda.');
    return;
  }

  linkMenuEl = document.createElement('div');
  linkMenuEl.className = 'autocomplete-menu link-menu';

  const search = document.createElement('input');
  search.type = 'text';
  search.placeholder = 'Buscar ' + kindLabel + '...';
  search.className = 'link-menu-search';
  linkMenuEl.appendChild(search);

  const list = document.createElement('div');
  linkMenuEl.appendChild(list);

  function renderList(query) {
    list.innerHTML = '';
    const q = (query || '').toLowerCase();
    const filtered = options.filter(o => o.name.toLowerCase().includes(q));
    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'autocomplete-item';
      empty.textContent = 'Nada encontrado.';
      list.appendChild(empty);
      return;
    }
    filtered.forEach((o, i) => {
      const row = document.createElement('div');
      row.className = 'autocomplete-item' + (i === 0 ? ' active' : '');
      row.innerHTML = '<span class="ac-label">' + escapeHtml(o.name) + '</span>';
      row.addEventListener('mousedown', (e) => {
        e.preventDefault();
        const displayText = savedRange.toString() || o.name;
        wrapRangeWithEntityLink(container, savedRange, type, o.id, displayText);
        closeLinkMenu();
      });
      list.appendChild(row);
    });
  }
  renderList('');
  search.addEventListener('input', () => renderList(search.value));
  search.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); closeLinkMenu(); } });

  const rect = savedRange.getBoundingClientRect();
  linkMenuEl.style.left = rect.left + window.scrollX + 'px';
  linkMenuEl.style.top = rect.bottom + window.scrollY + 4 + 'px';
  document.body.appendChild(linkMenuEl);
  search.focus();

  linkMenuOutsideHandler = (e) => { if (!linkMenuEl.contains(e.target)) closeLinkMenu(); };
  document.addEventListener('mousedown', linkMenuOutsideHandler, true);
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
