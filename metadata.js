// Prompt metadata: model name, ISO 8601 timestamps and a token estimate.
// Pure functions with no DOM access, loaded before script.js.

const MAX_MODEL_LENGTH = 100;
const CODE_MULTIPLIER = 1.3;
const WORD_TOKEN_RATIO = 0.75;
const CHAR_TOKEN_RATIO = 0.25;
const HIGH_CONFIDENCE_LIMIT = 1000; // below this: high
const MEDIUM_CONFIDENCE_LIMIT = 5000; // up to this: medium, above: low
const ISO_8601 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const CONFIDENCE_LEVELS = ["high", "medium", "low"];

// Returns the trimmed model name, or throws if it isn't a 1-100 character string
function validateModelName(modelName) {
  if (typeof modelName !== "string") {
    throw new TypeError(
      `Model name must be a string (got ${modelName === null ? "null" : typeof modelName})`
    );
  }
  const name = modelName.trim();
  if (!name) {
    throw new Error("Model name must not be empty");
  }
  if (name.length > MAX_MODEL_LENGTH) {
    throw new Error(
      `Model name must be ${MAX_MODEL_LENGTH} characters or fewer (got ${name.length})`
    );
  }
  return name;
}

// Throws unless value is a real date in the form YYYY-MM-DDTHH:mm:ss.sssZ
function validateISODate(value, field = "date") {
  if (typeof value !== "string") {
    throw new TypeError(`${field} must be an ISO 8601 string (got ${typeof value})`);
  }
  if (!ISO_8601.test(value)) {
    throw new Error(
      `${field} must use the format YYYY-MM-DDTHH:mm:ss.sssZ (got "${value}")`
    );
  }
  // Round trip catches dates that match the pattern but don't exist, e.g. Feb 30
  const date = new Date(value);
  if (Number.isNaN(date.getTime()) || date.toISOString() !== value) {
    throw new Error(`${field} is not a valid date (got "${value}")`);
  }
  return value;
}

function getConfidence(tokens) {
  if (tokens < HIGH_CONFIDENCE_LIMIT) return "high";
  if (tokens <= MEDIUM_CONFIDENCE_LIMIT) return "medium";
  return "low";
}

// min/max from words (0.75 per word) and characters (0.25 per char), x1.3 for code
function estimateTokens(text, isCode = false) {
  if (typeof text !== "string") {
    throw new TypeError(`Text must be a string (got ${typeof text})`);
  }
  if (typeof isCode !== "boolean") {
    throw new TypeError(`isCode must be a boolean (got ${typeof isCode})`);
  }

  const trimmed = text.trim();
  const wordCount = trimmed ? trimmed.split(/\s+/).length : 0;
  const multiplier = isCode ? CODE_MULTIPLIER : 1;

  const byWords = Math.ceil(WORD_TOKEN_RATIO * wordCount * multiplier);
  const byChars = Math.ceil(CHAR_TOKEN_RATIO * text.length * multiplier);

  // For short or word-dense text the word estimate can exceed the character
  // estimate, so order them to keep min <= max
  const min = Math.min(byWords, byChars);
  const max = Math.max(byWords, byChars);

  return { min, max, confidence: getConfidence(max) };
}

// Creates metadata for a new prompt; isCode is optional (defaults to plain text)
function trackModel(modelName, content, isCode = false) {
  const model = validateModelName(modelName);
  if (typeof content !== "string" || !content.trim()) {
    throw new Error("Content must be a non-empty string");
  }
  const now = new Date().toISOString();
  return {
    model,
    createdAt: now,
    updatedAt: now,
    tokenEstimate: estimateTokens(content, isCode),
  };
}

// Returns a copy of metadata with updatedAt set to now
function updateTimestamps(metadata) {
  if (!metadata || typeof metadata !== "object") {
    throw new TypeError("Metadata must be an object");
  }
  validateModelName(metadata.model);
  validateISODate(metadata.createdAt, "createdAt");

  const updatedAt = new Date().toISOString();
  if (Date.parse(updatedAt) < Date.parse(metadata.createdAt)) {
    throw new Error(
      `updatedAt (${updatedAt}) must not be earlier than createdAt (${metadata.createdAt})`
    );
  }
  return { ...metadata, updatedAt };
}

// Full schema check for metadata read back from storage
function validateMetadata(metadata) {
  if (!metadata || typeof metadata !== "object") {
    throw new TypeError("Metadata must be an object");
  }
  validateModelName(metadata.model);
  validateISODate(metadata.createdAt, "createdAt");
  validateISODate(metadata.updatedAt, "updatedAt");
  if (Date.parse(metadata.updatedAt) < Date.parse(metadata.createdAt)) {
    throw new Error(
      `updatedAt (${metadata.updatedAt}) must not be earlier than createdAt (${metadata.createdAt})`
    );
  }

  const estimate = metadata.tokenEstimate;
  if (!estimate || typeof estimate !== "object") {
    throw new TypeError("tokenEstimate must be an object");
  }
  for (const key of ["min", "max"]) {
    if (!Number.isFinite(estimate[key]) || estimate[key] < 0) {
      throw new Error(`tokenEstimate.${key} must be a non-negative number`);
    }
  }
  if (estimate.min > estimate.max) {
    throw new Error("tokenEstimate.min must not be greater than tokenEstimate.max");
  }
  if (!CONFIDENCE_LEVELS.includes(estimate.confidence)) {
    throw new Error(
      `tokenEstimate.confidence must be one of ${CONFIDENCE_LEVELS.join(", ")}`
    );
  }
  return metadata;
}

// Lets Node load this file for tests; ignored in the browser
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    trackModel,
    updateTimestamps,
    estimateTokens,
    validateModelName,
    validateISODate,
    validateMetadata,
  };
}
