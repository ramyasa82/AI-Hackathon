# Visualizations

Standalone visualization **widgets** for WebRTC call logs. Each widget can be opened on its own; a **dashboard** (to be added) will compose multiple widgets on one page.

## Widgets

| Widget | Path | Description |
|--------|------|-------------|
| Call health | `call-health/call-health.html` | Single 0–100 experience score from RTT, loss, jitter |

## Convention

- **One widget per folder** (e.g. `call-health/`, future `metrics-over-time/`, etc.).
- **Input:** WebRTC log JSON exported from the extension (same format as the waterfall viewer): `{ sessionId, participantName?, events: [ { event, data, timestamp, timestampMs, ... } ] }`.
- **Self-contained:** Each widget is a single HTML file (or small set) that loads a log via file input and renders its visualization. The dashboard will later embed or link to these.

## Dashboard (planned)

A dashboard page will aggregate multiple widgets (e.g. call health + metrics over time + event timeline) for a loaded log or set of logs.
