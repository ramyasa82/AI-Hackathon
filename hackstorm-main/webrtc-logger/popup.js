/**
 * Popup: show log count, download log file (JSON + text), clear log.
 * Logging runs on all sites when the extension is enabled, including Google Meet.
 */
(function () {
  'use strict';

  function getActiveTab() {
    return chrome.tabs.query({ active: true, currentWindow: true }).then(function (tabs) {
      return tabs[0] || null;
    });
  }

  function sendToBackground(message) {
    return new Promise(function (resolve) {
      chrome.runtime.sendMessage(message, function (response) {
        if (chrome.runtime.lastError) {
          resolve(null);
          return;
        }
        resolve(response);
      });
    });
  }

  function setStatus(text, isError) {
    var el = document.getElementById('status');
    el.textContent = text || '';
    el.className = 'status' + (isError ? ' error' : '');
  }

  function refreshUI() {
    getActiveTab().then(function (tab) {
      if (!tab) {
        document.getElementById('url').textContent = 'No active tab';
        document.getElementById('count').textContent = '0 events';
        return;
      }
      document.getElementById('url').textContent = tab.url || '—';
      sendToBackground({ action: 'getLogCount', tabId: tab.id }).then(function (res) {
        if (res) {
          document.getElementById('count').textContent = res.count + ' events';
        } else {
          document.getElementById('count').textContent = '0 events';
        }
      });
    });
  }

  chrome.storage.local.get(['meetingCorrelationId', 'participantName'], function (stored) {
    var el = document.getElementById('meetingId');
    if (el && stored.meetingCorrelationId) el.value = stored.meetingCorrelationId;
    var pn = document.getElementById('participantName');
    if (pn && stored.participantName) pn.value = stored.participantName;
  });
  document.getElementById('participantName').addEventListener('change', function () {
    var val = this.value.trim();
    chrome.storage.local.set({ participantName: val || '' });
  });
  document.getElementById('meetingId').addEventListener('change', function () {
    var val = this.value.trim();
    chrome.storage.local.set({ meetingCorrelationId: val || '' });
  });

  document.getElementById('download').addEventListener('click', function () {
    getActiveTab().then(function (tab) {
      if (!tab) {
        setStatus('No active tab', true);
        return;
      }
      sendToBackground({ action: 'getLog', tabId: tab.id }).then(function (res) {
        if (!res) {
          setStatus('Could not get log.', true);
          return;
        }
        if (res.log == null) res.log = [];
        var log = res.log;
        var url = res.url || tab.url || '';
        if (!url && log.length) url = log[0].url || '';
        var sessionId = res.sessionId || null;
        var meetingCorrelationId = res.meetingCorrelationId || document.getElementById('meetingId').value.trim() || null;
        var participantName = res.participantName || document.getElementById('participantName').value.trim() || null;
        if (meetingCorrelationId) chrome.storage.local.set({ meetingCorrelationId: meetingCorrelationId });
        if (participantName) chrome.storage.local.set({ participantName: participantName });
        var exportedAt = new Date().toISOString();
        var ts = exportedAt.replace(/[:.]/g, '-');
        var nameSuffix = participantName ? '-' + participantName.replace(/[\s\u0000-\u001f\\/:*?"<>|]/g, '-').replace(/-+/g, '-').slice(0, 40) : '';
        var baseName = 'webrtc-log-' + ts + nameSuffix;

        var exportPayload = {
          sessionId: sessionId,
          meetingCorrelationId: meetingCorrelationId,
          participantName: participantName,
          url: url,
          exportedAt: exportedAt,
          eventCount: log.length,
          events: log,
        };
        var json = JSON.stringify(exportPayload, null, 2);
        var blobJson = new Blob([json], { type: 'application/json' });
        var urlJson = URL.createObjectURL(blobJson);

        var lines = [];
        lines.push('WebRTC Conversation Log');
        lines.push('URL: ' + url);
        lines.push('Session ID: ' + (sessionId || '—'));
        lines.push('Participant: ' + (participantName || '—'));
        lines.push('Meeting / correlation ID: ' + (meetingCorrelationId || '—'));
        lines.push('Exported: ' + exportedAt);
        lines.push('Events: ' + log.length);
        lines.push('');
        log.forEach(function (entry) {
          lines.push('[' + (entry.timestamp || '') + '] ' + (entry.event || '') + ' (conn: ' + (entry.connectionId || '') + ')');
          if (entry.data && Object.keys(entry.data).length) {
            lines.push('  ' + JSON.stringify(entry.data));
          }
          lines.push('');
        });
        var text = lines.join('\n');
        var blobText = new Blob([text], { type: 'text/plain' });
        var urlText = URL.createObjectURL(blobText);

        var aJson = document.createElement('a');
        aJson.href = urlJson;
        aJson.download = baseName + '.json';
        aJson.click();
        URL.revokeObjectURL(urlJson);

        var aText = document.createElement('a');
        aText.href = urlText;
        aText.download = baseName + '.txt';
        aText.click();
        URL.revokeObjectURL(urlText);

        setStatus('Downloaded ' + baseName + '.json and .txt');
        refreshUI();
      });
    });
  });

  document.getElementById('clear').addEventListener('click', function () {
    getActiveTab().then(function (tab) {
      if (!tab) {
        setStatus('No active tab', true);
        return;
      }
      sendToBackground({ action: 'clearLog', tabId: tab.id }).then(function (res) {
        setStatus(res ? 'Log cleared' : 'Could not clear');
        refreshUI();
      });
    });
  });

  refreshUI();
})();
