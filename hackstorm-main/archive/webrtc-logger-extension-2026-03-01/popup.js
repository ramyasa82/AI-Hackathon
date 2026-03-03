/**
 * Popup: show log count, download log file (JSON + text), clear log.
 * Logging runs on all non-blocked sites when the extension is enabled.
 */
(function () {
  'use strict';

  var BLOCKED_HOSTS = ['meet.google.com'];

  function getActiveTab() {
    return chrome.tabs.query({ active: true, currentWindow: true }).then(function (tabs) {
      return tabs[0] || null;
    });
  }

  function getHostname(url) {
    try {
      var a = document.createElement('a');
      a.href = url || '';
      return a.hostname || '';
    } catch (e) {
      return '';
    }
  }

  function isBlockedSite(url) {
    var host = getHostname(url);
    return BLOCKED_HOSTS.some(function (blocked) {
      return host === blocked || host.endsWith('.' + blocked);
    });
  }

  function sendToTab(tab, message) {
    return new Promise(function (resolve) {
      if (!tab || !tab.id) {
        resolve(null);
        return;
      }
      chrome.tabs.sendMessage(tab.id, message, function (response) {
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
      if (isBlockedSite(tab.url)) {
        document.getElementById('count').textContent = 'Logging disabled on this site';
        return;
      }
      sendToTab(tab, { action: 'getLogCount' }).then(function (res) {
        if (res) {
          document.getElementById('count').textContent = res.count + ' events';
        } else {
          document.getElementById('count').textContent = '0 events';
        }
      });
    });
  }

  document.getElementById('download').addEventListener('click', function () {
    getActiveTab().then(function (tab) {
      if (!tab) {
        setStatus('No active tab', true);
        return;
      }
      sendToTab(tab, { action: 'getLog' }).then(function (res) {
        if (!res || !res.log) {
          setStatus('Could not get log. Reload the page and try again.', true);
          return;
        }
        var log = res.log;
        var url = res.url || tab.url || '';
        var ts = new Date().toISOString().replace(/[:.]/g, '-');
        var baseName = 'webrtc-log-' + ts;

        var json = JSON.stringify(log, null, 2);
        var blobJson = new Blob([json], { type: 'application/json' });
        var urlJson = URL.createObjectURL(blobJson);

        var lines = [];
        lines.push('WebRTC Conversation Log');
        lines.push('URL: ' + url);
        lines.push('Exported: ' + new Date().toISOString());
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
      sendToTab(tab, { action: 'clearLog' }).then(function (res) {
        setStatus(res ? 'Log cleared' : 'Could not clear (reload page)');
        refreshUI();
      });
    });
  });

  refreshUI();
})();
