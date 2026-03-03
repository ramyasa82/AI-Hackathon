/**
 * WebRTC Log Analysis Engine
 * Parses WebRTC logger JSON (Webex, Google Meet, or generic) and outputs
 * structured, dashboard-ready events and metrics. No duplicates; state changes only.
 *
 * Webex adapter: connectionId → pcId, connection_created, prefer track_muted/track_unmuted.
 */

(function (root, factory) {
  if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.analyzeWebRTCLog = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {

  var CALL_STATES = ['new', 'connecting', 'connected', 'disconnected', 'failed', 'closed'];

  function getEventsArray(log) {
    if (Array.isArray(log)) return log;
    if (log && Array.isArray(log.events)) return log.events;
    return [];
  }

  function getTimestamp(ev) {
    if (ev.timestampMs != null) return ev.timestampMs;
    if (ev.timestamp) return new Date(ev.timestamp).getTime();
    return 0;
  }

  function iso(tms) {
    if (tms == null) return null;
    try {
      return new Date(tms).toISOString();
    } catch (e) {
      return String(tms);
    }
  }

  function getPcId(ev) {
    return ev.connectionId != null ? ev.connectionId : ev.pcId;
  }

  function deriveCallState(ev) {
    var name = ev.event;
    var state = (ev.data && ev.data.state) ? ev.data.state : '';
    if (name === 'connection_created' || name === 'peer_connection_created') return 'new';
    if (name === 'connection_state') {
      if (state === 'connecting') return 'connecting';
      if (state === 'connected') return 'connected';
      if (state === 'disconnected') return 'disconnected';
      if (state === 'failed') return 'failed';
      if (state === 'closed') return 'closed';
    }
    if (name === 'ice_connection_state') {
      if (state === 'checking' || state === 'new') return 'connecting';
      if (state === 'connected' || state === 'completed') return 'connected';
      if (state === 'disconnected') return 'disconnected';
      if (state === 'failed') return 'failed';
      if (state === 'closed') return 'closed';
    }
    if (name === 'close') return 'closed';
    return null;
  }

  function parseCodecsFromSdp(sdp) {
    if (!sdp || typeof sdp !== 'string') return { audio: null, video: null };
    var audio = null, video = null;
    var lines = sdp.split(/\r?\n/);
    var currentMid = null;
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (line.indexOf('m=audio') === 0) currentMid = 'audio';
      else if (line.indexOf('m=video') === 0) currentMid = 'video';
      else if (line.indexOf('a=rtpmap:') === 0 && currentMid) {
        var match = line.match(/a=rtpmap:\d+\s+(\S+)/);
        if (match) {
          var mime = match[1].toLowerCase();
          if (currentMid === 'audio' && (mime.indexOf('opus') !== -1 || mime.indexOf('audio/') === 0)) audio = mime;
          if (currentMid === 'video' && (mime.indexOf('h264') !== -1 || mime.indexOf('vp8') !== -1 || mime.indexOf('video/') === 0)) video = mime;
        }
      }
    }
    return { audio: audio, video: video };
  }

  function detectScreenShareInSdp(sdp) {
    if (!sdp || typeof sdp !== 'string') return false;
    if (sdp.indexOf('a=content:slides') !== -1) return true;
    if (sdp.indexOf('a=content:slides') !== -1) return true;
    if (/screen|presentation/i.test(sdp)) return true;
    return false;
  }

  function getCodecsFromStatsReport(report) {
    var audio = null, video = null;
    if (!report || typeof report !== 'object') return { audio: audio, video: video };
    for (var id in report) {
      var r = report[id];
      if (r && r.type === 'codec' && r.mimeType) {
        var m = r.mimeType.toLowerCase();
        if (m.indexOf('audio/') === 0) audio = r.mimeType;
        if (m.indexOf('video/') === 0) video = r.mimeType;
      }
    }
    return { audio: audio, video: video };
  }

  function getCodecsFromStatsSummary(summary) {
    var audio = null, video = null;
    if (!summary || !summary.codecs) return { audio: audio, video: video };
    for (var i = 0; i < summary.codecs.length; i++) {
      var c = summary.codecs[i];
      if (c && c.mimeType) {
        var m = (c.mimeType || '').toLowerCase();
        if (m.indexOf('audio/') === 0) audio = c.mimeType;
        if (m.indexOf('video/') === 0) video = c.mimeType;
      }
    }
    return { audio: audio, video: video };
  }

  function extractQualityFromStatsSummary(summary) {
    var rtt = null, packetLoss = null, bitrateIn = null, bitrateOut = null;
    if (summary && summary.candidatePairs && summary.candidatePairs.length) {
      for (var k = 0; k < summary.candidatePairs.length; k++) {
        var pair = summary.candidatePairs[k];
        if (pair.currentRoundTripTime != null) {
          rtt = pair.currentRoundTripTime * 1000;
          break;
        }
      }
      var pair0 = summary.candidatePairs[0];
      if (pair0.bytesSent != null) bitrateOut = (bitrateOut != null ? bitrateOut : 0) + (pair0.bytesSent * 8);
      if (pair0.bytesReceived != null) bitrateIn = (bitrateIn != null ? bitrateIn : 0) + (pair0.bytesReceived * 8);
    }
    if (summary && summary.transport && summary.transport.length) {
      var t = summary.transport[0];
      if (t.bytesSent != null) bitrateOut = (bitrateOut != null ? bitrateOut : 0) + (t.bytesSent * 8);
      if (t.bytesReceived != null) bitrateIn = (bitrateIn != null ? bitrateIn : 0) + (t.bytesReceived * 8);
    }
    return { rtt: rtt, packetLoss: packetLoss, bitrateIn: bitrateIn, bitrateOut: bitrateOut };
  }

  function analyzeWebRTCLog(rawLog) {
    var events = getEventsArray(rawLog);
    if (!events.length) {
      return {
        sessionSummary: { pcId: null, startTime: null, endTime: null, totalDurationMs: 0, finalState: 'closed', audioCodec: null, videoCodec: null, usedRelay: false },
        events: [],
        qualityTimeline: []
      };
    }

    events = events.slice().sort(function (a, b) {
      return getTimestamp(a) - getTimestamp(b);
    });

    var pcState = {};
    var lastCallState = {};
    var lastAudioCodec = {};
    var lastVideoCodec = {};
    var lastScreenShare = {};
    var lastAudioMuted = {};
    var lastVideoOn = {};
    var outboundStatsHistory = [];
    var qualityTimeline = [];
    var lastQuality = {};
    var lastRtt = {};
    var emitted = [];
    var usedRelay = false;
    var firstTs = null;
    var lastTs = null;
    var finalState = 'closed';
    var audioCodec = null;
    var videoCodec = null;
    var primaryPcId = null; // pcId that has quality timeline (stats_summary)

    function emitOne(obj) {
      emitted.push(obj);
    }

    function emit(type, payload) {
      var ts = payload.timestamp != null ? payload.timestamp : (payload.timestampMs != null ? iso(payload.timestampMs) : null);
      if (!ts && emitted.length) ts = emitted[emitted.length - 1].timestamp;
      var obj = { type: type, timestamp: ts };
      if (payload.pcId != null) obj.pcId = payload.pcId;
      if (payload.previousState != null) obj.previousState = payload.previousState;
      if (payload.newState != null) obj.newState = payload.newState;
      if (payload.mediaType != null) obj.mediaType = payload.mediaType;
      if (payload.direction != null) obj.direction = payload.direction;
      if (payload.previousCodec != null) obj.previousCodec = payload.previousCodec;
      if (payload.newCodec != null) obj.newCodec = payload.newCodec;
      emitOne(obj);
    }

    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      var ts = getTimestamp(ev);
      var pcId = getPcId(ev);
      if (pcId == null) continue;
      if (firstTs == null) firstTs = ts;
      lastTs = ts;

      if (ev.event === 'connection_created' || ev.event === 'peer_connection_created') {
        pcState[pcId] = 'new';
        lastCallState[pcId] = 'new';
        emit('call_state_change', { timestamp: iso(ts), pcId: pcId, previousState: null, newState: 'new' });
        continue;
      }

      var derived = deriveCallState(ev);
      if (derived) {
        var prev = lastCallState[pcId];
        if (prev !== derived) {
          lastCallState[pcId] = derived;
          pcState[pcId] = derived;
          finalState = derived;
          emit('call_state_change', { timestamp: iso(ts), pcId: pcId, previousState: prev || 'new', newState: derived });
        }
      }

      if (ev.event === 'set_local_description' || ev.event === 'set_remote_description') {
        var sdp = ev.data && ev.data.sdp;
        var fromSdp = parseCodecsFromSdp(sdp);
        if (fromSdp.audio && fromSdp.audio !== lastAudioCodec[pcId]) {
          emit('codec_change', { timestamp: iso(ts), pcId: pcId, mediaType: 'audio', direction: 'outbound', previousCodec: lastAudioCodec[pcId], newCodec: fromSdp.audio });
          lastAudioCodec[pcId] = fromSdp.audio;
          audioCodec = fromSdp.audio;
        }
        if (fromSdp.video && fromSdp.video !== lastVideoCodec[pcId]) {
          emit('codec_change', { timestamp: iso(ts), pcId: pcId, mediaType: 'video', direction: 'outbound', previousCodec: lastVideoCodec[pcId], newCodec: fromSdp.video });
          lastVideoCodec[pcId] = fromSdp.video;
          videoCodec = fromSdp.video;
        }
        if (detectScreenShareInSdp(sdp) && !lastScreenShare[pcId]) {
          lastScreenShare[pcId] = true;
          emitOne({ type: 'screen_share_started', timestamp: iso(ts), pcId: pcId });
        }
      }

      if (ev.event === 'stats' && ev.data && ev.data.report) {
        var fromReport = getCodecsFromStatsReport(ev.data.report);
        if (fromReport.audio && fromReport.audio !== lastAudioCodec[pcId]) {
          emit('codec_change', { timestamp: iso(ts), pcId: pcId, mediaType: 'audio', direction: 'outbound', previousCodec: lastAudioCodec[pcId], newCodec: fromReport.audio });
          lastAudioCodec[pcId] = fromReport.audio;
          audioCodec = fromReport.audio;
        }
        if (fromReport.video && fromReport.video !== lastVideoCodec[pcId]) {
          emit('codec_change', { timestamp: iso(ts), pcId: pcId, mediaType: 'video', direction: 'outbound', previousCodec: lastVideoCodec[pcId], newCodec: fromReport.video });
          lastVideoCodec[pcId] = fromReport.video;
          videoCodec = fromReport.video;
        }
      }

      if (ev.event === 'stats_summary' && ev.data && ev.data.summary) {
        if (primaryPcId == null) primaryPcId = pcId;
        var sum = ev.data.summary;
        var fromSum = getCodecsFromStatsSummary(sum);
        if (fromSum.audio && fromSum.audio !== lastAudioCodec[pcId]) {
          lastAudioCodec[pcId] = fromSum.audio;
          audioCodec = fromSum.audio;
        }
        if (fromSum.video && fromSum.video !== lastVideoCodec[pcId]) {
          lastVideoCodec[pcId] = fromSum.video;
          videoCodec = fromSum.video;
        }
        var q = extractQualityFromStatsSummary(sum);
        q.timestamp = iso(ts);
        if (sum.candidatePairs && sum.candidatePairs.length) {
          for (var j = 0; j < sum.candidatePairs.length; j++) {
            var cp = sum.candidatePairs[j];
            if (cp.currentRoundTripTime != null) {
              var rttMs = cp.currentRoundTripTime * 1000;
              var prevRtt = lastRtt[pcId];
              if (prevRtt != null && prevRtt > 0 && (rttMs - prevRtt) / prevRtt > 0.25) {
                qualityTimeline.push({ timestamp: iso(ts), rtt: rttMs, packetLoss: q.packetLoss, bitrateIn: q.bitrateIn, bitrateOut: q.bitrateOut });
              }
              lastRtt[pcId] = rttMs;
            }
          }
        }
        var prevQ = lastQuality[pcId];
        var push = !prevQ ||
          (q.rtt != null && (prevQ.rtt == null || (q.rtt - prevQ.rtt) / (prevQ.rtt || 1) > 0.25)) ||
          (q.packetLoss != null && prevQ.packetLoss != null && (q.packetLoss - prevQ.packetLoss) > 0.01);
        if (push) {
          qualityTimeline.push({ timestamp: iso(ts), rtt: q.rtt, packetLoss: q.packetLoss, bitrateIn: q.bitrateIn, bitrateOut: q.bitrateOut });
          lastQuality[pcId] = { rtt: q.rtt, packetLoss: q.packetLoss };
        }
      }

      if (ev.event === 'track_muted' && ev.data) {
        var kind = (ev.data.kind || '').toLowerCase();
        if (kind === 'audio' && lastAudioMuted[pcId] !== true) {
          lastAudioMuted[pcId] = true;
          emitOne({ type: 'audio_muted', timestamp: iso(ts), pcId: pcId });
        }
        if (kind === 'video' && lastVideoOn[pcId] !== false) {
          lastVideoOn[pcId] = false;
          emitOne({ type: 'video_off', timestamp: iso(ts), pcId: pcId });
        }
      }

      if (ev.event === 'track_unmuted' && ev.data) {
        var kind = (ev.data.kind || '').toLowerCase();
        if (kind === 'audio' && lastAudioMuted[pcId] !== false) {
          lastAudioMuted[pcId] = false;
          emitOne({ type: 'audio_unmuted', timestamp: iso(ts), pcId: pcId });
        }
        if (kind === 'video' && lastVideoOn[pcId] !== true) {
          lastVideoOn[pcId] = true;
          emitOne({ type: 'video_on', timestamp: iso(ts), pcId: pcId });
        }
      }

      if (ev.event === 'ice_candidate_local' && ev.data && ev.data.candidate) {
        if (/typ relay/i.test(ev.data.candidate)) usedRelay = true;
      }
    }

    var pcIds = Object.keys(lastCallState);
    var mainPcId = pcIds.length ? pcIds[0] : null;
    if (mainPcId && lastCallState[mainPcId]) finalState = lastCallState[mainPcId];
    if (mainPcId && lastAudioCodec[mainPcId]) audioCodec = lastAudioCodec[mainPcId];
    if (mainPcId && lastVideoCodec[mainPcId]) videoCodec = lastVideoCodec[mainPcId];

    if (primaryPcId == null) primaryPcId = mainPcId;
    var sessionSummary = {
      pcId: mainPcId,
      primaryPcId: primaryPcId,
      startTime: firstTs != null ? iso(firstTs) : null,
      endTime: lastTs != null ? iso(lastTs) : null,
      totalDurationMs: (firstTs != null && lastTs != null) ? Math.max(0, lastTs - firstTs) : 0,
      finalState: finalState,
      audioCodec: audioCodec,
      videoCodec: videoCodec,
      usedRelay: usedRelay
    };

    return {
      sessionSummary: sessionSummary,
      events: emitted,
      qualityTimeline: qualityTimeline
    };
  }

  return analyzeWebRTCLog;
});
