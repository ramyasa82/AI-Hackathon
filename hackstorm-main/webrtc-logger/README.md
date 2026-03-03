# WebRTC Conversation Logger

**This folder is the latest build — load this folder in Chrome (Load unpacked).**

Chrome extension (Manifest V3) that watches pages for WebRTC activity and builds a timestamped log of the whole conversation: ICE candidates, connection/ICE/signaling state changes, errors, and periodic stats from the WebRTC stats API.

## What gets logged

- **Connection lifecycle**: `connection_created`, `connection_state`, `ice_connection_state`, `signaling_state`, `ice_gathering_state`, `ice_gathering_complete`
- **ICE**: local ICE candidates (full line, `address`, `port`, `sdpMid`, component, type, etc.); remote ICE candidates with parsed **`remoteAddress`** and **`remotePort`** when available; `ice_candidate_error`
- **SDP**: `set_local_description` / `set_remote_description` (type + SDP), plus any errors
- **Media**: `track` (kind, id, streamId, muted, readyState), **`track_ended`**, **`track_muted`** / **`track_unmuted`**, `negotiation_needed`
- **Errors**: `error`, `stats_error`
- **Stats**: periodic `stats` (full RTCStatsReport) and **`stats_summary`** every 5 s per connection. Summary includes:
  - **Inbound**: resolution (`frameWidth`, `frameHeight`), `framesPerSecond`, `bytesReceived`, `packetsLost`, `jitter`, `roundTripTime` (where available)
  - **Outbound**: resolution, `bytesSent`, `framesSent`, `packetsSent`, `packetsLost` (when provided by the implementation)
  - **Candidate pair**: `currentRoundTripTime`, `availableOutgoingBitrate`, `availableIncomingBitrate`, `bytesSent` / `bytesReceived`

Every entry has:

- `timestamp` (ISO string) and `timestampMs`
- `event` and `data`
- `connectionId` (per RTCPeerConnection)
- `url` (page URL, added by content script)
- **`sessionId`** (stable per tab/session so one export = one “view” of the call)

## Install

**Hint:** For best compatibility with Manifest V3 and WebRTC APIs, use [Chrome Beta](https://www.google.com/chrome/beta/) (you can install it alongside stable Chrome).

1. Open `chrome://extensions`
2. Turn on **Developer mode**
3. Click **Load unpacked**
4. Select this folder: **`webrtc-logger`**

## Use

Logging runs automatically on all sites, including Google Meet (same additive-only pattern as ir-webrtc-monitoring-poc).

1. Use any WebRTC page as usual (start a call, join a meeting, etc.). Events are buffered in memory.
2. **Multi-user correlation**: Set an optional **Meeting / correlation ID** in the popup (e.g. “Standup 2026-03-02”). If every participant uses the same ID and exports, logs can be grouped by `meetingCorrelationId` and compared by `sessionId` (one per participant/tab).
3. In the popup:
   - **Download log file**: saves `webrtc-log-<date>.json` and `webrtc-log-<date>.txt`. The JSON includes top-level `sessionId`, `meetingCorrelationId`, `url`, `exportedAt`, and `events`.
   - **Clear log**: clears the in-memory log for the current tab.

## Files

- `manifest.json` – Manifest V3, content script + popup + background
- `inject.js` – Injected into the page; wraps `RTCPeerConnection`, captures events and `getStats()`, posts to content script via `postMessage`
- `content.js` – Injects `inject.js`, forwards log entries to the background script
- `popup.html` / `popup.js` – Popup UI: event count, download (JSON + TXT), clear (talks to background)
- `background.js` – Holds log per tab (survives page reload), answers getLog / getLogCount / clearLog

## Limits

- Only connections created **after** the script runs are logged (reload the page after installing or enabling the extension).
- Log is kept in the **background script per tab** (max 50,000 entries per tab), so it **survives page reloads** (e.g. if you cancel a meeting and the page reloads, you can still open the popup and download the log). Use **Download** to save to a file. Log for a tab is discarded when the tab is closed.
- Stats are sampled every 5 seconds per connection.

## Events impacting user experience (what we log)

| Area | Logged | Notes |
|------|--------|--------|
| **Resolution (remote)** | `stats_summary.inbound[].frameWidth/Height`, `framesPerSecond` | Per inbound stream; reflects what is actually decoded. |
| **Bit rate** | `stats_summary`: `bytesReceived`/`bytesSent` (and in full `stats`), `availableIncomingBitrate`/`availableOutgoingBitrate` on candidate-pair | Bitrate over time = delta bytes / delta time between two `stats_summary` samples. |
| **Peer IPs** | Local: `ice_candidate_local.address`/`port`. Remote: `ice_candidate_remote.remoteAddress`/`remotePort` (parsed from candidate string) | With SFU (e.g. Meet), “remote” is the server, not the other participant’s client. |
| **RTT / loss / jitter** | `stats_summary.inbound[].jitter`, `roundTripTime`; `packetsLost`; `candidatePairs[].currentRoundTripTime` | Quality indicators. |
| **Mute / leave** | `track_muted` / `track_unmuted`, `track_ended` | Mute/unmute and track end (e.g. participant left). |

## What might have been missed (limits and caveats)

- **Participant count from SDP**: The first SDP answer from an SFU can list multiple recvonly streams (slots). We log one `track` per stream; that does **not** guarantee that many participants were present—only that many streams were in the SDP.
- **Screen share vs camera**: We don’t distinguish; both are video tracks. The full `stats` report may expose `mediaSource` (e.g. screen vs camera) where the implementation provides it.
- **Codec in use**: Present in the full `stats` (e.g. `codecId` and codec stats), not always summarized in `stats_summary`.
- **Connection close**: We log `connection_state` and `ice_connection_state` (including `closed`). If you export the log **before** leaving the call, “meeting closed” will not appear.
- **Per-second bitrate**: We log bytes and timestamps; compute bitrate as `(bytes2 - bytes1) / (time2 - time1)` from consecutive `stats_summary` or `stats` events.
- **Correlation across users**: Use the same **Meeting / correlation ID** for all participants and export after the call; correlate by `sessionId` (one per export) and `meetingCorrelationId` (same for the same meeting).

## Security / privacy

- No data is sent off-device; logs stay in the tab and in files you choose to save.
- The extension needs `<all_urls>` and `storage` (for the optional meeting correlation ID) and injects into any page you visit.
