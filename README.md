# prompt-library

Application to keep your useful prompts organized with their attributes.

A lightweight, browser-based prompt library built with plain HTML, CSS, and JavaScript. Save prompts with a title and content, view them in a list, and delete the ones you no longer need. All data is stored locally in your browser using `localStorage`. No backend, build step, or dependencies are required.

## Features

- Create prompts with a **title** and **content**
- Prompts are saved to `localStorage` and persist across page reloads and browser restarts
- Saved prompts are listed newest first, with the date and time they were saved
- Delete prompts (with a confirmation step)
- Prompt counter and an empty-state message when no prompts exist
- Validation message if the title or content is left blank
- Clean, light-mode, responsive layout (form and list stack on narrow screens)

## Project structure

```
prompt-library/
├── index.html   # Page markup: form and saved-prompts list
├── styles.css   # Light-mode styling and responsive layout
├── script.js    # Save, render, and delete logic using localStorage
└── README.md
```

## Requirements

- A modern web browser (Chrome, Firefox, Safari, or Edge)
- [Visual Studio Code](https://code.visualstudio.com/) with the [Live Server](https://marketplace.visualstudio.com/items?itemName=ritwickdey.LiveServer) extension (recommended)

## Getting started

### Option 1: Live Server (recommended)

1. Clone the repository and open the folder in VS Code:
   ```bash
   git clone <repository-url>
   cd prompt-library
   code .
   ```
2. Install the **Live Server** extension (by Ritwick Dey) from the VS Code Extensions panel, if you haven't already.
3. Open `index.html`, then either:
   - click **Go Live** in the bottom-right of the VS Code status bar, or
   - right-click `index.html` and choose **Open with Live Server**.
4. The app opens in your browser at `http://127.0.0.1:5500/index.html`. Changes to the files reload the page automatically.

### Option 2: Open the file directly

Double-click `index.html` to open it in your browser. The app works without a server, though Live Server is more convenient during development.

## Usage

1. Enter a **Title** for your prompt (up to 120 characters).
2. Enter the prompt text in **Content**.
3. Click **Save prompt**. The prompt appears at the top of the **Saved prompts** list.
4. To remove a prompt, click **Delete** on its card and confirm.

## Data storage

Prompts are stored in the browser's `localStorage` under the key `promptLibrary.prompts` as a JSON array:

```json
[
  {
    "id": "lq3x9k2abc123",
    "title": "Summarize a research paper",
    "content": "Summarize the following paper in five bullet points...",
    "createdAt": 1765123456789
  }
]
```

Keep in mind:

- Data is stored **per browser and per origin**. Prompts saved at `http://127.0.0.1:5500` won't appear when you open the file directly (`file://`) or in another browser.
- Clearing your browser's site data deletes all saved prompts.
- To reset the library manually, open the browser DevTools console and run:
  ```js
  localStorage.removeItem("promptLibrary.prompts");
  ```
