// Standalone per-node run-output panel for the canvas work surface.
//
// Extracted from the inline `.runlog` block in Canvas.tsx (which remains the
// live integration point for now): events are grouped by node label with the
// newest runs first, each event expands to its full untruncated output, and
// the rendered count is capped so a long run log cannot grow the DOM without
// bound. Integration into Canvas.tsx is a later single-owner task; this file
// intentionally touches no other module and adds no CSS (it reuses the
// existing `.runlog` / `.log` / `.hint` class patterns from App.css — see the
// CSS follow-ups noted alongside this component).
import { useId, useState } from "react";
import type { RunEvent } from "../lib/types";

export interface CanvasRunPanelProps {
  /** Run events in chronological order (oldest first), as emitted by the engine. */
  events: RunEvent[];
  /** When provided, a "Clear run output" button is rendered and calls this. */
  onClear?: () => void;
  /** Maximum number of events rendered (the newest ones). Defaults to 100. */
  maxShown?: number;
}

const STATUS_ICON: Record<RunEvent["status"], string> = {
  ok: "✓",
  error: "✗",
  running: "…",
};

interface IndexedEvent {
  event: RunEvent;
  /** Position in the original `events` array; stable React key / expand key. */
  index: number;
}

interface RunGroup {
  label: string;
  items: IndexedEvent[];
}

export default function CanvasRunPanel({ events, onClear, maxShown }: CanvasRunPanelProps) {
  const [expanded, setExpanded] = useState<ReadonlySet<number>>(new Set());
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");

  const total = events.length;
  const cap =
    maxShown === undefined || Number.isNaN(maxShown) ? 100 : Math.max(0, Math.floor(maxShown));
  // Keep the newest `cap` events; older ones fall off the bottom of the panel.
  const visible: IndexedEvent[] = (cap === 0 ? [] : events.slice(-cap)).map((event, i) => ({
    event,
    index: total - (cap === 0 ? 0 : Math.min(cap, total)) + i,
  }));
  const shown = visible.length;

  // Group by node label, newest first: iterate newest-to-oldest so a group's
  // position is set by its most recent event and runs stay newest-first
  // within the group.
  const groups: RunGroup[] = [];
  const groupByLabel = new Map<string, RunGroup>();
  for (let i = visible.length - 1; i >= 0; i--) {
    const item = visible[i];
    const label = item.event.label || item.event.nodeId;
    let group = groupByLabel.get(label);
    if (!group) {
      group = { label, items: [] };
      groupByLabel.set(label, group);
      groups.push(group);
    }
    group.items.push(item);
  }

  const toggle = (index: number) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  return (
    <div className="runlog run-panel">
      {(onClear || shown < total) && (
        <div className="run-panel-head">
          {shown < total && (
            <span className="run-count">
              showing {shown} of {total}
            </span>
          )}
          {onClear && (
            <button type="button" aria-label="Clear run output" onClick={onClear}>
              Clear
            </button>
          )}
        </div>
      )}
      {total === 0 ? (
        <p className="hint">No runs yet</p>
      ) : (
        groups.map((group) => (
          <section key={group.label} className="run-group">
            <div className="run-group-label">
              <b>{group.label}</b>
            </div>
            {group.items.map(({ event, index }) => {
              const isExpanded = expanded.has(index);
              const outputId = `${uid}-run-output-${index}`;
              const output = event.output ?? "";
              return (
                <div key={index} className={`log ${event.status}`}>
                  <span aria-hidden="true">{STATUS_ICON[event.status]}</span>
                  <span className="run-status">{event.status}</span>
                  <button
                    type="button"
                    className="run-toggle"
                    aria-expanded={isExpanded}
                    aria-controls={outputId}
                    onClick={() => toggle(index)}
                  >
                    {isExpanded ? "Hide output" : "Show output"}
                  </button>
                  {event.ms !== undefined && <em>{event.ms}ms</em>}
                  {isExpanded ? (
                    <pre id={outputId} className="run-output">
                      {output}
                    </pre>
                  ) : output ? (
                    <pre className="run-preview">
                      {output.slice(0, 200)}
                      {output.length > 200 ? "…" : ""}
                    </pre>
                  ) : null}
                </div>
              );
            })}
          </section>
        ))
      )}
    </div>
  );
}
