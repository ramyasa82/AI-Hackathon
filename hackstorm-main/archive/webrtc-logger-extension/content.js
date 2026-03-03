/**
 * Content script: injects inject.js on all pages except blocked hosts (e.g. Google Meet).
 * Same additive-only pattern as ir-webrtc-monitoring-poc — no per-site opt-in.
 */
(function () {
  'use strict';

  const MESSAGE_TYPE = 'WEBRTC_LOGGER';
  const INJECT_SOURCE = 'webrtc-logger-inject';

  /** Sites where we never inject (e.g. Google Meet). */
  const BLOCKED_HOSTS = ['meet.google.com'];

  const logEntries = [];
  const MAX_ENTRIES = 50000;

  function injectScript() {
    try {
      const script = document.createElement('script');
      script.src = chrome.runtime.getURL('inject.js');
      script.onload = function () {
        script.remove();
      };
      (document.head || document.documentElement).appendChild(script);
    } catch (e) {
      console.warn('[WebRTC Logger] Inject failed', e);
    }
  }

  function onMessage(event) {
    if (event.source !== window || event.data?.type !== MESSAGE_TYPE || event.data?.source !== INJECT_SOURCE) {
      return;
    }
    const payload = event.data.payload;
    if (!payload) return;
    logEntries.push({
      ...payload,
      url: window.location.href,
    });
    if (logEntries.length > MAX_ENTRIES) {
      logEntries.shift();
    }
  }

  window.addEventListener('message', onMessage);

  function isBlocked() {
    try {
      const host = window.location.hostname || '';
      return BLOCKED_HOSTS.some(function (blocked) {
        return host === blocked || host.endsWith('.' + blocked);
      });
    } catch (e) {
      return false;
    }
  }

  if (!isBlocked()) {
    injectScript();
  }

  chrome.runtime.onMessage.addListener(function (request, _sender, sendResponse) {
    if (request.action === 'getLog') {
      sendResponse({ log: logEntries.slice(), url: window.location.href });
      return true;
    }
    if (request.action === 'clearLog') {
      logEntries.length = 0;
      sendResponse({ ok: true });
      return true;
    }
    if (request.action === 'getLogCount') {
      sendResponse({ count: logEntries.length, url: window.location.href });
      return true;
    }
    return false;
  });
})();
