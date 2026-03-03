# Hackstorm

WebRTC Logger extension and waterfall viewer (All Eyes On Colab), plus ThousandEyes context.

## Current / in use

- **Extension (load in Chrome):** `webrtc-logger/`
- **Waterfall viewer:** `webrtc-waterfall.html` or `logs/webrtc-waterfall.html` (v1.0.1)
- **Logs and meeting docs:** `logs/`

## Visualizations (widgets → dashboard)

The **`visualizations/`** folder holds standalone visualization widgets; a dashboard will compose these later.

- **Call health:** `visualizations/call-health/call-health.html` — single 0–100 experience score (RTT, loss, jitter)

## Archive

The **`archive/`** folder holds older versions and unused copies:

- **Older extension snapshots:** `webrtc-logger-2026-03-01`, `webrtc-logger-extension`, `webrtc-logger-extension-2026-03-01`
- **Meeting summaries and log exports:** `MEETING-SUMMARY.md`, `webrtc-log-*.json`, `webrtc-log-*.txt`

## Docs

- **prompts for omer.md** — Summary of all prompts and outcomes for this project
- **CONTENT-ANALYSIS.md** — Layout, decisions, and artifact roles
- **WORKFLOW.md** — Version control and multi-collaborator workflow
- **WEBRTC-STATS-COVERAGE.md**, **MEETING-TIMELINE.md** — WebRTC stats and meeting timeline
