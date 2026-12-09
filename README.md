# prompt-library

Application to keep your useful prompts organized. Built with plain HTML, CSS, and JavaScript — no build step or dependencies.

## Features

- Form with **title** and **content** fields to create a prompt
- **Save Prompt** button that stores prompts in the browser's `localStorage`
- Saved prompts displayed as cards showing the title and a short content preview (first few words)
- **5-star rating** on each card to rate prompt effectiveness: click a star to rate, click the same star again to clear. Hovering previews the rating, and the stars work with the keyboard (Tab, then Enter/Space). The rating is saved with the prompt
- **Notes** on each card: add notes about a prompt, edit them in place (**Save** / **Cancel**), and delete them. Notes are listed newest first with their date ("edited" plus the date once changed), and are saved with the prompt
- **Delete** button on each card that removes the prompt from `localStorage` and updates the display
- Clean, modern dark developer theme

## Project structure

```
prompt-library/
├── index.html   # Page structure: form and prompt list
├── styles.css   # Dark developer-themed styling, including the star rating and notes
├── script.js    # Save, render, rate, delete, and notes logic using localStorage
└── README.md
```

## Running the app

### With VS Code Live Server

1. Open the project folder in VS Code.
2. Click **Go Live** in the status bar (or right-click `index.html` → **Open with Live Server**).
3. The app opens in your browser, usually at `http://127.0.0.1:5500/`.

### Without Live Server

Open `index.html` directly in any modern browser.

## Data storage

Prompts are saved in `localStorage` under the key `prompts` as a JSON array of `{ id, title, content, rating, notes }` objects. `rating` is an integer from 0 to 5, where 0 means unrated; prompts saved before the rating feature have no `rating` field and show as unrated. `notes` is an array of `{ id, text, createdAt, updatedAt }` objects, newest first, with timestamps in milliseconds; prompts saved before the notes feature have no `notes` field and show no notes. Data stays in your browser on this device; clearing site data removes it.
