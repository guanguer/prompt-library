// Export / import of the prompt library as versioned JSON.
// Pure functions with no DOM access, loaded after metadata.js and before
// script.js. Uses validateMetadata from metadata.js.

const APP_ID = "prompt-library";
const EXPORT_VERSION = 1;
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const MAX_RATING_VALUE = 5;

// Upgrades for files from older versions: { fromVersion: (data) => data }.
// Each step returns data in the next version's shape.
const MIGRATIONS = {};

class ImportError extends Error {
  constructor(message, details = []) {
    super(message);
    this.name = "ImportError";
    this.details = details;
  }
}

const isObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const isNonEmptyString = (value) =>
  typeof value === "string" && value.trim() !== "";

// Fill fields that prompts saved before the rating and notes features lack
function normalizePrompt(prompt) {
  return {
    ...prompt,
    rating: prompt.rating ?? 0,
    notes: prompt.notes ?? [],
  };
}

function describePrompt(prompt, index) {
  const title =
    isObject(prompt) && typeof prompt.title === "string" && prompt.title
      ? ` "${prompt.title.slice(0, 40)}"`
      : "";
  return `prompts[${index}]${title}`;
}

function validateNote(note, where) {
  if (!isObject(note)) return [`${where} must be an object`];
  const errors = [];
  if (!isNonEmptyString(note.id)) errors.push(`${where}.id must be a non-empty string`);
  if (!isNonEmptyString(note.text)) errors.push(`${where}.text must be a non-empty string`);
  for (const key of ["createdAt", "updatedAt"]) {
    if (!Number.isFinite(note[key]) || note[key] < 0) {
      errors.push(`${where}.${key} must be a timestamp in milliseconds`);
    }
  }
  return errors;
}

// Returns a list of problems with one prompt; empty means valid
function validatePrompt(prompt, index) {
  const where = describePrompt(prompt, index);
  if (!isObject(prompt)) return [`${where} must be an object`];

  const errors = [];
  for (const key of ["id", "title", "content"]) {
    if (!isNonEmptyString(prompt[key])) {
      errors.push(`${where}: ${key} must be a non-empty string`);
    }
  }

  const rating = prompt.rating ?? 0;
  if (!Number.isInteger(rating) || rating < 0 || rating > MAX_RATING_VALUE) {
    errors.push(`${where}: rating must be a whole number from 0 to ${MAX_RATING_VALUE}`);
  }

  const notes = prompt.notes ?? [];
  if (!Array.isArray(notes)) {
    errors.push(`${where}: notes must be an array`);
  } else {
    notes.forEach((note, i) =>
      errors.push(...validateNote(note, `${where}: notes[${i}]`))
    );
  }

  try {
    validateMetadata(prompt.metadata);
  } catch (err) {
    errors.push(`${where}: metadata: ${err.message}`);
  }
  return errors;
}

function findDuplicateIds(prompts) {
  const seen = new Set();
  const duplicates = new Set();
  prompts.forEach((p) => {
    if (!isObject(p)) return;
    if (seen.has(p.id)) duplicates.add(p.id);
    seen.add(p.id);
  });
  return [...duplicates];
}

function computeStats(prompts) {
  const rated = prompts.filter((p) => (p.rating ?? 0) > 0);
  const ratingSum = rated.reduce((sum, p) => sum + p.rating, 0);

  const modelCounts = {};
  prompts.forEach((p) => {
    const model = p.metadata?.model;
    if (typeof model === "string") modelCounts[model] = (modelCounts[model] ?? 0) + 1;
  });
  // Highest count wins; ties go to the alphabetically first model
  const mostUsedModel =
    Object.entries(modelCounts).sort(
      ([a, countA], [b, countB]) => countB - countA || a.localeCompare(b)
    )[0]?.[0] ?? null;

  return {
    totalPrompts: prompts.length,
    ratedPrompts: rated.length,
    averageRating: rated.length
      ? Math.round((ratingSum / rated.length) * 100) / 100
      : null,
    mostUsedModel,
    modelCounts,
    totalNotes: prompts.reduce(
      (sum, p) => sum + (Array.isArray(p.notes) ? p.notes.length : 0),
      0
    ),
  };
}

// Builds the export file. problems lists integrity issues found in the
// stored data; the caller decides whether to export anyway.
function buildExport(prompts, now = new Date()) {
  const normalized = prompts.map((p) => (isObject(p) ? normalizePrompt(p) : p));
  const problems = normalized.flatMap((p, i) => validatePrompt(p, i));
  findDuplicateIds(normalized).forEach((id) =>
    problems.push(`Duplicate prompt id "${id}"`)
  );

  return {
    data: {
      app: APP_ID,
      version: EXPORT_VERSION,
      exportedAt: now.toISOString(),
      stats: computeStats(normalized.filter(isObject)),
      prompts: normalized,
    },
    problems,
  };
}

// "prompt-library-2026-12-08T18-00-00.json"
function exportFileName(now = new Date()) {
  const stamp = now.toISOString().slice(0, 19).replace(/:/g, "-");
  return `${APP_ID}-${stamp}.json`;
}

// Parses and validates an export file. Returns the data in the current
// version's shape, or throws ImportError listing every problem found.
function parseImport(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (err) {
    throw new ImportError("The file is not valid JSON.", [err.message]);
  }

  if (!isObject(data)) {
    throw new ImportError("The file is not a prompt library export.", [
      "Expected a JSON object with version, exportedAt, stats and prompts",
    ]);
  }
  if (data.app !== undefined && data.app !== APP_ID) {
    throw new ImportError("The file is not a prompt library export.", [
      `app is "${data.app}", expected "${APP_ID}"`,
    ]);
  }

  if (!Number.isInteger(data.version) || data.version < 1) {
    throw new ImportError("The file has no valid version number.", [
      `version must be a whole number of 1 or more (got ${JSON.stringify(data.version)})`,
    ]);
  }
  if (data.version > EXPORT_VERSION) {
    throw new ImportError("The file was made by a newer version of the app.", [
      `File version ${data.version}, this app reads up to version ${EXPORT_VERSION}. Update the app and try again.`,
    ]);
  }
  for (let v = data.version; v < EXPORT_VERSION; v++) {
    if (!MIGRATIONS[v]) {
      throw new ImportError(`Version ${data.version} files can't be imported.`, [
        `No upgrade path from version ${v} to ${v + 1}`,
      ]);
    }
    data = MIGRATIONS[v](data);
  }

  const errors = [];
  if (!Array.isArray(data.prompts)) {
    throw new ImportError("The file has no prompts list.", [
      "prompts must be an array",
    ]);
  }
  if (data.exportedAt !== undefined) {
    try {
      validateISODate(data.exportedAt, "exportedAt");
    } catch (err) {
      errors.push(err.message);
    }
  }
  if (!isObject(data.stats)) {
    errors.push("stats must be an object");
  } else if (data.stats.totalPrompts !== data.prompts.length) {
    errors.push(
      `stats.totalPrompts is ${data.stats.totalPrompts} but the file has ${data.prompts.length} prompts; the file may be truncated or edited`
    );
  }

  const prompts = data.prompts.map((p) => (isObject(p) ? normalizePrompt(p) : p));
  prompts.forEach((p, i) => errors.push(...validatePrompt(p, i)));
  findDuplicateIds(prompts).forEach((id) =>
    errors.push(`Prompt id "${id}" appears more than once in the file`)
  );

  if (errors.length) {
    throw new ImportError(
      `The file has ${errors.length} problem${errors.length === 1 ? "" : "s"}. Nothing was imported.`,
      errors
    );
  }
  return { ...data, prompts };
}

// Order-independent deep equality for JSON values
function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((key) => Object.hasOwn(b, key) && deepEqual(a[key], b[key]));
}

// Sorts imported prompts into new ones, exact copies of stored ones, and
// conflicts (same id, different content)
function findConflicts(existing, imported) {
  const byId = new Map(existing.map((p) => [p.id, normalizePrompt(p)]));
  const result = { conflicts: [], identical: [], fresh: [] };
  imported.forEach((p) => {
    const mine = byId.get(p.id);
    if (!mine) result.fresh.push(p);
    else if (deepEqual(mine, p)) result.identical.push(p);
    else result.conflicts.push({ existing: mine, imported: p });
  });
  return result;
}

// The side with the later updatedAt; ties keep the stored prompt
function newerSide(conflict) {
  const mine = Date.parse(conflict.existing.metadata?.updatedAt) || 0;
  const theirs = Date.parse(conflict.imported.metadata?.updatedAt) || 0;
  return theirs > mine ? "imported" : "keep";
}

function uniqueId(taken) {
  let id = Date.now();
  while (taken.has(String(id))) id++;
  taken.add(String(id));
  return String(id);
}

// Merges imported prompts into existing ones. resolutions maps a conflicting
// id to "keep" (stored version), "imported" or "both" (imported copy gets a
// new id). Unresolved conflicts keep the stored version.
function mergePrompts(existing, imported, resolutions = {}) {
  const { conflicts, identical, fresh } = findConflicts(existing, imported);
  const counts = { added: fresh.length, replaced: 0, keptBoth: 0, kept: 0, identical: identical.length };
  const taken = new Set([...existing, ...imported].map((p) => p.id));

  const replacements = new Map();
  const copies = [];
  conflicts.forEach(({ imported: theirs }) => {
    const choice = resolutions[theirs.id] ?? "keep";
    if (choice === "imported") {
      replacements.set(theirs.id, theirs);
      counts.replaced++;
    } else if (choice === "both") {
      copies.push({ ...theirs, id: uniqueId(taken), title: `${theirs.title} (imported)` });
      counts.keptBoth++;
    } else {
      counts.kept++;
    }
  });

  const prompts = [
    ...existing.map((p) => replacements.get(p.id) ?? p),
    ...fresh,
    ...copies,
  ];
  return { prompts, counts };
}

// Lets Node load this file for tests; ignored in the browser
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    APP_ID,
    EXPORT_VERSION,
    MAX_IMPORT_BYTES,
    ImportError,
    normalizePrompt,
    validatePrompt,
    computeStats,
    buildExport,
    exportFileName,
    parseImport,
    findConflicts,
    newerSide,
    mergePrompts,
  };
}
