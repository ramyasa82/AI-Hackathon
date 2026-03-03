/**
 * Injected into page context — same pattern as ir-webrtc-monitoring-poc.
 * No instance method overrides; only event listeners + getStats. Prototype hooks for SDP/candidates return same value.
 */
(function () {
  'use strict';

  if (window.self !== window.top) return;
  if (window.__webrtcLoggerInjected) return;
  window.__webrtcLoggerInjected = true;

  const OriginalPC = window.RTCPeerConnection || window.webkitRTCPeerConnection;
  if (!OriginalPC) return;

  const MESSAGE_TYPE = 'WEBRTC_LOGGER';
  const connectionIds = new WeakMap();

  function send(payload) {
    try {
      window.postMessage({ type: MESSAGE_TYPE, source: 'webrtc-logger-inject', payload }, '*');
    } catch (e) {
      console.warn('[WebRTC Logger] postMessage failed', e);
    }
  }

  function ts() {
    return new Date().toISOString();
  }

  function connectionId() {
    return Math.random().toString(36).slice(2, 11);
  }

  function safeSerialize(obj) {
    try {
      if (obj === null || obj === undefined) return obj;
      return JSON.parse(JSON.stringify(obj));
    } catch (e) {
      return undefined;
    }
  }

  function statsEntryToObject(value) {
    const entry = {};
    try {
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        for (const k in value) {
          if (Object.prototype.hasOwnProperty.call(value, k)) {
            const v = value[k];
            if (v !== undefined && typeof v !== 'function') entry[k] = v;
          }
        }
      }
    } catch (e) {
      return { _serializeError: String(e) };
    }
    return entry;
  }

  function statsReportToObject(report) {
    const out = {};
    try {
      if (!report || typeof report.forEach !== 'function') return out;
      report.forEach(function (value, key) {
        try {
          out[key] = statsEntryToObject(value);
        } catch (e) {
          out[key] = { _serializeError: String(e) };
        }
      });
    } catch (e) {
      return { _error: String(e) };
    }
    return out;
  }

  function buildStatsSummary(report) {
    const summary = {
      inbound: [],
      outbound: [],
      candidatePairs: [],
      remoteInboundRtp: [],
      remoteOutboundRtp: [],
      mediaSources: [],
      transport: [],
      codecs: [],
      at: ts()
    };
    try {
      if (!report || typeof report.forEach !== 'function') return summary;
      report.forEach(function (value) {
        if (!value || typeof value !== 'object') return;
        const type = value.type;
        if (type === 'inbound-rtp') {
          summary.inbound.push({
            ssrc: value.ssrc,
            kind: value.kind || value.mediaType,
            trackId: value.trackId,
            frameWidth: value.frameWidth,
            frameHeight: value.frameHeight,
            framesPerSecond: value.framesPerSecond,
            framesDecoded: value.framesDecoded,
            keyFramesDecoded: value.keyFramesDecoded,
            framesDropped: value.framesDropped,
            bytesReceived: value.bytesReceived,
            packetsReceived: value.packetsReceived,
            packetsLost: value.packetsLost,
            packetsDiscarded: value.packetsDiscarded,
            jitter: value.jitter,
            roundTripTime: value.roundTripTime,
            jitterBufferDelay: value.jitterBufferDelay,
            nackCount: value.nackCount,
            pliCount: value.pliCount,
            firCount: value.firCount,
            totalProcessingDelay: value.totalProcessingDelay,
          });
        } else if (type === 'outbound-rtp') {
          summary.outbound.push({
            ssrc: value.ssrc,
            kind: value.kind || value.mediaType,
            trackId: value.trackId,
            frameWidth: value.frameWidth,
            frameHeight: value.frameHeight,
            framesPerSecond: value.framesPerSecond,
            framesSent: value.framesSent,
            framesEncoded: value.framesEncoded,
            keyFramesEncoded: value.keyFramesEncoded,
            bytesSent: value.bytesSent,
            packetsSent: value.packetsSent,
            packetsLost: value.packetsLost,
            targetBitrate: value.targetBitrate,
            qualityLimitationReason: value.qualityLimitationReason,
            qualityLimitationDurations: value.qualityLimitationDurations,
            qualityLimitationResolutionChanges: value.qualityLimitationResolutionChanges,
            nackCount: value.nackCount,
            pliCount: value.pliCount,
            firCount: value.firCount,
            totalPacketSendDelay: value.totalPacketSendDelay,
          });
        } else if (type === 'candidate-pair' && value.state === 'succeeded') {
          summary.candidatePairs.push({
            localCandidateId: value.localCandidateId,
            remoteCandidateId: value.remoteCandidateId,
            currentRoundTripTime: value.currentRoundTripTime,
            availableOutgoingBitrate: value.availableOutgoingBitrate,
            availableIncomingBitrate: value.availableIncomingBitrate,
            bytesSent: value.bytesSent,
            bytesReceived: value.bytesReceived,
          });
        } else if (type === 'remote-inbound-rtp') {
          summary.remoteInboundRtp.push({
            ssrc: value.ssrc,
            kind: value.kind || value.mediaType,
            localId: value.localId,
            roundTripTime: value.roundTripTime,
            fractionLost: value.fractionLost,
            packetsLost: value.packetsLost,
            roundTripTimeMeasurements: value.roundTripTimeMeasurements,
          });
        } else if (type === 'remote-outbound-rtp') {
          summary.remoteOutboundRtp.push({
            ssrc: value.ssrc,
            kind: value.kind || value.mediaType,
            localId: value.localId,
            roundTripTime: value.roundTripTime,
            remoteTimestamp: value.remoteTimestamp,
            roundTripTimeMeasurements: value.roundTripTimeMeasurements,
          });
        } else if (type === 'media-source') {
          const entry = {
            id: value.id,
            kind: value.kind,
            trackIdentifier: value.trackIdentifier,
          };
          if (value.kind === 'audio') {
            entry.audioLevel = value.audioLevel;
            entry.totalAudioEnergy = value.totalAudioEnergy;
            entry.totalSamplesDuration = value.totalSamplesDuration;
            entry.echoReturnLoss = value.echoReturnLoss;
            entry.echoReturnLossEnhancement = value.echoReturnLossEnhancement;
          } else {
            entry.width = value.width;
            entry.height = value.height;
            entry.frames = value.frames;
            entry.framesPerSecond = value.framesPerSecond;
          }
          summary.mediaSources.push(entry);
        } else if (type === 'transport') {
          summary.transport.push({
            id: value.id,
            packetsSent: value.packetsSent,
            packetsReceived: value.packetsReceived,
            bytesSent: value.bytesSent,
            bytesReceived: value.bytesReceived,
          });
        } else if (type === 'codec') {
          summary.codecs.push({
            id: value.id,
            payloadType: value.payloadType,
            mimeType: value.mimeType,
            clockRate: value.clockRate,
            channels: value.channels,
            sdpFmtpLine: value.sdpFmtpLine,
          });
        }
      });
    } catch (e) {
      summary._error = String(e);
    }
    return summary;
  }

  function logForPc(pc, event, data) {
    try {
      const id = connectionIds.get(pc);
      if (!id) return;
      send({
        event: event,
        data: data || {},
        connectionId: id,
        timestamp: ts(),
        timestampMs: Date.now(),
      });
    } catch (e) {
      console.warn('[WebRTC Logger] log failed', e);
    }
  }

  function WrappedRTCPeerConnection(config, constraints) {
    const pc = new OriginalPC(config, constraints);
    const id = connectionId();
    connectionIds.set(pc, id);

    function log(event, data) {
      logForPc(pc, event, data);
    }

    try {
      log('connection_created', {
        config: safeSerialize(config),
        constraints: safeSerialize(constraints),
      });
    } catch (e) {
      log('connection_created', { _configError: String(e) });
    }

    pc.addEventListener('icecandidate', function (e) {
      try {
        if (e.candidate) {
          log('ice_candidate_local', {
            candidate: e.candidate.candidate,
            sdpMid: e.candidate.sdpMid,
            sdpMLineIndex: e.candidate.sdpMLineIndex,
            component: e.candidate.component,
            foundation: e.candidate.foundation,
            priority: e.candidate.priority,
            address: e.candidate.address,
            port: e.candidate.port,
            type: e.candidate.type,
            protocol: e.candidate.protocol,
          });
        } else {
          log('ice_gathering_complete', {});
        }
      } catch (err) {
        console.warn('[WebRTC Logger] icecandidate handler', err);
      }
    });

    pc.addEventListener('icecandidateerror', function (e) {
      try {
        log('ice_candidate_error', {
          errorCode: e.errorCode,
          errorText: e.errorText || '',
          url: e.url || '',
          address: e.address || '',
          port: e.port,
        });
      } catch (err) {
        console.warn('[WebRTC Logger] icecandidateerror handler', err);
      }
    });

    pc.addEventListener('connectionstatechange', function () {
      try {
        log('connection_state', { state: pc.connectionState });
      } catch (err) {
        console.warn('[WebRTC Logger] connectionstatechange handler', err);
      }
    });

    pc.addEventListener('iceconnectionstatechange', function () {
      try {
        log('ice_connection_state', { state: pc.iceConnectionState });
      } catch (err) {
        console.warn('[WebRTC Logger] iceconnectionstatechange handler', err);
      }
    });

    pc.addEventListener('signalingstatechange', function () {
      try {
        log('signaling_state', { state: pc.signalingState });
      } catch (err) {
        console.warn('[WebRTC Logger] signalingstatechange handler', err);
      }
    });

    pc.addEventListener('icegatheringstatechange', function () {
      try {
        log('ice_gathering_state', { state: pc.iceGatheringState });
      } catch (err) {
        console.warn('[WebRTC Logger] icegatheringstatechange handler', err);
      }
    });

    pc.addEventListener('track', function (e) {
      try {
        var streamId = e.streams && e.streams[0] ? e.streams[0].id : null;
        log('track', {
          kind: e.track.kind,
          id: e.track.id,
          enabled: e.track.enabled,
          muted: e.track.muted,
          readyState: e.track.readyState,
          streamId: streamId,
        });
        e.track.addEventListener('ended', function () {
          try {
            log('track_ended', {
              kind: e.track.kind,
              id: e.track.id,
              streamId: streamId,
            });
          } catch (err) {
            console.warn('[WebRTC Logger] track_ended handler', err);
          }
        }, { once: true });
        e.track.addEventListener('mute', function () {
          try {
            log('track_muted', { kind: e.track.kind, id: e.track.id, streamId: streamId });
          } catch (err) {
            console.warn('[WebRTC Logger] track_mute handler', err);
          }
        });
        e.track.addEventListener('unmute', function () {
          try {
            log('track_unmuted', { kind: e.track.kind, id: e.track.id, streamId: streamId });
          } catch (err) {
            console.warn('[WebRTC Logger] track_unmute handler', err);
          }
        });
      } catch (err) {
        console.warn('[WebRTC Logger] track handler', err);
      }
    });

    pc.addEventListener('negotiationneeded', function () {
      try {
        log('negotiation_needed', {});
      } catch (err) {
        console.warn('[WebRTC Logger] negotiationneeded handler', err);
      }
    });

    pc.addEventListener('error', function (e) {
      try {
        log('error', {
          message: e.message || String(e),
          type: e.type,
        });
      } catch (err) {
        console.warn('[WebRTC Logger] error handler', err);
      }
    });

    var statsIntervalMs = 5000;
    var statsInterval = setInterval(function () {
      try {
        if (pc.connectionState === 'closed') {
          clearInterval(statsInterval);
          return;
        }
        pc.getStats()
          .then(function (report) {
            try {
              var reportObj = statsReportToObject(report);
              log('stats', { report: reportObj });
              var summary = buildStatsSummary(report);
              log('stats_summary', { summary: summary });
            } catch (e) {
              console.warn('[WebRTC Logger] stats log', e);
            }
          })
          .catch(function (err) {
            try {
              log('stats_error', { error: err && err.message ? err.message : String(err) });
            } catch (e) {}
          });
      } catch (e) {
        console.warn('[WebRTC Logger] getStats interval', e);
      }
    }, statsIntervalMs);

    pc.addEventListener('connectionstatechange', function () {
      if (pc.connectionState === 'closed') clearInterval(statsInterval);
    });

    return pc;
  }

  WrappedRTCPeerConnection.prototype = OriginalPC.prototype;
  Object.setPrototypeOf(WrappedRTCPeerConnection, OriginalPC);

  ['setLocalDescription', 'setRemoteDescription'].forEach(function (method) {
    const original = OriginalPC.prototype[method];
    if (!original) return;
    OriginalPC.prototype[method] = function (desc) {
      const ret = original.apply(this, arguments);
      try {
        const id = connectionIds.get(this);
        if (id && desc) {
          send({
            event: method === 'setLocalDescription' ? 'set_local_description' : 'set_remote_description',
            data: { type: desc.type, sdp: desc.sdp },
            connectionId: id,
            timestamp: ts(),
            timestampMs: Date.now(),
          });
        }
      } catch (e) {}
      return ret;
    };
  });

  function parseCandidateAddress(candidateStrOrObj) {
    var str = typeof candidateStrOrObj === 'string' ? candidateStrOrObj : (candidateStrOrObj && (candidateStrOrObj.candidate || (candidateStrOrObj.toJSON && candidateStrOrObj.toJSON().candidate)));
    if (!str || str.indexOf('candidate:') !== 0) return {};
    var parts = str.trim().split(/\s+/);
    if (parts.length >= 6) {
      return { remoteAddress: parts[4], remotePort: parts[5] ? parseInt(parts[5], 10) : undefined };
    }
    return {};
  }

  const origAddIceCandidate = OriginalPC.prototype.addIceCandidate;
  if (origAddIceCandidate) {
    OriginalPC.prototype.addIceCandidate = function (candidate) {
      const ret = origAddIceCandidate.apply(this, arguments);
      try {
        const id = connectionIds.get(this);
        if (id && candidate) {
          var candStr = candidate.candidate || (candidate.toJSON && candidate.toJSON());
          var raw = typeof candStr === 'object' ? candStr : { candidate: candStr, sdpMid: candidate.sdpMid, sdpMLineIndex: candidate.sdpMLineIndex };
          var parsed = parseCandidateAddress(raw.candidate || candStr);
          var data = {
            candidate: raw.candidate || candStr,
            sdpMid: candidate.sdpMid,
            sdpMLineIndex: candidate.sdpMLineIndex,
          };
          if (parsed.remoteAddress) data.remoteAddress = parsed.remoteAddress;
          if (parsed.remotePort !== undefined && !isNaN(parsed.remotePort)) data.remotePort = parsed.remotePort;
          send({
            event: 'ice_candidate_remote',
            data: data,
            connectionId: id,
            timestamp: ts(),
            timestampMs: Date.now(),
          });
        }
      } catch (e) {}
      return ret;
    };
  }

  try {
    Object.defineProperty(window, 'RTCPeerConnection', {
      value: WrappedRTCPeerConnection,
      writable: true,
      configurable: true,
    });
  } catch (e) {}

  if (window.webkitRTCPeerConnection && window.webkitRTCPeerConnection === OriginalPC) {
    window.webkitRTCPeerConnection = WrappedRTCPeerConnection;
  }

  try {
    send({
      event: 'logger_ready',
      data: { message: 'WebRTC Logger attached' },
      connectionId: null,
      timestamp: ts(),
      timestampMs: Date.now(),
    });
  } catch (e) {}
})();
