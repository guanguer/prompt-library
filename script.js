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

    card.append(title, createRating(prompt), preview, deleteBtn);
    promptList.appendChild(card);
  });

  promptCount.textContent = `[${prompts.length}]`;
  emptyState.classList.toggle("hidden", prompts.length > 0);
}

function addPrompt(title, content) {
  const prompts = loadPrompts();
  prompts.unshift({ id: Date.now().toString(), title, content, rating: 0 });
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
