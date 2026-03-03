# WebRTC Conversation Logger

Chrome extension (Manifest V3) that watches pages for WebRTC activity and builds a timestamped log of the whole conversation: ICE candidates, connection/ICE/signaling state changes, errors, and periodic stats from the WebRTC stats API.

## What gets logged

- **Connection lifecycle**: `connection_created`, `connection_state`, `ice_connection_state`, `signaling_state`, `ice_gathering_state`, `ice_gathering_complete`
- **ICE**: local and remote ICE candidates (full candidate line, `sdpMid`, `sdpMLineIndex`, component, type, address, port, etc.), `ice_candidate_error`
- **SDP**: `set_local_description` / `set_remote_description` (type + SDP), plus any errors
- **Media**: `track` (kind, id, streamId, muted, readyState), `negotiation_needed`
- **Errors**: `error`, `set_local_description_error`, `set_remote_description_error`, `add_ice_candidate_error`, `stats_error`
- **Stats**: periodic `stats` entries (full RTCStatsReport serialized) every 5 seconds per connection, until closed

Every entry has:

- `timestamp` (ISO string) and `timestampMs`
- `event` and `data`
- `connectionId` (per RTCPeerConnection)
- `url` (page URL, added by content script)

## Install

1. Open `chrome://extensions`
2. Turn on **Developer mode**
3. Click **Load unpacked**
4. Select the `webrtc-logger-extension` folder

## Use

**Logging is off by default** so the extension does not affect any site (including Google Meet) until you enable it.

1. **Enable logging**: Open the extension popup and click **Enable logging on this site**. Reload the page so the logger is injected before the page creates WebRTC connections.
2. Use the page as usual (start a call, join a meeting, etc.). Events are buffered in memory.
3. In the popup:
   - **Download log file**: saves `webrtc-log-<date>.json` and `webrtc-log-<date>.txt`.
   - **Clear log**: clears the in-memory log for the current tab.
   - **Disable logging on this site**: turns off injection for this origin (reload to apply).

## Files

- `manifest.json` – Manifest V3, content script + popup + background
- `inject.js` – Injected into the page; wraps `RTCPeerConnection`, captures events and `getStats()`, posts to content script via `postMessage`
- `content.js` – Injects `inject.js`, receives log entries, handles popup requests (getLog / clearLog / getLogCount)
- `popup.html` / `popup.js` – Popup UI: event count, download (JSON + TXT), clear
- `background.js` – Minimal service worker (for future use)

## Limits

- Only connections created **after** the script runs are logged (reload the page after installing or enabling the extension).
- Log is kept in memory only (max 50,000 entries per tab). Use **Download** to persist.
- Stats are sampled every 5 seconds per connection.

## Security / privacy

- No data is sent off-device; logs stay in the tab and in files you choose to save.
- The extension needs `<all_urls>` to inject the logger into any page you visit.
