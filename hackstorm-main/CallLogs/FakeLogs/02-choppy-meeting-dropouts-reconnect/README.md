# Scenario 02: Choppy meeting with dropouts and recovery

Fake WebRTC logs for a **choppy** meeting: 3 participants; one joins late; one has ICE disconnect then reconnect; optional brief connection failure then recovery. Use for testing variable timeline thickness, reconnection, and error/recovery UI.

## Participants (3)

- **Morgan** – Joins first (T+0).
- **Riley** – Joins at T+45s; has **ICE disconnected** at ~T+4m, **reconnected** at ~T+4m30s.
- **Quinn** – Joins late at T+2m; brief **connection_state failed** then new connection / **connected** again.

All leave by ~T+8m. Load all 3 JSON files in hackday-bartjan.html.
