# Scenario 03: Quick meeting with one failure (TERRIBLE)

Fake WebRTC logs for a **really bad** meeting: high latency, packet loss, jitter, connection drops, and permission/device errors. Use for testing error handling and “worst case” UI.

## Participants (3)

- **Taylor** – Joins first; mic permission denied; ICE disconnect → reconnect; terrible stats; then connection fails.
- **Dakota** – Joins late; very high latency/packet loss in stats; ICE disconnect → reconnect; connection eventually fails.
- **Jamie** – Camera permission error; connects; high jitter/loss in stats; track drops; connection fails.

## Events to expect

- `ice_connection_state`: disconnected, connected, **failed**
- `connection_state`: **failed**, closed
- `track_ended` (stream drops)
- `stats` with bad metrics: high roundTripTime (1.5–3+ s), high packetsLost, high jitter
- `media_error` / permission-style errors (camera/mic denied)

Load all 3 JSON files in hackday-bartjan.html to see the condensed “terrible” timeline.
