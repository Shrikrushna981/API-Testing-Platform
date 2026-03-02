const envMode = import.meta.env.MODE || "development";

function buildPrefix(level, scope) {
  const timestamp = new Date().toISOString();
  return `[${timestamp}] [${level}]${scope ? ` [${scope}]` : ""}`;
}

function write(level, scope, message, ...meta) {
  const prefix = buildPrefix(level, scope);
  const payload = [prefix, message, ...meta];

  if (level === "ERROR") {
    console.error(...payload);
    return;
  }

  if (level === "WARN") {
    console.warn(...payload);
    return;
  }

  if (level === "DEBUG" && envMode === "production") {
    return;
  }

  console.log(...payload);
}

export function createLogger(scope) {
  return {
    debug: (message, ...meta) => write("DEBUG", scope, message, ...meta),
    info: (message, ...meta) => write("INFO", scope, message, ...meta),
    warn: (message, ...meta) => write("WARN", scope, message, ...meta),
    error: (message, ...meta) => write("ERROR", scope, message, ...meta),
  };
}

