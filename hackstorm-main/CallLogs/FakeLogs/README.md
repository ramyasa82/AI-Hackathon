# Fake WebRTC call logs

Synthetic meeting logs for testing the hackday frontend (hackday-bartjan.html, waterfall viewer, etc.). Same JSON shape as WebRTC Logger exports. Load up to 4 files per scenario in the viewer.

## Scenarios

| Folder | Description | Participants | Use case |
|--------|-------------|--------------|----------|
| **01-smooth-standup-four-participants** | Clean standup, no errors | Alex, Sam, Jordan, Casey (4) | Full timeline, 4 participants, codecs, orderly join/leave |
| **02-choppy-meeting-dropouts-reconnect** | Dropouts and recovery | Morgan, Riley, Quinn (3) | Variable thickness, ICE disconnect→reconnect, brief failure→recovery |
| **03-quick-meeting-one-failure** | Terrible meeting | Taylor, Dakota, Jamie (3) | Latency, packet loss, jitter, permission errors, connection failures |

## How to use

1. Open `hackday-bartjan.html` in a browser.
2. Click **Load log files** and select 1–4 `.json` files from one scenario folder.
3. View the condensed timeline, codecs, and drill down to events.

Each scenario folder contains a `README.md` with more detail and the exact log filenames.

## Regenerating logs

Logs are built from a real WebRTC log so they have the same event types and data shape. To regenerate:

```bash
node CallLogs/FakeLogs/generate-rich-logs.mjs
```

Optional: pass a different template log as the first argument; default is `CallLogs/webrtc-log-2026-03-03T13-33-38-514Z-Bart-Jan.json`.
