const STORAGE_KEY = "prompts";
const PREVIEW_WORDS = 12;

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

function renderPrompts() {
  const prompts = loadPrompts();
  promptList.innerHTML = "";

  prompts.forEach((prompt) => {
    const card = document.createElement("article");
    card.className = "prompt-card";

    const title = document.createElement("h3");
    title.textContent = prompt.title;

    const preview = document.createElement("p");
    preview.textContent = getPreview(prompt.content);

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "btn btn-delete";
    deleteBtn.textContent = "Delete";
    deleteBtn.addEventListener("click", () => deletePrompt(prompt.id));

    card.append(title, preview, deleteBtn);
    promptList.appendChild(card);
  });

  promptCount.textContent = `[${prompts.length}]`;
  emptyState.classList.toggle("hidden", prompts.length > 0);
}

function addPrompt(title, content) {
  const prompts = loadPrompts();
  prompts.unshift({ id: Date.now().toString(), title, content });
  savePrompts(prompts);
  renderPrompts();
}

function deletePrompt(id) {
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
