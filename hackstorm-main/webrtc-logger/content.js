/**
 * Content script: injects inject.js into page context (same pattern as ir-webrtc-monitoring-poc).
 * Runs on all sites including Google Meet. Injection when DOM is ready to match working plugin.
 */
(function () {
  'use strict';

  const isMainFrame = window.self === window.top;
  if (!isMainFrame) return;

  if (window.__webrtcLoggerContentLoaded) return;
  window.__webrtcLoggerContentLoaded = true;

  const MESSAGE_TYPE = 'WEBRTC_LOGGER';
  const INJECT_SOURCE = 'webrtc-logger-inject';

  function randomId() {
    return Math.random().toString(36).slice(2, 11) + '-' + Math.random().toString(36).slice(2, 9);
  }
  const sessionId = randomId();

  function injectScript() {
    if (document.querySelector('script[data-webrtc-logger]')) return;
    try {
      if (!chrome.runtime || !chrome.runtime.id) return;
      const script = document.createElement('script');
      script.src = chrome.runtime.getURL('inject.js');
      script.setAttribute('data-webrtc-logger', 'true');
      script.onload = function () {
        script.remove();
      };
      (document.head || document.documentElement).appendChild(script);
    } catch (e) {
      console.warn('[WebRTC Logger] Inject failed', e);
    }
  }

  function onMessage(event) {
    if (event.source !== window || event.data?.type !== MESSAGE_TYPE || event.data?.source !== INJECT_SOURCE) return;
    const payload = event.data.payload;
    if (!payload) return;
    chrome.runtime.sendMessage({
      action: 'appendLog',
      entry: {
        ...payload,
        url: window.location.href,
        sessionId: sessionId,
      },
    });
  }

  window.addEventListener('message', onMessage);

  if (document.head || document.documentElement) {
    injectScript();
  } else {
    document.addEventListener('DOMContentLoaded', injectScript, { once: true });
  }
})();
