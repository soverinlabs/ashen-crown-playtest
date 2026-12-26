import type { MemoryEntry } from '../sim/royal-memory';
import type { State } from '../sim/types';

type Row = { battle: string; index: number; note: MemoryEntry };
const STASH = 'ashen-crown.pending-observations';

// IndexedDB commits after the function returns. A reload aborts that transaction,
// so the same rows are also written to localStorage before the call returns.
function readStash(): Row[] {
  try {
    const rows = JSON.parse(localStorage.getItem(STASH) ?? '[]');
    if (!Array.isArray(rows)) return [];
    return rows.filter(
      (row) => row && typeof row.battle === 'string' && Number.isInteger(row.index) && row.note,
    );
  } catch {
    return [];
  }
}
function writeStash(rows: Row[]) {
  try {
    if (rows.length) localStorage.setItem(STASH, JSON.stringify(rows));
    else localStorage.removeItem(STASH);
  } catch {
    /* Storage is optional. The IndexedDB copy remains the second store. */
  }
}
function rowKey(row: Row) {
  return row.battle + '\0' + row.index;
}

// A compound key makes retries idempotent. Different tabs append to different battles.
export async function openRoyalArchive() {
  let db: IDBDatabase | undefined;
  let stored: Row[] = [];
  try {
    db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open('ashen-crown.royal-archive', 1);
      open.onupgradeneeded = () =>
        open.result.createObjectStore('observations', { keyPath: ['battle', 'index'] });
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    stored = await new Promise<Row[]>((resolve, reject) => {
      const read = db!.transaction('observations').objectStore('observations').getAll();
      read.onsuccess = () => resolve(read.result);
      read.onerror = () => reject(read.error);
    });
  } catch {
    db = undefined;
  }
  const have = new Set(stored.map(rowKey));
  const pending = readStash().filter((row) => !have.has(rowKey(row)));
  const rows = [...stored, ...pending].sort((a, b) =>
    a.battle < b.battle ? -1 : a.battle > b.battle ? 1 : a.index - b.index,
  );
  const history = rows.map((row) => row.note);
  // Drop only notes this page has already read back from IndexedDB. A commit
  // callback can clear the stash before a reload can see that commit.
  if (stored.length)
    writeStash(readStash().filter((row) => !have.has(rowKey(row))));
  if (db && pending.length) {
    try {
      const tx = db.transaction('observations', 'readwrite');
      const store = tx.objectStore('observations');
      for (const row of pending) store.put(row);
    } catch {
      /* The stash is still there for the next battle. */
    }
  }
  let battle = '',
    committed = 0;
  const queued = new Set<number>();
  return {
    history,
    start() {
      battle = Date.now().toString().padStart(16, '0') + '-' + crypto.randomUUID();
      committed = 0;
      queued.clear();
    },
    save(s: State | undefined) {
      if (!s || s.options.practice) return;
      const notes = s.memory.notes;
      const begin = s.memory.prior;
      const fresh = notes.length - begin;
      for (let i = 0; i < fresh; i++)
        if (!queued.has(i)) {
          queued.add(i);
          history.push(notes[begin + i]);
        }
      const all: Row[] = [];
      for (let i = 0; i < fresh; i++)
        all.push({ battle, index: i, note: notes[begin + i] });
      const earlier = readStash().filter((row) => row.battle !== battle);
      writeStash([...earlier, ...all]);
      const rows = all.filter((row) => row.index >= committed);
      if (!db || !rows.length) return;
      const battleId = battle;
      const mark = fresh;
      try {
        const tx = db.transaction('observations', 'readwrite');
        const store = tx.objectStore('observations');
        for (const row of rows) store.put(row);
        tx.oncomplete = () => {
          if (battleId !== battle) return;
          committed = Math.max(committed, mark);
        };
      } catch {
        /* The stash already holds the letter. The next save tries IndexedDB again. */
      }
    },
  };
}
