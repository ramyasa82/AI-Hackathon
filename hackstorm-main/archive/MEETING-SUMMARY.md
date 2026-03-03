# WebRTC Meeting Log Analysis

**Meeting URL:** https://meet.google.com/hmi-ibtx-rjw  
**Log file:** webrtc-log-2026-03-02T08-38-28-110Z  
**Exported:** 2026-03-02T08:38:28Z  
**Total events:** 200  

---

## Short summary

Single **Google Meet** call over **~10 minutes 42 seconds** (08:27:42 → 08:38:24 UTC). One main peer connection carried **audio and video** (send + receive) and a **data channel**, with **ice-lite** on the server side. The client sent an **offer** (audio + video + datachannel), received an **answer** from Google’s SFU, then went through **four renegotiations** (offer/answer) as the session evolved. **ICE reached “connected” in under 1 second**; no ICE or connection errors in the log. **Three remote audio tracks** were received (streamIds 6666, 6667, 6668), consistent with **three remote participants**. Stats were sampled every ~5 s; RTCStatsReport entries in the log failed to serialize (browser API returns non-iterable values for some stats), but signaling and media flow were healthy.

---

## Timeline (UTC)

| Time (UTC)     | Event |
|----------------|--------|
| **08:27:42.134** | Logger attached on meet.google.com. |
| **08:27:42.328** | First RTCPeerConnection created (id: uz2b0laoz). |
| **08:27:42.346** | Second RTCPeerConnection created (id: 0rv3yyhev) with config: `bundlePolicy: max-bundle`, `sdpSemantics: unified-plan`, optional screencast/DSCP. |
| **08:27:42.484** | Negotiation needed (0rv3yyhev). |
| **08:27:42.658** | **Offer** set as local description: audio (sendonly), video (sendonly), application (SCTP datachannel). |
| **08:27:42.667** | **Answer** set as remote description (server: ice-lite, IPv6 `::`). |
| **08:27:42.669–670** | ICE gathering → signaling **stable**. |
| **08:27:42.674–675** | Local ICE candidates: host 10.44.255.117:53554, 10.44.255.70:64440. |
| **08:27:42.677–678** | Second offer/answer exchange (renegotiation). |
| **08:27:42.703** | **Three remote audio tracks** received (muted, live): streamIds 6666, 6667, 6668 → **3 remote participants**. |
| **08:27:42.707** | Remote ICE candidates from Google (74.125.250.x:3478, 19305, TCP 443). |
| **08:27:42.867–872** | ICE **checking** → **connected**; connection state **connecting** → **connected**; ICE gathering **complete**. |
| **08:27:43.221** | Third offer/answer (renegotiation). |
| **08:27:47** onward | **Stats** sampled every ~5 s (report serialization failed; connection stayed up). |
| **~08:28:xx – 08:38:xx** | Further **renegotiations** (offer/answer) at 08:28:xx, 08:28:xx, 08:38:xx; additional **video tracks** and **remote ICE**; signaling repeatedly returns to **stable**. |
| **08:38:24.348** | Last **set_remote_description** (answer with extra audio mids 3–5 and inactive video mids 6, 8, 9). |
| **08:38:24.350** | Last event: signaling **stable**. |

---

## Technical notes

- **Media:** Audio (Opus, RED), video (VP8/VP9/AV1/H.265), SCTP datachannel; BUNDLE 0,1,2 (then 3,4,5 after renegotiations).
- **ICE:** Local host candidates (private network); remote side Google (74.125.250.x). No `ice_candidate_error` or connection failures.
- **Stats:** The log’s `stats` events show `_serializeError: "TypeError: value.forEach is not a function"` because Chrome’s RTCStatsReport can expose non-iterable values for some entries; the call itself was stable.

---

## When participants (or their media) appeared

| Time (UTC)     | Event |
|----------------|--------|
| **08:27:42.703** | **3 remote audio tracks** received (streamIds 6666, 6667, 6668). First time we see remote participants — either **3 people already in the room** when you joined, or they joined in the same moment as the first answer. |
| **08:32:26.043** | **2 video tracks** (streamIds 3604194179, null). **~4 min 43 s** into the call — either 2 participants turned on video or 2 new participants with video. |
| **08:33:39.664** | **1 video track** (streamId 1329599394). **~5 min 57 s** in — one more video stream. |
| **08:35:00.337** | **1 video track** (streamId null). **~7 min 18 s** in — one more video stream. |

So: **3 participants** are visible from the start (audio only at 08:27:42). **Video** appears in stages at ~4:43, ~5:57, and ~7:18 into the call. The log does not distinguish “new participant” from “existing participant turned on video.”

---

## Why the log didn't match the real meeting flow

**Actual flow (from you):** 1 participant at start → participant 2 joined → participant 3 joined → participant 3 left → participant 2 left → meeting closed.

**What the logger showed:** 3 audio tracks at start, then video tracks later; no leaves; no meeting end.

**Reasons the logger missed this:**

1. **We only log when a track is added, not when it ends**  
   The extension listens for the `track` event (fired when a new track is added to the connection). It does **not** listen for `track.onended` when a track stops. So when a participant leaves and their track is stopped, we **never log that**. We can't see "participant left" from the current log.

2. **First SDP answer can expose multiple streams at once (SFU)**  
   With Google Meet's SFU, the first answer from the server can already contain **multiple recvonly audio streams** (e.g. three m=audio lines with streamIds 6666, 6667, 6668). When the client calls `setRemoteDescription(answer)`, the browser fires one `track` event **per stream in the SDP**, even if only one of those streams is actually carrying a participant. So we saw **3 track events at 08:27:42** because the SDP had 3 streams, not because 3 people were in the room. The logger can't tell "slot in SDP" from "real participant."

3. **We never saw the meeting end**  
   The log has no `connection_state: "closed"` or `ice_connection_state: "closed"`. So either the log was exported **before** you left the call, or the tab was closed before those state changes were logged. Without that, we can't see "meeting closed" in the log.

**What would need to change in the logger:**  
Log **track ended** (e.g. listen to `track.onended` and emit a `track_ended` event with track id/streamId) so participant leaves are visible. Optionally ensure **connection_state** and **ice_connection_state** are logged when they go to `"closed"` so meeting end is visible. We still can't infer "exactly N participants at start" from SDP alone when the server pre-allocates streams.

---

## Conclusion

One Google Meet call, **~10 m 42 s**, one dominant peer connection, **3 remote audio participants**, multiple renegotiations for media changes, and a **stable** ICE and connection state with no errors in the captured log. The logger's view didn't match the real join/leave flow because it doesn't log track removal/ended or connection closed, and it interprets every stream in the first SDP answer as a participant.
