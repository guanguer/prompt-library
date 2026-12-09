const STORAGE_KEY = "prompts";
const PREVIEW_WORDS = 12;
const MAX_RATING = 5;

const form = document.getElementById("prompt-form");
const titleInput = document.getElementById("prompt-title");
const contentInput = document.getElementById("prompt-content");
const promptList = document.getElementById("prompt-list");
const emptyState = document.getElementById("empty-state");
const promptCount = document.getElementById("prompt-count");

function loadPrompts() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function savePrompts(prompts) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(prompts));
}

function getPreview(text) {
  const words = text.trim().split(/\s+/);
  return words.length > PREVIEW_WORDS
    ? words.slice(0, PREVIEW_WORDS).join(" ") + "..."
    : words.join(" ");
}

let lastRated = null; // { id, value } of the star just clicked, for the pop animation

function setRating(promptId, value) {
  const prompts = loadPrompts();
  const prompt = prompts.find((p) => p.id === promptId);
  if (!prompt) return;

  prompt.rating = prompt.rating === value ? 0 : value;
  savePrompts(prompts);
  lastRated = { id: promptId, value };
  renderPrompts();
  lastRated = null;

  // Re-render replaces the buttons; keep keyboard focus on the clicked star
  const star = promptList.querySelector(
    `[data-id="${promptId}"] .star:nth-child(${value})`
  );
  if (star) star.focus();
}

function createRating(prompt) {
  const rating = prompt.rating ?? 0;
  const group = document.createElement("div");
  group.className = "rating";
  group.setAttribute("role", "group");
  group.setAttribute("aria-label", "Rating");

  for (let i = 1; i <= MAX_RATING; i++) {
    const filled = i <= rating;
    const star = document.createElement("button");
    star.type = "button";
    star.className = "star" + (filled ? " filled" : "");
    if (lastRated && lastRated.id === prompt.id && lastRated.value === i) {
      star.classList.add("pop");
    }
    star.textContent = filled ? "★" : "☆";
    star.setAttribute("aria-label", `Rate ${i} of ${MAX_RATING}`);
    star.setAttribute("aria-pressed", String(filled));
    star.addEventListener("click", () => setRating(prompt.id, i));
    group.appendChild(star);
  }
  return group;
}

// --- Notes ---

let editing = null; // { promptId, noteId, text } while a note is in edit mode
const noteDrafts = {}; // unsent "add note" text per prompt, kept across re-renders

// Re-render, then put keyboard focus back on the element matching selector
function renderAndFocus(selector) {
  renderPrompts();
  const el = selector && promptList.querySelector(selector);
  if (el) el.focus();
}

// Load prompts, run fn on the matching prompt's notes array, then save
function changeNotes(promptId, fn) {
  const prompts = loadPrompts();
  const prompt = prompts.find((p) => p.id === promptId);
  if (!prompt) return false;
  prompt.notes = prompt.notes ?? [];
  fn(prompt.notes);
  savePrompts(prompts);
  return true;
}

// Add a note at the start of the list (newest first); blank text is ignored
function addNote(promptId, text) {
  text = text.trim();
  if (!text) return;
  const now = Date.now();
  changeNotes(promptId, (notes) =>
    notes.unshift({ id: now.toString(), text, createdAt: now, updatedAt: now })
  );
  delete noteDrafts[promptId];
  renderAndFocus(`[data-id="${promptId}"] .note-input`);
}

// Save edited text and bump updatedAt; blank text keeps the note in edit mode
function updateNote(promptId, noteId, text) {
  text = text.trim();
  if (!text) return;
  changeNotes(promptId, (notes) => {
    const note = notes.find((n) => n.id === noteId);
    if (note && note.text !== text) {
      note.text = text;
      note.updatedAt = Date.now();
    }
  });
  editing = null;
  renderAndFocus(`[data-note-id="${noteId}"] .note-edit-btn`);
}

// Remove a note right away (no confirmation)
function deleteNote(promptId, noteId) {
  changeNotes(promptId, (notes) => {
    const i = notes.findIndex((n) => n.id === noteId);
    if (i !== -1) notes.splice(i, 1);
  });
  if (editing && editing.noteId === noteId) editing = null;
  renderAndFocus(`[data-id="${promptId}"] .note-input`);
}

function startEdit(promptId, note) {
  editing = { promptId, noteId: note.id, text: note.text };
  renderAndFocus(`[data-note-id="${note.id}"] .note-edit-input`);
}

function cancelEdit(noteId) {
  editing = null;
  renderAndFocus(`[data-note-id="${noteId}"] .note-edit-btn`);
}

function formatDate(ms) {
  return new Date(ms).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function makeButton(label, className, ariaLabel, onClick) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn " + className;
  btn.textContent = label;
  btn.setAttribute("aria-label", ariaLabel);
  btn.addEventListener("click", onClick);
  return btn;
}

function createNoteItem(prompt, note) {
  const item = document.createElement("li");
  item.className = "note";
  item.dataset.noteId = note.id;

  const isEditing = editing && editing.noteId === note.id;

  if (isEditing) {
    item.classList.add("editing");
    const input = document.createElement("textarea");
    input.className = "note-edit-input";
    input.rows = 3;
    input.value = editing.text;
    input.setAttribute("aria-label", `Edit note on ${prompt.title}`);
    input.addEventListener("input", () => (editing.text = input.value));

    const actions = document.createElement("div");
    actions.className = "note-actions";
    actions.append(
      makeButton("Save", "btn-small btn-save", "Save note", () =>
        updateNote(prompt.id, note.id, input.value)
      ),
      makeButton("Cancel", "btn-small", "Cancel editing", () =>
        cancelEdit(note.id)
      )
    );
    item.append(input, actions);
    return item;
  }

  const text = document.createElement("div");
  text.className = "note-text";
  text.textContent = note.text;

  const meta = document.createElement("div");
  meta.className = "note-meta";
  meta.textContent =
    note.updatedAt !== note.createdAt
      ? `edited ${formatDate(note.updatedAt)}`
      : formatDate(note.createdAt);

  const actions = document.createElement("div");
  actions.className = "note-actions";
  actions.append(
    makeButton("Edit", "btn-small note-edit-btn", "Edit note", () =>
      startEdit(prompt.id, note)
    ),
    makeButton("Delete", "btn-small btn-delete", "Delete note", () =>
      deleteNote(prompt.id, note.id)
    )
  );

  item.append(text, meta, actions);
  return item;
}

function createNotes(prompt) {
  const notes = prompt.notes ?? [];
  const section = document.createElement("section");
  section.className = "notes";

  const heading = document.createElement("h4");
  heading.className = "notes-title";
  heading.textContent = `notes [${notes.length}]`;

  const list = document.createElement("ul");
  list.className = "note-list";
  notes.forEach((note) => list.appendChild(createNoteItem(prompt, note)));

  const form = document.createElement("form");
  form.className = "note-form";
  const input = document.createElement("textarea");
  input.className = "note-input";
  input.rows = 2;
  input.placeholder = "Add a note...";
  input.value = noteDrafts[prompt.id] ?? "";
  input.setAttribute("aria-label", `New note for ${prompt.title}`);
  input.addEventListener("input", () => (noteDrafts[prompt.id] = input.value));

  const addBtn = document.createElement("button");
  addBtn.type = "submit";
  addBtn.className = "btn btn-small btn-save";
  addBtn.textContent = "Add Note";

  form.append(input, addBtn);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    addNote(prompt.id, input.value);
  });

  section.append(heading, list, form);
  return section;
}

function renderPrompts() {
  const prompts = loadPrompts();
  promptList.innerHTML = "";

  prompts.forEach((prompt) => {
    const card = document.createElement("article");
    card.className = "prompt-card";
    card.dataset.id = prompt.id;

    const title = document.createElement("h3");
    title.textContent = prompt.title;

    const preview = document.createElement("p");
    preview.textContent = getPreview(prompt.content);

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "btn btn-delete";
    deleteBtn.textContent = "Delete";
    deleteBtn.addEventListener("click", () => deletePrompt(prompt.id));

    card.append(title, createRating(prompt), preview, createNotes(prompt), deleteBtn);
    promptList.appendChild(card);
  });

  promptCount.textContent = `[${prompts.length}]`;
  emptyState.classList.toggle("hidden", prompts.length > 0);
}

function addPrompt(title, content) {
  const prompts = loadPrompts();
  prompts.unshift({ id: Date.now().toString(), title, content, rating: 0, notes: [] });
  savePrompts(prompts);
  renderPrompts();
}

function deletePrompt(id) {
  if (editing && editing.promptId === id) editing = null;
  delete noteDrafts[id];
  savePrompts(loadPrompts().filter((prompt) => prompt.id !== id));
  renderPrompts();
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const title = titleInput.value.trim();
  const content = contentInput.value.trim();
  if (!title || !content) return;

  addPrompt(title, content);
  form.reset();
  titleInput.focus();
});

renderPrompts();
