// Injected script - runs in page context, not isolated world
// This allows us to properly intercept RTCPeerConnection

(function() {
  'use strict';

  // Only run in main frame
  if (window.self !== window.top) return;

  // Prevent duplicate injection
  if (window.__webrtcMonitorInjected) return;
  window.__webrtcMonitorInjected = true;

  console.log('%c[WebRTC Monitor] ✅ Monitoring active', 'color: #4CAF50; font-weight: bold;');

  const originalRTCPeerConnection = window.RTCPeerConnection;
  if (!originalRTCPeerConnection) return;

  const connections = new Map();
  const statsIntervals = new Map();

  // Display stats in console (single clean output per collection)
  function displayStats(connectionId, flows, pc) {
    if (flows.length === 0) return;

    const url = window.location.host + window.location.pathname;
    const lines = [`📊 WebRTC [${pc.iceConnectionState}] ${url}`];

    flows.forEach((flow, idx) => {
      const dir = flow.direction === 'inbound' ? 'inbound ' : 'outbound';
      const kind = flow.kind.toUpperCase().padEnd(5);
      const latency = flow.latency != null ? `${flow.latency.toFixed(0)}ms` : '-';
      const jitter = flow.jitter != null ? `${flow.jitter.toFixed(1)}ms` : '-';
      const loss = flow.packetLoss != null ? `${flow.packetLoss.toFixed(2)}%` : '-';
      const label = flow.label ? ` [${flow.label}]` : '';
      lines.push(`  ${kind} ${dir}: RTT=${latency} Jitter=${jitter} Loss=${loss}${label}`);

      // Add 5-tuple on second line
      if (flow.fiveTuple) {
        const t = flow.fiveTuple;
        const types = t.localType && t.remoteType ? ` [${t.localType}↔${t.remoteType}]` : '';
        lines.push(`                  ${t.localIp}:${t.localPort} <-> ${t.remoteIp}:${t.remotePort} (${t.protocol})${types}`);
      }
    });

    console.log(lines.join('\n'));
  }

  // Parse stats to extract metrics
  function parseStats(stats) {
    const flows = [];
    const remoteInboundMap = new Map();
    const trackMap = new Map(); // Map trackId to track info
    const candidates = new Map(); // Map candidate id to candidate info
    let activePair = null;

    // First pass: collect remote-inbound-rtp, track info, and candidates
    const candidatePairs = new Map();
    let selectedPairId = null;

    stats.forEach((report) => {
      if (report.type === 'remote-inbound-rtp' && report.kind) {
        remoteInboundMap.set(report.ssrc, report);
        if (report.localId) remoteInboundMap.set(report.localId, report);
      }
      // Collect track info for labeling
      if (report.type === 'track' || report.type === 'media-source') {
        trackMap.set(report.id, report);
      }
      // Collect candidates
      if (report.type === 'local-candidate' || report.type === 'remote-candidate') {
        candidates.set(report.id, report);
      }
      // Collect candidate pairs
      if (report.type === 'candidate-pair') {
        candidatePairs.set(report.id, report);
        if (report.state === 'succeeded') {
          activePair = report;
        }
      }
      // Get selected pair from transport (most accurate)
      if (report.type === 'transport' && report.selectedCandidatePairId) {
        selectedPairId = report.selectedCandidatePairId;
      }
    });

    // Use selected pair from transport if available, otherwise use succeeded pair
    if (selectedPairId && candidatePairs.has(selectedPairId)) {
      activePair = candidatePairs.get(selectedPairId);
    }

    // Build 5-tuple from active candidate pair
    let fiveTuple = null;
    if (activePair) {
      const local = candidates.get(activePair.localCandidateId);
      const remote = candidates.get(activePair.remoteCandidateId);
      if (local && remote) {
        fiveTuple = {
          localIp: local.address || local.ip || '?',
          localPort: local.port || '?',
          remoteIp: remote.address || remote.ip || '?',
          remotePort: remote.port || '?',
          protocol: (local.protocol || 'udp').toUpperCase(),
          localType: local.candidateType || '?',
          remoteType: remote.candidateType || '?'
        };
      }
    }

    // Second pass: extract metrics
    stats.forEach((report) => {
      if (!report.kind) return;

      // Build a label to identify the flow
      let label = '';
      if (report.rid) {
        // Simulcast layer identifier
        label = report.rid;
      } else if (report.mediaSourceId) {
        const source = trackMap.get(report.mediaSourceId);
        if (source?.trackIdentifier?.includes('screen')) {
          label = 'screen';
        }
      }
      // Check if it's inactive (no packets)
      const hasTraffic = (report.packetsSent > 0) || (report.packetsReceived > 0);

      if (report.type === 'inbound-rtp') {
        const packetsLost = report.packetsLost || 0;
        const packetsReceived = report.packetsReceived || 0;
        const total = packetsLost + packetsReceived;

        flows.push({
          kind: report.kind,
          direction: 'inbound',
          latency: null,
          jitter: report.jitter ? report.jitter * 1000 : null,
          packetLoss: total > 0 ? (packetsLost / total) * 100 : null,
          packetsLost,
          packetsReceived,
          ssrc: report.ssrc,
          label: label || (packetsReceived === 0 ? 'inactive' : ''),
          hasTraffic,
          fiveTuple
        });
      } else if (report.type === 'outbound-rtp') {
        const remoteReport = remoteInboundMap.get(report.ssrc) || remoteInboundMap.get(report.id);
        let latency = null, jitter = null, packetLoss = null, packetsLost = 0;

        if (remoteReport) {
          latency = remoteReport.roundTripTime || remoteReport.currentRoundTripTime;
          if (latency != null) latency *= 1000;
          jitter = remoteReport.jitter ? remoteReport.jitter * 1000 : null;
          packetsLost = remoteReport.packetsLost || 0;

          if (report.packetsSent > 0) {
            packetLoss = (packetsLost / report.packetsSent) * 100;
          }
        }

        // Determine label from rid (simulcast) or content type
        let flowLabel = label;
        if (!flowLabel && report.rid) {
          flowLabel = report.rid; // e.g., 'f', 'm', 'q' for simulcast layers
        }
        if (!flowLabel && report.contentType === 'screenshare') {
          flowLabel = 'screen';
        }
        if (!flowLabel && (report.packetsSent || 0) === 0) {
          flowLabel = 'inactive';
        }

        flows.push({
          kind: report.kind,
          direction: 'outbound',
          latency,
          jitter,
          packetLoss,
          packetsLost,
          packetsSent: report.packetsSent || 0,
          ssrc: report.ssrc,
          label: flowLabel,
          hasTraffic: (report.packetsSent || 0) > 0,
          fiveTuple
        });
      }
    });

    return flows;
  }

  // Collect and display stats
  function collectStats(connectionId, pc) {
    if (pc.connectionState === 'closed' || pc.iceConnectionState === 'closed') {
      stopCollection(connectionId);
      return;
    }

    pc.getStats().then(stats => {
      const flows = parseStats(stats);
      displayStats(connectionId, flows, pc);

      // Send to content script for popup
      window.postMessage({
        type: 'webrtc-stats',
        connectionId,
        flows,
        connectionState: pc.connectionState,
        iceConnectionState: pc.iceConnectionState
      }, '*');
    }).catch(() => stopCollection(connectionId));
  }

  // Start stats collection
  function startCollection(connectionId, pc) {
    if (statsIntervals.has(connectionId)) return;

    const intervalId = setInterval(() => collectStats(connectionId, pc), 2000);
    statsIntervals.set(connectionId, intervalId);
    collectStats(connectionId, pc);
  }

  // Stop stats collection
  function stopCollection(connectionId) {
    if (statsIntervals.has(connectionId)) {
      clearInterval(statsIntervals.get(connectionId));
      statsIntervals.delete(connectionId);
      connections.delete(connectionId);
    }
  }

  // Monitor connection state
  function setupMonitoring(pc, connectionId) {
    const checkState = () => {
      const ice = pc.iceConnectionState;
      const conn = pc.connectionState;

      if (ice === 'connected' || ice === 'completed' || conn === 'connected') {
        startCollection(connectionId, pc);
      } else if (ice === 'closed' || ice === 'failed' || conn === 'closed' || conn === 'failed') {
        stopCollection(connectionId);
      }
    };

    pc.addEventListener('iceconnectionstatechange', checkState);
    pc.addEventListener('connectionstatechange', checkState);
    checkState();
  }

  // Track a connection
  function trackConnection(pc) {
    for (const [id, tracked] of connections) {
      if (tracked === pc) return id;
    }

    const connectionId = `rtc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    connections.set(connectionId, pc);
    setupMonitoring(pc, connectionId);
    return connectionId;
  }

  // Wrapper for RTCPeerConnection
  const RTCPeerConnectionWrapper = function(...args) {
    const pc = new originalRTCPeerConnection(...args);
    trackConnection(pc);
    return pc;
  };

  RTCPeerConnectionWrapper.prototype = originalRTCPeerConnection.prototype;
  Object.setPrototypeOf(RTCPeerConnectionWrapper, originalRTCPeerConnection);

  // Replace RTCPeerConnection
  try {
    Object.defineProperty(window, 'RTCPeerConnection', {
      value: RTCPeerConnectionWrapper,
      writable: true,
      configurable: true
    });
  } catch (e) {
    // Fallback silently
  }

  // Hook prototype methods to catch existing connections
  ['getStats', 'createOffer', 'createAnswer', 'setLocalDescription', 'setRemoteDescription', 'addTrack'].forEach(method => {
    const original = originalRTCPeerConnection.prototype[method];
    if (!original) return;

    originalRTCPeerConnection.prototype[method] = function(...args) {
      trackConnection(this);
      return original.apply(this, args);
    };
  });
})();
