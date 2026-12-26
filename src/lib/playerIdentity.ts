export interface PlayerIdentity {
  playerId: string;
  nickname: string;
  createdAt: number;
}

const DB_NAME = 'cosmos_stock_game_db';
const DB_VERSION = 1;
const STORE_NAME = 'identity';
const RECORD_KEY = 'player';
const FALLBACK_KEY = 'cosmos_player_identity_v1';

function generatePlayerId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `p_${crypto.randomUUID().replace(/-/g, '')}`;
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `p_${hex}`;
}

export function getShortPlayerCode(playerId: string): string {
  const clean = playerId.replace(/^p_/, '').toUpperCase();
  if (clean.length < 8) return clean;
  return `${clean.slice(0, 4)}-${clean.slice(4, 8)}`;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

function readFromIDB(db: IDBDatabase): Promise<PlayerIdentity | null> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(RECORD_KEY);
    req.onsuccess = () => {
      const val = req.result as PlayerIdentity | undefined;
      resolve(val && typeof val.playerId === 'string' ? val : null);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to read IndexedDB'));
  });
}

function writeToIDB(db: IDBDatabase, identity: PlayerIdentity): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(identity, RECORD_KEY);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('Failed to write IndexedDB'));
  });
}

function readFallback(): PlayerIdentity | null {
  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PlayerIdentity;
    return parsed && typeof parsed.playerId === 'string' ? parsed : null;
  } catch {
    return null;
  }
}

function writeFallback(identity: PlayerIdentity): void {
  try {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(identity));
  } catch {
    // ignore storage errors
  }
}

/**
 * Loads the persistent unique player code from IndexedDB.
 * Automatically creates and stores one on first visit.
 */
export async function getOrCreatePlayerIdentity(): Promise<PlayerIdentity> {
  try {
    const db = await openDB();
    const existing = await readFromIDB(db);
    if (existing && /^[a-zA-Z0-9_\-]{16,128}$/.test(existing.playerId)) {
      db.close();
      return existing;
    }

    const legacy = readFallback();
    const created: PlayerIdentity =
      legacy && /^[a-zA-Z0-9_\-]{16,128}$/.test(legacy.playerId)
        ? legacy
        : {
            playerId: generatePlayerId(),
            nickname: '',
            createdAt: Date.now(),
          };

    await writeToIDB(db, created);
    writeFallback(created);
    db.close();
    return created;
  } catch {
    const existing = readFallback();
    if (existing && /^[a-zA-Z0-9_\-]{16,128}$/.test(existing.playerId)) {
      return existing;
    }
    const created: PlayerIdentity = {
      playerId: generatePlayerId(),
      nickname: '',
      createdAt: Date.now(),
    };
    writeFallback(created);
    return created;
  }
}

export async function savePlayerNickname(nickname: string): Promise<PlayerIdentity> {
  const current = await getOrCreatePlayerIdentity();
  const updated: PlayerIdentity = {
    ...current,
    nickname: nickname.trim().slice(0, 16),
  };
  writeFallback(updated);
  try {
    const db = await openDB();
    await writeToIDB(db, updated);
    db.close();
  } catch {
    // fallback already saved
  }
  return updated;
}
