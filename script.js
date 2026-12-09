const STORAGE_KEY = "prompts";
const PREVIEW_WORDS = 12;
const MAX_RATING = 5;

const form = document.getElementById("prompt-form");
const titleInput = document.getElementById("prompt-title");
const modelInput = document.getElementById("prompt-model");
const contentInput = document.getElementById("prompt-content");
const isCodeInput = document.getElementById("prompt-is-code");
const formError = document.getElementById("form-error");
const promptList = document.getElementById("prompt-list");
const emptyState = document.getElementById("empty-state");
const promptCount = document.getElementById("prompt-count");

// Metadata for prompts saved before the metadata feature. Their ids are
// Date.now() strings, so the id gives the creation time.
function legacyMetadata(prompt) {
  const fromId = new Date(Number(prompt.id));
  const createdAt = Number.isNaN(fromId.getTime())
    ? new Date().toISOString()
    : fromId.toISOString();
  return {
    model: "unknown",
    createdAt,
    updatedAt: createdAt,
    tokenEstimate: estimateTokens(String(prompt.content ?? "")),
  };
}

function loadPrompts() {
  let prompts;
  try {
    prompts = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }

  let backfilled = false;
  prompts.forEach((prompt) => {
    if (prompt.metadata) return;
    try {
      prompt.metadata = legacyMetadata(prompt);
      backfilled = true;
    } catch (err) {
      console.error(`Could not create metadata for prompt ${prompt.id}:`, err);
    }
  });
  if (backfilled) savePrompts(prompts);
  return prompts;
}

// Bump updatedAt after a change; a failure keeps the old metadata so the
// change itself still goes through
function touchPrompt(prompt) {
  try {
    prompt.metadata = updateTimestamps(prompt.metadata);
  } catch (err) {
    console.error(`Could not update timestamps for prompt ${prompt.id}:`, err);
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
  touchPrompt(prompt);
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
  touchPrompt(prompt);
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

// --- Metadata ---

function createTime(label, iso) {
  const span = document.createElement("span");
  span.textContent = `${label} `;
  const time = document.createElement("time");
  time.dateTime = iso;
  time.title = iso;
  time.textContent = formatDate(iso);
  span.appendChild(time);
  return span;
}

function createMetadata(prompt) {
  const box = document.createElement("div");
  box.className = "metadata";

  try {
    const meta = validateMetadata(prompt.metadata);

    const model = document.createElement("span");
    model.className = "model-badge";
    model.textContent = meta.model;
    model.title = "Model";

    const times = document.createElement("div");
    times.className = "metadata-times";
    times.appendChild(createTime("created", meta.createdAt));
    if (meta.updatedAt !== meta.createdAt) {
      times.appendChild(createTime("updated", meta.updatedAt));
    }

    const { min, max, confidence } = meta.tokenEstimate;
    const tokens = document.createElement("div");
    tokens.className = "metadata-tokens";
    tokens.textContent =
      min === max ? `~${max} tokens ` : `~${min}–${max} tokens `;
    const pill = document.createElement("span");
    pill.className = `confidence confidence-${confidence}`;
    pill.textContent = `${confidence} confidence`;
    tokens.appendChild(pill);

    box.append(model, times, tokens);
  } catch (err) {
    console.error(`Invalid metadata on prompt ${prompt.id}:`, err);
    box.classList.add("metadata-error");
    box.textContent = "// metadata unavailable";
    box.title = err.message;
  }
  return box;
}

function createdTime(prompt) {
  const time = Date.parse(prompt.metadata?.createdAt);
  return Number.isNaN(time) ? 0 : time;
}

function renderPrompts() {
  const prompts = loadPrompts();
  promptList.innerHTML = "";

  // Newest first by createdAt
  const sorted = [...prompts].sort((a, b) => createdTime(b) - createdTime(a));

  sorted.forEach((prompt) => {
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

    card.append(
      title,
      createRating(prompt),
      createMetadata(prompt),
      preview,
      createNotes(prompt),
      deleteBtn
    );
    promptList.appendChild(card);
  });

  promptCount.textContent = `[${prompts.length}]`;
  emptyState.classList.toggle("hidden", prompts.length > 0);
}

// Throws if the model name or content is invalid; nothing is saved then
function addPrompt(title, content, model, isCode) {
  const metadata = trackModel(model, content, isCode);
  const prompts = loadPrompts();
  prompts.unshift({
    id: Date.now().toString(),
    title,
    content,
    rating: 0,
    notes: [],
    metadata,
  });
  savePrompts(prompts);
  renderPrompts();
}

function showFormError(message) {
  formError.textContent = message;
  formError.classList.toggle("hidden", !message);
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

  try {
    addPrompt(title, content, modelInput.value, isCodeInput.checked);
  } catch (err) {
    showFormError(err.message);
    modelInput.focus();
    return;
  }
  showFormError("");
  form.reset();
  titleInput.focus();
});

form.addEventListener("input", () => showFormError(""));

// --- Export / Import ---

const BACKUP_KEY = "prompts_backup";
const MAX_LISTED_ERRORS = 20;

const exportBtn = document.getElementById("export-btn");
const importBtn = document.getElementById("import-btn");
const importFile = document.getElementById("import-file");
const transferStatus = document.getElementById("transfer-status");
const dialog = document.getElementById("transfer-dialog");

let lastImport = null; // raw data the last import wrote, to warn before undo

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const kilobytes = (bytes) => Math.ceil(bytes / 1024).toLocaleString();

function showStatus(message, type = "success", action = null) {
  transferStatus.className = `transfer-status ${type}`;
  transferStatus.replaceChildren(message);
  if (action) {
    transferStatus.append(
      " ",
      makeButton(action.label, "btn-small", action.label, action.onClick)
    );
  }
}

function clearStatus() {
  transferStatus.className = "transfer-status hidden";
  transferStatus.replaceChildren();
}

// Shows a modal dialog and resolves with the value of the button pressed,
// or null when it is cancelled (Esc or a button with an empty value)
function openDialog(title, body, actions) {
  return new Promise((resolve) => {
    const heading = el("h2", "dialog-title", title);
    heading.id = "transfer-dialog-title";
    const buttons = el("div", "dialog-actions");
    actions.forEach(({ label, value = "", className = "" }) => {
      const btn = el("button", `btn btn-small ${className}`, label);
      btn.type = "button";
      btn.addEventListener("click", () => dialog.close(value));
      buttons.append(btn);
    });
    dialog.replaceChildren(heading, ...body, buttons);
    dialog.returnValue = "";
    dialog.addEventListener("close", () => resolve(dialog.returnValue || null), {
      once: true,
    });
    dialog.showModal();
  });
}

function errorList(details) {
  const list = el("ul", "error-list");
  details
    .slice(0, MAX_LISTED_ERRORS)
    .forEach((detail) => list.append(el("li", null, detail)));
  if (details.length > MAX_LISTED_ERRORS) {
    list.append(el("li", "muted", `…and ${details.length - MAX_LISTED_ERRORS} more`));
  }
  return list;
}

function describeStorageError(err) {
  return err && err.name === "QuotaExceededError"
    ? "browser storage is full"
    : err.message;
}

// Unlike loadPrompts, fails loudly when stored data is corrupted instead of
// treating it as an empty library
function readStoredPrompts() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw === null) return [];
  let prompts;
  try {
    prompts = JSON.parse(raw);
  } catch (err) {
    throw new Error(`Stored prompts are corrupted (${err.message})`);
  }
  if (!Array.isArray(prompts)) throw new Error("Stored prompts are not a list");
  return prompts;
}

// Step 3: export

function downloadJSON(data, fileName) {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = el("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

async function exportPrompts() {
  clearStatus();
  let prompts;
  try {
    prompts = readStoredPrompts();
  } catch (err) {
    showStatus(`Export failed: ${err.message}.`, "error");
    return;
  }
  if (!prompts.length) {
    showStatus("Nothing to export yet.", "error");
    return;
  }

  const now = new Date();
  const { data, problems } = buildExport(prompts, now);
  if (problems.length) {
    const choice = await openDialog(
      "Data integrity problems",
      [
        el(
          "p",
          null,
          `Found ${plural(problems.length, "problem")} in your saved prompts. ` +
            "You can still export them as a backup, but the file won't import until they are fixed."
        ),
        errorList(problems),
      ],
      [
        { label: "Cancel" },
        { label: "Export anyway", value: "export", className: "btn-warning" },
      ]
    );
    if (choice !== "export") return;
  }

  const fileName = exportFileName(now);
  try {
    downloadJSON(data, fileName);
  } catch (err) {
    showStatus(`Export failed: ${err.message}.`, "error");
    return;
  }
  showStatus(`Exported ${plural(prompts.length, "prompt")} to ${fileName}.`);
}

// Step 4: import

function summaryList(rows) {
  const list = el("dl", "summary-list");
  rows.forEach(([label, value]) =>
    list.append(el("dt", null, label), el("dd", null, String(value)))
  );
  return list;
}

function promptSide(label, prompt) {
  const side = el("div", "conflict-side");
  side.append(
    el("div", "conflict-label", label),
    summaryList([
      ["title", prompt.title],
      ["model", prompt.metadata?.model ?? "unknown"],
      [
        "updated",
        prompt.metadata?.updatedAt ? formatDate(prompt.metadata.updatedAt) : "unknown",
      ],
      ["rating", `${prompt.rating}/${MAX_RATING}`],
      ["notes", prompt.notes.length],
    ]),
    el("p", "conflict-preview", getPreview(prompt.content))
  );
  return side;
}

const CHOICES = [
  ["keep", "Keep mine"],
  ["imported", "Use imported"],
  ["both", "Keep both"],
];

// Asks how to resolve each id clash; resolves with { id: choice } or null
async function resolveConflicts(conflicts) {
  const rows = conflicts.map((conflict, i) => {
    const row = el("fieldset", "conflict-row");
    row.append(el("legend", null, conflict.existing.title));

    const sides = el("div", "conflict-sides");
    sides.append(
      promptSide("mine", conflict.existing),
      promptSide("imported", conflict.imported)
    );

    const options = el("div", "conflict-options");
    const preferred = newerSide(conflict);
    const sameDate =
      conflict.existing.metadata?.updatedAt === conflict.imported.metadata?.updatedAt;
    CHOICES.forEach(([value, label]) => {
      const option = el("label", "conflict-option");
      const radio = el("input");
      radio.type = "radio";
      radio.name = `conflict-${i}`;
      radio.value = value;
      radio.checked = value === preferred;
      option.append(radio, ` ${label}`);
      if (value === preferred && !sameDate) {
        option.append(el("span", "hint", " (newer)"));
      }
      options.append(option);
    });

    row.append(sides, options);
    return row;
  });

  const bulk = el("div", "bulk-actions");
  bulk.append(el("span", "hint", "apply to all: "));
  CHOICES.forEach(([value, label]) =>
    bulk.append(
      makeButton(label, "btn-small", `${label} for all conflicts`, () =>
        rows.forEach((row) => {
          row.querySelector(`input[value="${value}"]`).checked = true;
        })
      )
    )
  );

  const list = el("div", "conflict-list");
  list.append(...rows);

  const choice = await openDialog(
    `Resolve ${plural(conflicts.length, "conflict")}`,
    [
      el(
        "p",
        null,
        "These prompts exist in both your library and the file with different content. " +
          "The newer version is selected by default (yours, if both have the same date)."
      ),
      bulk,
      list,
    ],
    [
      { label: "Cancel" },
      { label: "Apply", value: "apply", className: "btn-save" },
    ]
  );
  if (choice !== "apply") return null;

  const resolutions = {};
  conflicts.forEach((conflict, i) => {
    resolutions[conflict.imported.id] = rows[i].querySelector(
      "input:checked"
    ).value;
  });
  return resolutions;
}

async function showImportError(err, fileName) {
  const details = err instanceof ImportError ? err.details : [err.message];
  await openDialog(
    "Import failed",
    [
      el("p", null, `${fileName}: ${err.message}`),
      errorList(details),
      el("p", "hint", "// your saved prompts were not changed"),
    ],
    [{ label: "Close", className: "btn-save" }]
  );
}

async function importFromFile(file) {
  clearStatus();
  if (file.size > MAX_IMPORT_BYTES) {
    await showImportError(
      new ImportError("The file is too large.", [
        `${kilobytes(file.size)} KB, the limit is ${kilobytes(MAX_IMPORT_BYTES)} KB`,
      ]),
      file.name
    );
    return;
  }

  let data;
  try {
    data = parseImport(await file.text());
  } catch (err) {
    await showImportError(err, file.name);
    return;
  }

  // Corrupted stored data can only be replaced; the backup still keeps it
  let existing = [];
  let storageError = null;
  try {
    existing = readStoredPrompts().map(normalizePrompt);
  } catch (err) {
    storageError = err;
  }

  const { conflicts, identical, fresh } = findConflicts(existing, data.prompts);
  const stats = computeStats(data.prompts);
  const body = [
    summaryList([
      ["file", file.name],
      ["exported", data.exportedAt ? formatDate(data.exportedAt) : "unknown"],
      ["prompts", data.prompts.length],
      ["average rating", stats.averageRating ?? "none rated"],
      ["most used model", stats.mostUsedModel ?? "none"],
      ["new", fresh.length],
      ["conflicts (same id)", conflicts.length],
      ["already in library", identical.length],
    ]),
  ];

  let actions;
  if (storageError) {
    body.push(
      el(
        "p",
        "form-error",
        `${storageError.message}. You can only replace them; a backup of the current data is kept.`
      )
    );
    actions = [
      { label: "Cancel" },
      { label: "Replace all", value: "replace", className: "btn-warning" },
    ];
  } else if (!existing.length) {
    actions = [
      { label: "Cancel" },
      { label: "Import", value: "merge", className: "btn-save" },
    ];
  } else {
    body.push(
      el(
        "p",
        "hint",
        "// merge keeps your prompts and adds the file's; replace swaps your library for the file"
      )
    );
    actions = [
      { label: "Cancel" },
      { label: "Replace all", value: "replace", className: "btn-warning" },
      { label: "Merge", value: "merge", className: "btn-save" },
    ];
  }

  const mode = await openDialog("Import prompts", body, actions);
  if (!mode) return;

  if (mode === "replace") {
    if (existing.length || storageError) {
      const confirmed = await openDialog(
        "Replace your library?",
        [
          el(
            "p",
            null,
            storageError
              ? "This overwrites your current (corrupted) data."
              : `This removes your ${plural(existing.length, "current prompt")} and loads ${plural(data.prompts.length, "prompt")} from the file.`
          ),
          el("p", "hint", "// a backup is kept so you can undo"),
        ],
        [
          { label: "Cancel" },
          { label: "Replace", value: "replace", className: "btn-warning" },
        ]
      );
      if (!confirmed) return;
    }
    applyImport(
      data.prompts,
      `Replaced your library with ${plural(data.prompts.length, "prompt")} from ${file.name}.`
    );
    return;
  }

  let resolutions = {};
  if (conflicts.length) {
    resolutions = await resolveConflicts(conflicts);
    if (!resolutions) {
      showStatus("Import cancelled. Nothing was changed.", "error");
      return;
    }
  }
  const { prompts, counts } = mergePrompts(existing, data.prompts, resolutions);
  const parts = [`${counts.added} added`];
  if (counts.replaced) parts.push(`${counts.replaced} replaced`);
  if (counts.keptBoth) parts.push(`${counts.keptBoth} kept both`);
  if (counts.kept) parts.push(`${counts.kept} kept mine`);
  if (counts.identical) parts.push(`${counts.identical} already present`);
  applyImport(prompts, `Imported from ${file.name}: ${parts.join(", ")}.`);
}

// Step 5: backup, verify, roll back

function restoreRaw(raw) {
  if (raw === null) localStorage.removeItem(STORAGE_KEY);
  else localStorage.setItem(STORAGE_KEY, raw);
}

// Save, then read back to make sure storage holds exactly what was written
function writeAndVerify(prompts) {
  savePrompts(prompts);
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
  if (
    !Array.isArray(stored) ||
    stored.length !== prompts.length ||
    stored.some((p, i) => p.id !== prompts[i].id)
  ) {
    throw new Error("saved data did not match the imported data");
  }
}

function resetEditState() {
  editing = null;
  Object.keys(noteDrafts).forEach((id) => delete noteDrafts[id]);
}

function applyImport(prompts, message) {
  const previous = localStorage.getItem(STORAGE_KEY);
  try {
    localStorage.setItem(
      BACKUP_KEY,
      JSON.stringify({ savedAt: new Date().toISOString(), data: previous })
    );
  } catch (err) {
    showStatus(
      `Import cancelled: could not back up your current prompts first (${describeStorageError(err)}). Nothing was changed.`,
      "error"
    );
    return;
  }

  try {
    writeAndVerify(prompts);
  } catch (err) {
    let detail = "Your prompts are unchanged.";
    try {
      restoreRaw(previous);
    } catch {
      detail = `Rollback also failed; your previous data is saved under the "${BACKUP_KEY}" key.`;
    }
    renderPrompts();
    const needed = new Blob([JSON.stringify(prompts)]).size;
    showStatus(
      `Import failed and was rolled back: ${describeStorageError(err)} (the import needs about ${kilobytes(needed)} KB). ${detail}`,
      "error"
    );
    return;
  }

  lastImport = localStorage.getItem(STORAGE_KEY);
  resetEditState();
  renderPrompts();
  showStatus(message, "success", { label: "Undo", onClick: undoImport });
}

async function undoImport() {
  let backup;
  try {
    backup = JSON.parse(localStorage.getItem(BACKUP_KEY));
    if (!backup || !("data" in backup)) throw new Error("no backup found");
  } catch (err) {
    showStatus(`Undo failed: ${err.message}.`, "error");
    return;
  }

  if (localStorage.getItem(STORAGE_KEY) !== lastImport) {
    const confirmed = await openDialog(
      "Undo import?",
      [el("p", null, "You've changed prompts since the import. Undoing also discards those changes.")],
      [
        { label: "Cancel" },
        { label: "Undo anyway", value: "undo", className: "btn-warning" },
      ]
    );
    if (!confirmed) return;
  }

  try {
    restoreRaw(backup.data);
    localStorage.removeItem(BACKUP_KEY);
  } catch (err) {
    showStatus(`Undo failed: ${describeStorageError(err)}.`, "error");
    return;
  }
  lastImport = null;
  resetEditState();
  renderPrompts();
  showStatus("Import undone. Your previous prompts are back.");
}

exportBtn.addEventListener("click", exportPrompts);
importBtn.addEventListener("click", () => importFile.click());
importFile.addEventListener("change", () => {
  const file = importFile.files[0];
  importFile.value = ""; // so choosing the same file again still fires change
  if (file) importFromFile(file);
});

renderPrompts();
