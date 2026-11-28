import { describe, it, expect, beforeEach } from "vitest";
import {
  appendHistory, clearHistory, dateKey, dateLabel, deriveTopics, filterHistory,
  formatHistoryTime, groupHistory, hostOf, linkCanvas, linkNote, loadActiveProjectId,
  loadHistory, loadProjects, loadTopicNames, newProject, queryKeywords,
  saveActiveProjectId, saveProjects, saveTopicNames,
  type HistoryEntry, type Project,
} from "./history";

const t0 = new Date(2026, 0, 1, 12, 0, 0).getTime();
const hour = 60 * 60 * 1000;

function entry(patch: Partial<HistoryEntry> & { id: string; time: number }): HistoryEntry {
  return { kind: "search", query: "", ...patch };
}

const entries: HistoryEntry[] = [
  entry({ id: "1", query: "Paris hotels", time: t0 }),
  entry({ id: "2", query: "Paris museums", time: t0 + 30 * 60 * 1000 }),
  entry({ id: "3", query: "rust tauri build", time: t0 + 5 * hour }),
  entry({ id: "4", kind: "open", query: "Paris hotels", url: "https://www.example.com/hotels", host: "example.com", provider: "google", time: t0 + 20 * 60 * 1000 }),
];

const projects: Project[] = [
  { id: "p1", name: "Paris trip", createdAt: t0, noteIds: ["n1"], canvasId: "workspace.canvas" },
];

describe("history store and grouping", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("appends newest first, persists, and clears", () => {
    appendHistory(entries[0]);
    appendHistory(entries[1]);
    expect(loadHistory().map((e) => e.id)).toEqual(["2", "1"]);
    clearHistory();
    expect(loadHistory()).toEqual([]);
  });

  it("extracts hosts and ignores malformed URLs", () => {
    expect(hostOf("https://www.example.com/a")).toBe("example.com");
    expect(hostOf("https://sub.example.org")).toBe("sub.example.org");
    expect(hostOf("not a url")).toBe("");
  });

  it("tokenizes queries without stopwords or numbers", () => {
    expect(queryKeywords("The best Paris hotels for 2026")).toEqual(["paris", "hotels"]);
    expect(queryKeywords("a an of")).toEqual([]);
  });

  it("clusters query words locally inside a time window", () => {
    const topics = deriveTopics(entries);
    expect(topics).toHaveLength(2);
    const paris = topics.find((t) => t.keywords.includes("paris"))!;
    expect(paris.entryIds).toEqual(["1", "4", "2"]);
    expect(paris.label.toLowerCase()).toContain("paris");
    const rust = topics.find((t) => t.keywords.includes("rust"))!;
    expect(rust.entryIds).toEqual(["3"]);
  });

  it("test.history.topic.stable: keeps a renamed topic stable when a related search changes its keywords", () => {
    const topics = deriveTopics(entries);
    const paris = topics.find((t) => t.keywords.includes("paris"))!;
    const later = [...entries, entry({ id: "5", query: "Paris restaurants", time: t0 + hour })];
    const groups = groupHistory(later, "topic", {
      topicNames: { [paris.id]: "City break" },
    });
    expect(groups.map((g) => g.label)).toContain("City break");

    const legacy = groupHistory(entries, "topic", {
      topicNames: { [paris.key]: "Legacy city" },
    });
    expect(legacy.map((g) => g.label)).toContain("Legacy city");
  });

  it("groups by date, site, project and renamed topic", () => {
    expect(groupHistory(entries, "date", { now: t0 })[0].label).toBe("Today");

    const sites = groupHistory(entries, "site");
    expect(sites.map((g) => g.label)).toContain("example.com");
    expect(sites.map((g) => g.label)).toContain("No site");

    const withProject = [entries[0], { ...entries[1], projectId: "p1" }];
    const byProject = groupHistory(withProject, "project", { projects });
    expect(byProject.map((g) => g.label)).toEqual(["Paris trip", "No project"]);

    const topics = deriveTopics(entries);
    const renamed = groupHistory(entries, "topic", { topicNames: { [topics[0].key]: "City break" } });
    expect(renamed.map((g) => g.label)).toContain("City break");
  });

  it("filters across query, url, host, provider and project", () => {
    expect(filterHistory(entries, "paris")).toHaveLength(3);
    expect(filterHistory(entries, "example.com")).toHaveLength(1);
    expect(filterHistory(entries, "google")).toHaveLength(1);
    expect(filterHistory(entries, "paris trip", projects)).toHaveLength(0);
    expect(filterHistory([{ ...entries[0], projectId: "p1" }], "paris trip", projects)).toHaveLength(1);
  });

  it("persists projects, active project and topic names", () => {
    saveProjects(projects);
    expect(loadProjects()).toEqual(projects);
    saveActiveProjectId("p1");
    expect(loadActiveProjectId()).toBe("p1");
    saveTopicNames({ paris: "City break" });
    expect(loadTopicNames()).toEqual({ paris: "City break" });
  });

  it("builds projects from notes and a canvas", () => {
    const project = newProject("  Paris trip ", "p1", t0);
    expect(project.name).toBe("Paris trip");
    const withNote = linkNote(project, "n1");
    expect(withNote.noteIds).toEqual(["n1"]);
    expect(linkNote(withNote, "n1")).toBe(withNote);
    expect(linkCanvas(withNote, "workspace.canvas").canvasId).toBe("workspace.canvas");
  });

  it("formats date keys and clock times", () => {
    expect(dateKey(t0)).toBe("2026-01-01");
    expect(dateLabel(t0, t0 + 24 * hour)).toBe("Yesterday");
    expect(formatHistoryTime(t0)).toMatch(/\d{1,2}:\d{2}/);
  });
});
