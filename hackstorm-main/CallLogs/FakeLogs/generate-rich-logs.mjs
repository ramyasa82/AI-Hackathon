#!/usr/bin/env node
/**
 * Generate rich fake WebRTC logs from a real log template.
 * Usage: node generate-rich-logs.mjs [path-to-real-log.json]
 * Default template: CallLogs/webrtc-log-2026-03-03T13-33-38-514Z-Bart-Jan.json
 *
 * Produces same event types and data shape as the original (SDP, ICE candidates,
 * stats with report, stats_summary, track with id/muted/streamId, etc.).
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const DEFAULT_TEMPLATE = path.join(ROOT, 'CallLogs/webrtc-log-2026-03-03T13-33-38-514Z-Bart-Jan.json');

function loadTemplate(templatePath) {
  const raw = JSON.parse(fs.readFileSync(templatePath, 'utf8'));
  if (!raw.events?.length) throw new Error('Template has no events');
  return {
    events: raw.events,
    meta: { url: raw.url }
  };
}

function cloneEvent(ev, opts) {
  const e = JSON.parse(JSON.stringify(ev));
  const { baseMs, firstMs, sessionId, participantName, connectionId, url } = opts;
  if (e.timestampMs != null && firstMs != null) {
    const delta = e.timestampMs - firstMs;
    e.timestampMs = baseMs + delta;
    e.timestamp = new Date(e.timestampMs).toISOString();
  }
  if (sessionId != null) e.sessionId = sessionId;
  if (url != null) e.url = url;
  if (connectionId != null && e.connectionId != null) e.connectionId = connectionId;
  return e;
}

function buildParticipantLog(template, participant, baseMs, endOffsetMs, meetingUrl, meetingId) {
  const firstMs = template.events[0].timestampMs;
  const url = meetingUrl || template.meta.url;
  const sessionId = participant.sessionId;
  const connectionId = participant.connectionId;
  const events = template.events.map((ev) => cloneEvent(ev, { baseMs, firstMs, sessionId, participantName: participant.name, connectionId, url }));
  const lastMs = events.length ? events[events.length - 1].timestampMs : baseMs;
  return {
    sessionId,
    meetingCorrelationId: meetingId,
    participantName: participant.name,
    url,
    exportedAt: new Date(lastMs + 5000).toISOString(),
    eventCount: events.length,
    events
  };
}

// Scenario 01: smooth standup, 4 participants
const SCENARIO_01 = {
  folder: '01-smooth-standup-four-participants',
  baseMs: 1773082800000, // 2026-03-10 09:00 UTC
  meetingUrl: 'https://meet.google.com/fake-standup-aaa',
  meetingId: 'fake-meeting-standup-01',
  participants: [
    { name: 'Alex', sessionId: 'fake-standup-alex-01', connectionId: 'c1', joinOffsetMs: 0, endOffsetMs: 11 * 60 * 1000 + 30 * 1000 },
    { name: 'Sam', sessionId: 'fake-standup-sam-02', connectionId: 'c2', joinOffsetMs: 30 * 1000, endOffsetMs: 11 * 60 * 1000 + 45 * 1000 },
    { name: 'Jordan', sessionId: 'fake-standup-jordan-03', connectionId: 'c3', joinOffsetMs: 60 * 1000, endOffsetMs: 11 * 60 * 1000 + 50 * 1000 },
    { name: 'Casey', sessionId: 'fake-standup-casey-04', connectionId: 'c4', joinOffsetMs: 90 * 1000, endOffsetMs: 12 * 60 * 1000 }
  ]
};

// Scenario 02: choppy, 3 participants (Riley has disconnect/reconnect in template we'll inject later)
const SCENARIO_02 = {
  folder: '02-choppy-meeting-dropouts-reconnect',
  baseMs: 1773086400000, // 2026-03-10 10:00 UTC
  meetingUrl: 'https://meet.google.com/fake-choppy-bbb',
  meetingId: 'fake-meeting-choppy-02',
  participants: [
    { name: 'Morgan', sessionId: 'fake-choppy-morgan-01', connectionId: 'cm1', joinOffsetMs: 0, endOffsetMs: 7 * 60 * 1000 + 50 * 1000 },
    { name: 'Riley', sessionId: 'fake-choppy-riley-02', connectionId: 'cr1', joinOffsetMs: 45 * 1000, endOffsetMs: 8 * 60 * 1000 },
    { name: 'Quinn', sessionId: 'fake-choppy-quinn-03', connectionId: 'cq1', joinOffsetMs: 2 * 60 * 1000, endOffsetMs: 8 * 60 * 1000 + 10 * 1000 }
  ]
};

// Scenario 03: terrible, 3 participants (we'll use a trimmed template + inject failures in post)
const SCENARIO_03 = {
  folder: '03-quick-meeting-one-failure',
  baseMs: 1773062400000, // 2026-03-10 14:00 UTC
  meetingUrl: 'https://meet.google.com/fake-xxx-yyy-zzz',
  meetingId: 'fake-meeting-terrible-03',
  participants: [
    { name: 'Taylor', sessionId: 'fake-terrible-taylor-01', connectionId: 'conn-t1', joinOffsetMs: 0, endOffsetMs: 1 * 60 * 1000 + 33 * 1000 },
    { name: 'Dakota', sessionId: 'fake-terrible-dakota-02', connectionId: 'conn-d1', joinOffsetMs: 30 * 1000, endOffsetMs: 2 * 60 * 1000 + 2 * 1000 },
    { name: 'Jamie', sessionId: 'fake-terrible-jamie-03', connectionId: 'conn-j1', joinOffsetMs: 60 * 1000, endOffsetMs: 2 * 60 * 1000 + 12 * 1000 }
  ]
};

function injectTerribleEvents(log, participantName) {
  const connId = log.events.find((e) => e.connectionId != null)?.connectionId;
  const url = log.url;
  const sessionId = log.sessionId;
  const lastMain = log.events.filter((e) => e.event !== 'connection_state' && e.event !== 'ice_connection_state' && e.event !== 'track_ended').pop();
  const beforeClose = lastMain.timestampMs + 2000;
  const failTime = beforeClose + 30000;
  const ev = (event, data, t) => ({
    event,
    data: data || {},
    connectionId: event.startsWith('media') ? null : connId,
    timestamp: new Date(t).toISOString(),
    timestampMs: t,
    url,
    sessionId
  });
  const toInject = [];
  if (participantName === 'Taylor') {
    toInject.push(ev('media_error', { name: 'PermissionDeniedError', message: 'Microphone access denied by user', constraint: 'microphone' }, beforeClose - 85000));
    toInject.push(ev('ice_connection_state', { state: 'disconnected' }, beforeClose - 70000));
    toInject.push(ev('ice_connection_state', { state: 'connected' }, beforeClose - 55000));
    toInject.push(ev('stats', { report: { CODEC_A: { id: 'CODEC_A', type: 'codec', mimeType: 'audio/opus', clockRate: 48000 }, RIA1: { id: 'RIA1', type: 'remote-inbound-rtp', kind: 'audio', jitter: 0.48, packetsLost: 1247, fractionLost: 0.31, roundTripTime: 2.85 }, CP1: { id: 'CP1', type: 'candidate-pair', state: 'succeeded', currentRoundTripTime: 2.847 } } }, beforeClose - 50000));
    toInject.push(ev('ice_connection_state', { state: 'failed' }, failTime));
    toInject.push(ev('connection_state', { state: 'failed' }, failTime + 100));
    toInject.push(ev('track_ended', { kind: 'audio' }, failTime + 200));
  } else if (participantName === 'Dakota') {
    toInject.push(ev('ice_connection_state', { state: 'disconnected' }, beforeClose - 60000));
    toInject.push(ev('ice_connection_state', { state: 'connected' }, beforeClose - 45000));
    toInject.push(ev('stats', { report: { RIA1: { id: 'RIA1', type: 'remote-inbound-rtp', kind: 'audio', jitter: 0.57, packetsLost: 2156, roundTripTime: 3.11 } } }, beforeClose - 40000));
    toInject.push(ev('connection_state', { state: 'failed' }, failTime));
    toInject.push(ev('track_ended', { kind: 'audio' }, failTime + 100));
    toInject.push(ev('ice_connection_state', { state: 'failed' }, failTime + 500));
  } else if (participantName === 'Jamie') {
    toInject.push(ev('media_error', { name: 'PermissionDeniedError', message: 'Camera access denied by user', constraint: 'video' }, beforeClose - 119000));
    toInject.push(ev('media_error', { name: 'NotFoundError', message: 'Requested device not found', constraint: 'video' }, beforeClose - 118500));
    toInject.push(ev('stats', { report: { RIA1: { id: 'RIA1', type: 'remote-inbound-rtp', kind: 'audio', jitter: 0.62, packetsLost: 3100, fractionLost: 0.67 } } }, beforeClose - 22000));
    toInject.push(ev('track_ended', { kind: 'video' }, beforeClose - 20000));
    toInject.push(ev('ice_connection_state', { state: 'failed' }, failTime));
    toInject.push(ev('connection_state', { state: 'failed' }, failTime + 100));
    toInject.push(ev('track_ended', { kind: 'audio' }, failTime + 500));
  }
  const closedIdx = log.events.findIndex((e) => e.event === 'connection_state' && e.data?.state === 'closed');
  const closeEvents = closedIdx >= 0 ? log.events.slice(closedIdx) : [];
  log.events = log.events.slice(0, closedIdx >= 0 ? closedIdx : log.events.length);
  log.events.push(...toInject.sort((a, b) => a.timestampMs - b.timestampMs));
  log.events.push(...closeEvents);
  log.eventCount = log.events.length;
}

function runScenario(template, scenario, options = {}) {
  const dir = path.join(__dirname, scenario.folder);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  for (const p of scenario.participants) {
    const baseMs = scenario.baseMs + p.joinOffsetMs;
    let log = buildParticipantLog(template, p, baseMs, p.endOffsetMs, scenario.meetingUrl, scenario.meetingId);
    if (options.injectTerrible && scenario.folder === '03-quick-meeting-one-failure') {
      injectTerribleEvents(log, p.name);
    }
    const filename = `webrtc-log-fake-${p.name.toLowerCase()}.json`;
    fs.writeFileSync(path.join(dir, filename), JSON.stringify(log, null, 2), 'utf8');
    console.log('Wrote', path.join(scenario.folder, filename));
  }
}

function main() {
  const templatePath = process.argv[2] || DEFAULT_TEMPLATE;
  if (!fs.existsSync(templatePath)) {
    console.error('Template not found:', templatePath);
    process.exit(1);
  }
  console.log('Using template:', templatePath);
  const template = loadTemplate(templatePath);
  console.log('Template events (full log):', template.events.length);

  runScenario(template, SCENARIO_01);
  runScenario(template, SCENARIO_02);
  runScenario(template, SCENARIO_03, { injectTerrible: true });

  console.log('Done. All three scenarios generated with rich event data.');
}

main();
