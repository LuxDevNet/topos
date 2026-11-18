import type { Note } from "./types";

const NOTES_KEY = "topos.notes.v1";

function read(): Note[] {
  try {
    const raw = localStorage.getItem(NOTES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function write(notes: Note[]): void {
  localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
}

export function listNotes(): Note[] {
  return read().sort((a, b) => b.updated - a.updated);
}

export function getNote(id: string): Note | undefined {
  return read().find((n) => n.id === id);
}

export function saveNote(note: Omit<Note, "updated"> & { updated?: number }): Note {
  const notes = read();
  const next: Note = { ...note, updated: note.updated ?? Date.now() };
  const idx = notes.findIndex((n) => n.id === next.id);
  if (idx >= 0) notes[idx] = next;
  else notes.push(next);
  write(notes);
  return next;
}

export function deleteNote(id: string): void {
  write(read().filter((n) => n.id !== id));
}

export function searchNotes(query: string): { note: Note; snippet: string; score: number }[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const out: { note: Note; snippet: string; score: number }[] = [];
  for (const note of read()) {
    const body = note.body.toLowerCase();
    const title = note.title.toLowerCase();
    let score = 0;
    if (title.includes(q)) score += 5;
    let pos = body.indexOf(q);
    if (pos >= 0) {
      score += 3;
      while (pos >= 0) {
        score += 1;
        pos = body.indexOf(q, pos + q.length);
      }
      const start = Math.max(0, body.indexOf(q) - 60);
      const end = Math.min(note.body.length, body.indexOf(q) + q.length + 120);
      out.push({ note, snippet: note.body.slice(start, end).replace(/\n/g, " "), score });
    } else if (score > 0) {
      out.push({ note, snippet: note.body.slice(0, 160).replace(/\n/g, " "), score });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

export function highlight(text: string, query: string): string {
  const q = query.trim();
  if (!q) return escapeHtml(text);
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return escapeHtml(text).replace(new RegExp(escaped, "gi"), (m) => `<mark>${m}</mark>`);
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Generic key/value store for settings, schedules, graphs.
export function kvGet<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`topos.${key}`);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function kvSet<T>(key: string, value: T): void {
  localStorage.setItem(`topos.${key}`, JSON.stringify(value));
}
