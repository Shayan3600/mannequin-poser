export interface ServerConfig {
  host: string;
  port: number;
  pexelsApiKey: string | null;
  providerTimeoutMs: number;
  allowedOrigins: Set<string>;
}

function positiveInteger(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function loadServerConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const configuredOrigins = env.ALLOWED_ORIGINS?.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    host: env.HOST?.trim() || "127.0.0.1",
    port: positiveInteger(env.PORT, 8787),
    pexelsApiKey: env.PEXELS_API_KEY?.trim() || null,
    providerTimeoutMs: positiveInteger(env.PROVIDER_TIMEOUT_MS, 8_000),
    allowedOrigins: new Set(
      configuredOrigins?.length
        ? configuredOrigins
        : ["http://localhost:5173", "http://127.0.0.1:5173"],
    ),
  };
}
