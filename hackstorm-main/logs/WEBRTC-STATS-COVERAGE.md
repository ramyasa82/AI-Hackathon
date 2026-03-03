# WebRTC stats API – what we capture

## Full capture (already in place)

The extension logs the **entire** `RTCStatsReport` in each `stats` event via `statsReportToObject()`. So every stat type and every property that Chrome exposes is already stored in the raw log. Nothing is dropped at capture time.

The **summary** (`stats_summary`) is a reduced set we use for the waterfall and graphs. Below is what was missing from the summary and what was added.

---

## Stats types we summarize

| Type | In summary? | Notes |
|------|-------------|--------|
| **inbound-rtp** | ✅ | Inbound RTP (received); we had core fields, added framesDropped, keyFramesDecoded, packetsDiscarded, nackCount, pliCount, firCount, jitterBufferDelay. |
| **outbound-rtp** | ✅ | Outbound RTP (sent); we had core fields, added targetBitrate, qualityLimitationReason, framesEncoded, keyFramesEncoded, nackCount, pliCount, firCount, totalPacketSendDelay. |
| **candidate-pair** | ✅ | Only `state === 'succeeded'`; currentRoundTripTime, bitrates, bytes. |
| **remote-inbound-rtp** | ✅ (added) | Remote’s view of *our* outbound stream (from RTCP RR): roundTripTime, fractionLost. Useful for “what does the other side see?”. |
| **remote-outbound-rtp** | ✅ (added) | Remote’s outbound (from RTCP SR): roundTripTime. |
| **media-source** | ✅ (added) | Local capture: audioLevel, width/height, frames, framesPerSecond (before encoding). Explains “capture vs encode” differences. |
| **transport** | ✅ (added) | Transport-level bytes/packets sent and received (DTLS/ICE). |
| **codec** | ✅ (added) | payloadType, mimeType, clockRate, channels, sdpFmtpLine. Useful for debugging codec/format issues. |
| **peer-connection** | ❌ | dataChannelsOpened/Closed – only relevant if you use data channels. |
| **data-channel** | ❌ | Per-channel stats – same as above. |
| **local-candidate** / **remote-candidate** | ❌ | We already log candidates via ICE events; stats add more detail but duplicate a lot. |
| **certificate** | ❌ | Certificate info – rarely needed for call quality. |
| **media-playout** | ❌ | Audio playout delay/synthesis – “at risk” in spec, not always implemented. |

---

## Useful fields we added to the summary

- **Inbound:** framesDropped, keyFramesDecoded, packetsDiscarded, nackCount, pliCount, firCount, jitterBufferDelay (and existing: packetsReceived, packetsLost, jitter, roundTripTime, bytesReceived, resolution, framesDecoded, etc.).
- **Outbound:** targetBitrate, qualityLimitationReason, qualityLimitationDurations, framesEncoded, keyFramesEncoded, nackCount, pliCount, firCount, totalPacketSendDelay (and existing: packetsSent, bytesSent, packetsLost, resolution, framesSent, etc.).
- **remote-inbound-rtp:** roundTripTime, fractionLost (remote’s reported loss for our stream).
- **remote-outbound-rtp:** roundTripTime.
- **media-source:** kind, trackIdentifier, audioLevel, totalAudioEnergy, totalSamplesDuration (audio); width, height, frames, framesPerSecond (video).
- **transport:** packetsSent, packetsReceived, bytesSent, bytesReceived.
- **codec:** payloadType, mimeType, clockRate, channels, sdpFmtpLine.

---

## Not in summary (but in full `stats` log)

If you need them, they’re in the raw `stats` events; you can parse them when analyzing the log:

- **Hardware / implementation:** decoderImplementation, encoderImplementation, powerEfficientDecoder, powerEfficientEncoder (only when “exposing hardware” is allowed).
- **Detailed video quality:** qpSum, totalDecodeTime, totalEncodeTime, freezeCount, totalFreezesDuration, pauseCount, totalPausesDuration, totalCorruptionProbability, psnrSum (when exposed).
- **Retransmissions / FEC:** retransmittedPacketsReceived/Sent, retransmittedBytesReceived/Sent, fecPacketsReceived, fecBytesReceived, rtxSsrc, fecSsrc.
- **Audio:** concealedSamples, concealmentEvents, totalPlayoutDelay (media-playout), echoReturnLoss, echoReturnLossEnhancement (audio source).
- **Other:** lastPacketReceivedTimestamp, estimatedPlayoutTimestamp, headerBytesReceived/Sent, scalabilityMode, active, mid, remoteId, localId, etc.

For any stat, the full report in the `stats` event is the source of truth; the summary is a convenience subset for the UI and lightweight analysis.
