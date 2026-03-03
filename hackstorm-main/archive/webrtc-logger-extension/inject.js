/**
 * Injected into page context to observe WebRTC (same pattern as ir-webrtc-monitoring-poc).
 * We do NOT override any methods on the connection instance — only add event listeners
 * and a getStats() interval. SDP/remote-candidate logging is done via prototype hooks
 * that call the original and return the same value (no promise wrapping).
 */
(function () {
  'use strict';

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

  function statsReportToObject(report) {
    const out = {};
    try {
      if (!report || typeof report.forEach !== 'function') return out;
      report.forEach(function (value, key) {
        try {
          const entry = {};
          value.forEach(function (v, k) {
            entry[k] = v;
          });
          out[key] = entry;
        } catch (e) {
          out[key] = { _serializeError: String(e) };
        }
      });
    } catch (e) {
      return { _error: String(e) };
    }
    return out;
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
        log('track', {
          kind: e.track.kind,
          id: e.track.id,
          enabled: e.track.enabled,
          muted: e.track.muted,
          readyState: e.track.readyState,
          streamId: e.streams && e.streams[0] ? e.streams[0].id : null,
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
              log('stats', { report: statsReportToObject(report) });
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

  // Log SDP and remote candidates via prototype — call original, return same value, then log (no promise wrapping)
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

  const origAddIceCandidate = OriginalPC.prototype.addIceCandidate;
  if (origAddIceCandidate) {
    OriginalPC.prototype.addIceCandidate = function (candidate) {
      const ret = origAddIceCandidate.apply(this, arguments);
      try {
        const id = connectionIds.get(this);
        if (id && candidate) {
          send({
            event: 'ice_candidate_remote',
            data: {
              candidate: candidate.candidate || (candidate.toJSON && candidate.toJSON()),
              sdpMid: candidate.sdpMid,
              sdpMLineIndex: candidate.sdpMLineIndex,
            },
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
