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
  const span = document.createElement('span');
  span.className = 'ent-link';
  span.contentEditable = 'false';
  span.dataset.type = item.type;
  span.dataset.id = item.id;
  span.textContent = item.label;

  autocompleteRange.deleteContents();
  autocompleteRange.insertNode(span);
  const space = document.createTextNode(' ');
  span.after(space);

  const sel = window.getSelection();
  const r = document.createRange();
  r.setStartAfter(space);
  r.collapse(true);
  sel.removeAllRanges();
  sel.addRange(r);

  closeAutocomplete();
  container.focus();
}

// Vincula a seleção de texto atual a um personagem/local (via botão da toolbar).
function linkSelectionToEntity(container, type, id, label) {
  const sel = window.getSelection();
  if (!sel.rangeCount || sel.isCollapsed) return false;
  const range = sel.getRangeAt(0);
  if (!container.contains(range.commonAncestorContainer)) return false;

  const text = range.toString();
  const span = document.createElement('span');
  span.className = 'ent-link';
  span.contentEditable = 'false';
  span.dataset.type = type;
  span.dataset.id = id;
  span.textContent = text || label;

  range.deleteContents();
  range.insertNode(span);
  const space = document.createTextNode(' ');
  span.after(space);

  sel.removeAllRanges();
  const r = document.createRange();
  r.setStartAfter(space);
  r.collapse(true);
  sel.addRange(r);
  return true;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
