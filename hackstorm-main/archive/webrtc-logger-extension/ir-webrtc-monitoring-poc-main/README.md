# ir-webrtc-monitoring-poc

## Owners: internet-research

## Description

Proof of concept for WebRTC monitoring using a Chrome extension
=======

A Chrome extension that detects WebRTC-based calls across all browser tabs and displays real-time network metrics (latency, jitter, packet loss) for each media flow.

## Features

- **Automatic Detection**: Detects WebRTC calls on any tab automatically
- **Real-time Metrics**: Collects and displays:
  - **Latency** (Round Trip Time) in milliseconds
  - **Packet Jitter** in milliseconds
  - **Packet Loss** percentage
- **Multi-tab Support**: Monitors WebRTC calls across all browser tabs simultaneously
- **Flow-based Display**: Shows separate metrics for audio and video flows (inbound/outbound)
- **Color-coded Indicators**: Visual indicators for metric quality (green/yellow/red)

## Installation

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable "Developer mode" (toggle in top right)
3. Click "Load unpacked"
4. Select this directory (`ir-3157-plugin-poc`)
5. The extension icon should appear in your toolbar

## Usage

1. Start a WebRTC call in any browser tab (e.g., Google Meet, Zoom Web, Jitsi)
2. Click the WebRTC Monitor extension icon in the toolbar
3. View real-time metrics for all active WebRTC calls across all tabs
4. Metrics update automatically every 2 seconds

## File Structure

- `manifest.json` - Extension configuration (Manifest V3)
- `background.js` - Service worker that coordinates data from all tabs
- `content.js` - Content script that intercepts RTCPeerConnection and collects stats
- `popup.html` - Popup UI structure
- `popup.js` - Popup logic for displaying metrics
- `styles.css` - Styling for the popup interface
- `icons/` - Extension icons (16x16, 48x48, 128x128)

## How It Works

1. **Detection**: The content script intercepts `RTCPeerConnection` constructor calls on all pages
2. **Monitoring**: When a connection becomes active, it polls `getStats()` every 1.5 seconds
3. **Metrics Extraction**: Extracts latency, jitter, and packet loss from WebRTC stats reports
4. **Aggregation**: Background service worker aggregates metrics from all tabs
5. **Display**: Popup UI displays metrics organized by tab and flow type

## Technical Details

### Metrics Sources

- **Latency**: `remote-inbound-rtp.roundTripTime` or `remote-inbound-rtp.currentRoundTripTime`
- **Jitter**: `inbound-rtp.jitter` (converted from seconds to milliseconds)
- **Packet Loss**: Calculated as `(packetsLost / (packetsLost + packetsReceived)) * 100`

### Metric Thresholds

- **Latency**: Good < 100ms, Warning < 200ms, Bad > 200ms
- **Jitter**: Good < 30ms, Warning < 50ms, Bad > 50ms
- **Packet Loss**: Good < 1%, Warning < 3%, Bad > 3%

## Development

### Regenerating Icons

If you need to regenerate the icons:

1. Use `generate-icons.html` - Open in a browser and download the generated icons
2. Use `create-icons.py` - Run `python3 create-icons.py` to generate icons programmatically

## Testing

Test the extension with:
- Google Meet
- Zoom Web
- Jitsi Meet
- Any WebRTC-based video/audio calling application

Compare metrics with Chrome's built-in WebRTC internals page: `chrome://webrtc-internals`

## Permissions

The extension requires:
- `activeTab` - To access active tab information
- `tabs` - To monitor all tabs
- `storage` - To store metrics data
- `<all_urls>` - To inject content scripts on all pages

## Browser Compatibility

- Chrome/Chromium (Manifest V3)
- Edge (Chromium-based)

## Screenshots

![Screenshot of WebRTC Metrics Popup](./screenshots/popup.png)
![Screenshot of WebRTC Metrics in console](./screenshots/console.png)
