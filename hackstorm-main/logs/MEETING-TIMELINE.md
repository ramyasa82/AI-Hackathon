# Meeting Timeline

**Log file:** webrtc-log-2026-03-02T11-35-28-610Z  
**Meeting URL:** https://meet.google.com/xun-gorq-ijr  
**Session ID:** opd0z406i-5hw9kzc  
**Exported:** 2026-03-02T11:35:28.610Z  
**Total events:** 1,135  

**Note:** This export combines events from multiple tabs (warmup, Meet landing, meeting room). The timeline below focuses on the meeting room (xun-gorq-ijr). All times UTC.

---

## Summary

- **Call duration (captured):** ~44 minutes (10:51:26 → 11:35:28 UTC).
- **Main peer connection:** `o1ati1lgp` (single connection to Google’s SFU for the call).
- **Media:** Audio (3 remote slots from start), video (2 remote tracks from ~11:01; later changes).
- **ICE:** Connected in &lt;1 s; local host candidates (10.44.255.117, 10.44.255.70), remote server 74.125.250.240 / 74.125.250.130.
- **Connection state:** Remained `connected`; no `closed` in log (export likely before leaving the call).

---

## Timeline of relevant events (UTC)

| Time (UTC)     | Event |
|----------------|--------|
| **10:51:26.853** | Logger attached on meeting page (xun-gorq-ijr). |
| **10:51:27.025** | First RTCPeerConnection created (id: g1zrebsef). |
| **10:51:27.043** | Main RTCPeerConnection created (id: o1ati1lgp), config: bundlePolicy max-bundle, sdpSemantics unified-plan. |
| **10:51:27.223** | Negotiation needed. |
| **10:51:27.402** | **Offer** set as local description (audio sendonly, video sendonly, datachannel). |
| **10:51:27.414** | **Answer** set as remote description (SFU, ice-lite). |
| **10:51:27.415** | Signaling **stable**; ICE gathering started. |
| **10:51:27.418–419** | Local ICE candidates: 10.44.255.117:55829, 10.44.255.70:55715. |
| **10:51:27.421** | Second offer (renegotiation: BUNDLE 0–5, 3 recvonly audio mids). |
| **10:51:27.426** | Second answer set as remote description. |
| **10:51:27.453** | **Three remote audio tracks** received (streamIds 6666, 6667, 6668). |
| **10:51:27.457** | Remote ICE candidates: 74.125.250.240:3478, :19305; 74.125.250.130:19305 (TCP), :443 (ssltcp). |
| **10:51:27.606** | ICE connection state **checking**. |
| **10:51:27.608** | ICE connection state **connected**. |
| **10:51:27.615** | Connection state **connecting** → **connected**; ICE gathering **complete**. |
| **10:51:28.196** | Third offer (renegotiation). |
| **10:51:28.205** | Third answer; signaling **stable**. |
| **10:51:32.046** | First **stats_summary**: outbound audio + video (320×180, ~30 fps); RTT ~9 ms; available bitrate ~870 kbps. |
| **10:51:37** onward | Stats and stats_summary every ~5 s. |
| **11:01:03.907** | Renegotiation: offer with extra recvonly video (mids 6, 7). |
| **11:01:03.913** | Answer set; signaling **stable**. |
| **11:01:03.918** | **Two remote video tracks** received (streamIds 3200262313, null). |
| **11:01:04.060** | **track_unmuted** (video, streamId 3200262313). |
| **11:14:31.252** | **track_ended** (video, id 300993a3…). |
| **11:14:32.559** | **New video track** (id face6132…, streamId 3598666316). |
| **11:29:33.710** | **track_ended** (video, streamId 3598666316). |
| **11:29:33.710** | **New video track** (id 309a615e…, streamId null). |
| **11:29:33.728** | **track_ended** (video, id 309a615e…). |
| **11:34:42.670** | **track_ended** (video, id e827046c…, streamId 3200262313). |
| **11:35:28.610** | Log exported (no connection_state **closed** in log). |

---

## Media and quality (from stats_summary)

- **Outbound (you → SFU):** Audio (Opus), video 320×180 @ ~30 fps (AV1), target bitrate 256 kbps (video).
- **Inbound:** No inbound RTP in first stats_summary (SFU recvonly slots; actual inbound may appear in later stats).
- **Transport:** Selected candidate pair RTT ~9 ms; available outgoing bitrate ~870 kbps; bytes sent/received increase over time.

---

## Participant / track interpretation

- **10:51:27** – Three audio tracks (6666, 6667, 6668) appear with the first answer; these are SFU recvonly slots, not necessarily three participants yet.
- **11:01:03** – Two video tracks appear (3200262313, one without streamId); one unmuted shortly after → consistent with remote participants with video.
- **11:14:31** – One video track ends; ~1 s later a new video track (3598666316) starts → possible participant leave/rejoin or stream switch.
- **11:29:33** – Video track 3598666316 ends; brief new video track then ends → possible participant left.
- **11:34:42** – Video track 3200262313 ends → likely the other video participant left; export shortly after.

The log does not contain `connection_state: closed` or `ice_connection_state: closed`, so the call may still have been active at export time.
