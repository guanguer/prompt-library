const STORAGE_KEY = "promptLibrary.prompts";

const form = document.getElementById("prompt-form");
const titleInput = document.getElementById("prompt-title");
const contentInput = document.getElementById("prompt-content");
const formError = document.getElementById("form-error");
const list = document.getElementById("prompt-list");
const emptyState = document.getElementById("empty-state");
const countBadge = document.getElementById("prompt-count");

function loadPrompts() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function savePrompts(prompts) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(prompts));
}

function formatDate(timestamp) {
  return new Date(timestamp).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function render() {
  const prompts = loadPrompts();
  list.innerHTML = "";

  prompts.forEach((prompt) => {
    const item = document.createElement("li");
    item.className = "prompt-item";

    const header = document.createElement("div");
    header.className = "prompt-item-header";

    const meta = document.createElement("div");
    const title = document.createElement("h3");
    title.className = "prompt-title";
    title.textContent = prompt.title;
    const date = document.createElement("p");
    date.className = "prompt-date";
    date.textContent = formatDate(prompt.createdAt);
    meta.append(title, date);

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "btn btn-delete";
    deleteBtn.textContent = "Delete";
    deleteBtn.setAttribute("aria-label", `Delete prompt "${prompt.title}"`);
    deleteBtn.addEventListener("click", () => deletePrompt(prompt.id));

    header.append(meta, deleteBtn);

    const content = document.createElement("p");
    content.className = "prompt-content";
    content.textContent = prompt.content;

    item.append(header, content);
    list.appendChild(item);
  });

  emptyState.hidden = prompts.length > 0;
  countBadge.textContent = prompts.length;
}

function addPrompt(title, content) {
  const prompts = loadPrompts();
  prompts.unshift({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    title,
    content,
    createdAt: Date.now(),
  });
  savePrompts(prompts);
  render();
}

function deletePrompt(id) {
  if (!confirm("Delete this prompt?")) return;
  savePrompts(loadPrompts().filter((p) => p.id !== id));
  render();
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const title = titleInput.value.trim();
  const content = contentInput.value.trim();

  if (!title || !content) {
    formError.textContent = "Please enter both a title and content.";
    formError.hidden = false;
    (title ? contentInput : titleInput).focus();
    return;
  }

  formError.hidden = true;
  addPrompt(title, content);
  form.reset();
  titleInput.focus();
});

render();
