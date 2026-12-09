# prompt-library

Application to keep your useful prompts organized. Built with plain HTML, CSS, and JavaScript — no build step or dependencies.

## Features

- Form with **title** and **content** fields to create a prompt
- **Save Prompt** button that stores prompts in the browser's `localStorage`
- Saved prompts displayed as cards showing the title and a short content preview (first few words)
- **5-star rating** on each card to rate prompt effectiveness: click a star to rate, click the same star again to clear. Hovering previews the rating, and the stars work with the keyboard (Tab, then Enter/Space). The rating is saved with the prompt
- **Notes** on each card: add notes about a prompt, edit them in place (**Save** / **Cancel**), and delete them. Notes are listed newest first with their date ("edited" plus the date once changed), and are saved with the prompt
- **Metadata** on each card: the **model** the prompt is for (entered in the form), when it was **created** and last **updated** (rating or note changes count as updates), and an **estimated token count** with a color-coded confidence (green high, yellow medium, red low). Tick **contains code** for prompts with code, which raises the estimate by 1.3x. Cards are sorted by creation date, newest first. Invalid input, such as a model name over 100 characters, shows an error above the Save button
- **Export / Import** buttons above the prompt list: export downloads all prompts as a timestamped JSON file (`prompt-library-YYYY-MM-DDTHH-mm-ss.json`); import reads such a file, validates it, and lets you **Merge** it into your library or **Replace all**. When a merge finds prompts with the same id but different content, a dialog lets you pick **Keep mine**, **Use imported** or **Keep both** for each one (or for all at once). Your data is backed up before every import, rolled back if saving fails, and an **Undo** button restores it afterwards. See [Export format](#export-format)
- **Delete** button on each card that removes the prompt from `localStorage` and updates the display
- Clean, modern dark developer theme

## Project structure

```
prompt-library/
├── index.html   # Page structure: form and prompt list
├── styles.css   # Dark developer-themed styling, including the star rating and notes
├── metadata.js  # Metadata functions: trackModel, updateTimestamps, estimateTokens, validation
├── transfer.js  # Export/import functions: export file, stats, validation, conflicts, merge
├── script.js    # Save, render, rate, delete, notes, metadata display, export/import UI using localStorage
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

Prompts are saved in `localStorage` under the key `prompts` as a JSON array of `{ id, title, content, rating, notes, metadata }` objects. `rating` is an integer from 0 to 5, where 0 means unrated; prompts saved before the rating feature have no `rating` field and show as unrated. `notes` is an array of `{ id, text, createdAt, updatedAt }` objects, newest first, with timestamps in milliseconds; prompts saved before the notes feature have no `notes` field and show no notes. Data stays in your browser on this device; clearing site data removes it.

### Metadata

Each prompt's `metadata` object has this shape:

```js
{
  model: string,          // 1–100 characters
  createdAt: string,      // ISO 8601, YYYY-MM-DDTHH:mm:ss.sssZ
  updatedAt: string,      // ISO 8601, never earlier than createdAt
  tokenEstimate: {
    min: number,
    max: number,
    confidence: "high" | "medium" | "low"
  }
}
```

The functions in `metadata.js`:

- `trackModel(modelName, content, isCode = false)` creates the metadata for a new prompt.
- `updateTimestamps(metadata)` returns a copy with `updatedAt` set to now, and throws if that would be earlier than `createdAt`.
- `estimateTokens(text, isCode = false)` computes `0.75 × word count` and `0.25 × character count` (both × 1.3 for code), rounded up. The smaller value is `min` and the larger is `max`, since for short text the word estimate can be the larger one. Confidence is based on `max`: **high** under 1,000 tokens, **medium** from 1,000 to 5,000, **low** above 5,000.

Invalid input throws an `Error` or `TypeError` with a descriptive message. Prompts saved before the metadata feature get metadata when the app loads them: model `unknown`, created at the time in their `id`, and a plain-text token estimate.

## Export format

An export is a JSON file with this shape:

```js
{
  app: "prompt-library",
  version: 1,                       // export format version
  exportedAt: "2026-12-08T18:00:00.000Z",
  stats: {
    totalPrompts: 12,
    ratedPrompts: 9,                // prompts with a rating above 0
    averageRating: 3.78,            // over rated prompts, 2 decimals; null if none are rated
    mostUsedModel: "claude-opus-5-5", // ties go to the alphabetically first; null if no prompts
    modelCounts: { "claude-opus-5-5": 7, "unknown": 5 },
    totalNotes: 20
  },
  prompts: [ /* { id, title, content, rating, notes, metadata } as stored */ ]
}
```

**Export** checks the stored prompts first. If some are invalid (for example broken metadata or a duplicate id), it lists the problems and lets you export anyway as a backup, but such a file won't import until it is fixed.

**Import** rejects the whole file, listing every problem, if it isn't valid JSON, isn't a prompt-library export, has a missing or newer `version`, has a `stats.totalPrompts` that doesn't match the number of prompts (a sign of a truncated or edited file), contains invalid prompts, or uses an id more than once. Files up to 5 MB are accepted. Files from older versions are upgraded by the `MIGRATIONS` table in `transfer.js` when the format changes.

After validation you choose:

- **Merge**: new prompts are added, exact copies of prompts you already have are skipped, and prompts with the same id but different content are conflicts. For each conflict, choose **Keep mine**, **Use imported**, or **Keep both** (the imported copy gets a new id and " (imported)" after its title). The version with the later `updatedAt` is selected by default.
- **Replace all**: after a confirmation, your library is replaced by the file's prompts.

Before writing, the current data is copied to `localStorage` under `prompts_backup`. The import is saved and read back to verify it; if saving fails (for example storage is full), the previous data is restored and the error is shown. After a successful import, **Undo** restores the backup. If you changed prompts after the import, it asks before discarding those changes.
