import { Redis } from "@upstash/redis";
import { SESSION_TTL_SECONDS } from "./session";
import { GreiasSessionState } from "./types";

interface SessionStorageAdapter {
  get(sessionId: string): Promise<GreiasSessionState | null>;
  set(
    sessionId: string,
    state: GreiasSessionState,
    ttlSeconds: number
  ): Promise<void>;
  delete(sessionId: string): Promise<void>;
  acquireLock?(
    sessionId: string,
    token: string,
    ttlMs: number
  ): Promise<boolean>;
  releaseLock?(sessionId: string, token: string): Promise<void>;
}

interface InMemoryEntry {
  state: GreiasSessionState;
  expiresAt: number;
}

export class SessionStorageUnavailableError extends Error {
  readonly status = 503;
  readonly code = "SESSION_STORAGE_UNAVAILABLE";

  constructor(
    message = "Session persistence store is temporarily unavailable. Please retry."
  ) {
    super(message);
    this.name = "SessionStorageUnavailableError";
  }
}

export class SessionLockTimeoutError extends Error {
  readonly status = 503;
  readonly code = "SESSION_LOCK_TIMEOUT";

  constructor(
    message = "Session is busy processing another concurrent request. Please retry."
  ) {
    super(message);
    this.name = "SessionLockTimeoutError";
  }
}

const MAX_IN_MEMORY_SESSIONS = 1_000;
const REDIS_KEY_PREFIX = "greias:session:";
const REDIS_LOCK_PREFIX = "greias:lock:";
const DISTRIBUTED_LOCK_TTL_MS = 5_000;
const DISTRIBUTED_LOCK_WAIT_MS = 4_000;

const RELEASE_LOCK_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

const globalForSessions = globalThis as unknown as {
  __greiasSessionMap?: Map<string, InMemoryEntry>;
  __greiasSessionLocks?: Map<string, Promise<void>>;
  __greiasStorageAdapter?: SessionStorageAdapter;
};

function getSessionMap(): Map<string, InMemoryEntry> {
  if (!globalForSessions.__greiasSessionMap) {
    globalForSessions.__greiasSessionMap = new Map<string, InMemoryEntry>();
  }
  return globalForSessions.__greiasSessionMap;
}

function getSessionLocks(): Map<string, Promise<void>> {
  if (!globalForSessions.__greiasSessionLocks) {
    globalForSessions.__greiasSessionLocks = new Map<string, Promise<void>>();
  }
  return globalForSessions.__greiasSessionLocks;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class InMemorySessionStorageAdapter implements SessionStorageAdapter {
  async get(sessionId: string): Promise<GreiasSessionState | null> {
    const map = getSessionMap();
    const entry = map.get(sessionId);
    if (!entry) return null;

    if (Date.now() > entry.expiresAt) {
      map.delete(sessionId);
      return null;
    }

    // Refresh LRU order
    map.delete(sessionId);
    map.set(sessionId, entry);

    return structuredClone(entry.state);
  }

  async set(
    sessionId: string,
    state: GreiasSessionState,
    ttlSeconds: number
  ): Promise<void> {
    const map = getSessionMap();
    const now = Date.now();

    if (map.has(sessionId)) {
      map.delete(sessionId);
    } else if (map.size >= MAX_IN_MEMORY_SESSIONS) {
      // Purge expired entries first
      for (const [key, value] of map.entries()) {
        if (now > value.expiresAt) {
          map.delete(key);
        }
      }
      // Evict oldest LRU entry if still at capacity
      if (map.size >= MAX_IN_MEMORY_SESSIONS) {
        const oldestKey = map.keys().next().value;
        if (oldestKey !== undefined) {
          map.delete(oldestKey);
        }
      }
    }

    map.set(sessionId, {
      state: structuredClone(state),
      expiresAt: now + ttlSeconds * 1000,
    });
  }

  async delete(sessionId: string): Promise<void> {
    getSessionMap().delete(sessionId);
  }
}

class UpstashSessionStorageAdapter implements SessionStorageAdapter {
  private readonly redis: Redis;

  constructor(url: string, token: string) {
    this.redis = new Redis({ url, token });
  }

  private buildKey(sessionId: string): string {
    return `${REDIS_KEY_PREFIX}${sessionId}`;
  }

  private buildLockKey(sessionId: string): string {
    return `${REDIS_LOCK_PREFIX}${sessionId}`;
  }

  async get(sessionId: string): Promise<GreiasSessionState | null> {
    try {
      const raw = await this.redis.get<GreiasSessionState | string>(
        this.buildKey(sessionId)
      );
      if (!raw) return null;
      if (typeof raw === "string") {
        return JSON.parse(raw) as GreiasSessionState;
      }
      return raw;
    } catch {
      throw new SessionStorageUnavailableError();
    }
  }

  async set(
    sessionId: string,
    state: GreiasSessionState,
    ttlSeconds: number
  ): Promise<void> {
    try {
      await this.redis.set(this.buildKey(sessionId), state, {
        ex: ttlSeconds,
      });
    } catch {
      throw new SessionStorageUnavailableError();
    }
  }

  async delete(sessionId: string): Promise<void> {
    try {
      await this.redis.del(this.buildKey(sessionId));
    } catch {
      throw new SessionStorageUnavailableError();
    }
  }

  async acquireLock(
    sessionId: string,
    token: string,
    ttlMs: number
  ): Promise<boolean> {
    try {
      const result = await this.redis.set(this.buildLockKey(sessionId), token, {
        nx: true,
        px: ttlMs,
      });
      return result === "OK";
    } catch {
      throw new SessionStorageUnavailableError();
    }
  }

  async releaseLock(sessionId: string, token: string): Promise<void> {
    try {
      await this.redis.eval(
        RELEASE_LOCK_LUA,
        [this.buildLockKey(sessionId)],
        [token]
      );
    } catch {
      // Lock uses a bounded PX TTL; avoid masking the primary operation if Redis blips on release
    }
  }
}

function resolveRedisCredentials(): { url: string; token: string } | null {
  const url =
    process.env.UPSTASH_REDIS_REST_URL?.trim() ||
    process.env.KV_REST_API_URL?.trim();
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ||
    process.env.KV_REST_API_TOKEN?.trim();

  if (url && token) {
    return { url, token };
  }
  return null;
}

export function getStorageBackendMode(): "redis" | "memory" {
  return resolveRedisCredentials() ? "redis" : "memory";
}

function getStorageAdapter(): SessionStorageAdapter {
  if (!globalForSessions.__greiasStorageAdapter) {
    const creds = resolveRedisCredentials();
    globalForSessions.__greiasStorageAdapter = creds
      ? new UpstashSessionStorageAdapter(creds.url, creds.token)
      : new InMemorySessionStorageAdapter();
  }
  return globalForSessions.__greiasStorageAdapter;
}

export async function getSessionState(
  sessionId: string
): Promise<GreiasSessionState | null> {
  return getStorageAdapter().get(sessionId);
}

export async function setSessionState(
  sessionId: string,
  state: GreiasSessionState
): Promise<void> {
  await getStorageAdapter().set(sessionId, state, SESSION_TTL_SECONDS);
}

export async function deleteSessionState(sessionId: string): Promise<void> {
  await getStorageAdapter().delete(sessionId);
}

export async function withSessionLock<T>(
  sessionId: string,
  task: () => Promise<T>
): Promise<T> {
  const locks = getSessionLocks();
  const previous = locks.get(sessionId) ?? Promise.resolve();

  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });

  const chained = previous.then(() => current);
  locks.set(sessionId, chained);

  await previous;
  try {
    const adapter = getStorageAdapter();
    if (!adapter.acquireLock || !adapter.releaseLock) {
      return await task();
    }

    const lockToken = globalThis.crypto.randomUUID();
    const deadline = Date.now() + DISTRIBUTED_LOCK_WAIT_MS;
    let acquired = false;

    while (Date.now() < deadline) {
      acquired = await adapter.acquireLock(
        sessionId,
        lockToken,
        DISTRIBUTED_LOCK_TTL_MS
      );
      if (acquired) break;
      await sleep(25 + Math.floor(Math.random() * 50));
    }

    if (!acquired) {
      throw new SessionLockTimeoutError();
    }

    try {
      return await task();
    } finally {
      await adapter.releaseLock(sessionId, lockToken);
    }
  } finally {
    release();
    if (locks.get(sessionId) === chained) {
      locks.delete(sessionId);
    }
  }
}