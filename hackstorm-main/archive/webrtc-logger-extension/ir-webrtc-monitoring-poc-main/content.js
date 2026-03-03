// WebRTC Monitoring Content Script
// Injects the monitoring script into page context and relays messages to background

(function() {
  'use strict';

  // Only run in main frame
  const isMainFrame = window.self === window.top;
  if (!isMainFrame) {
    return; // Don't run in iframes
  }

  // Prevent duplicate initialization
  if (window.__webrtcMonitorContentLoaded) {
    return;
  }
  window.__webrtcMonitorContentLoaded = true;

  console.log('[WebRTC Monitor] Content script loaded');

  // Notify background script
  function notifyBackground(message) {
    try {
      chrome.runtime.sendMessage(message).catch(() => {});
    } catch (e) {
      // Extension context may be invalidated
    }
  }

  // Check if extension context is valid
  function isExtensionValid() {
    try {
      return !!chrome.runtime.id;
    } catch (e) {
      return false;
    }
  }

  // Inject the monitoring script into page context
  function injectScript() {
    // Check if already injected
    if (document.querySelector('script[data-webrtc-monitor]')) {
      return;
    }

    if (!isExtensionValid()) {
      console.warn('[WebRTC Monitor] Extension context invalid, please reload page');
      return;
    }

    try {
      const script = document.createElement('script');
      script.src = chrome.runtime.getURL('injected.js');
      script.setAttribute('data-webrtc-monitor', 'true');
      script.onload = () => {
        console.log('[WebRTC Monitor] Monitoring script injected');
      };
      script.onerror = (e) => {
        console.error('[WebRTC Monitor] Failed to inject script:', e);
      };

      (document.head || document.documentElement).appendChild(script);
    } catch (e) {
      console.error('[WebRTC Monitor] Injection error:', e.message);
    }
  }

  // Listen for messages from injected script
  window.addEventListener('message', (event) => {
    if (event.source !== window) return;

    const { type, connectionId, flows, connectionState, iceConnectionState } = event.data;

    if (type === 'webrtc-stats' && flows) {
      notifyBackground({
        type: 'metricsUpdate',
        connectionId,
        url: window.location.href,
        metrics: { connectionId, flows, timestamp: Date.now() },
        connectionState,
        iceConnectionState
      });
    }
  });

  // Inject when DOM is ready
  if (document.head || document.documentElement) {
    injectScript();
  } else {
    document.addEventListener('DOMContentLoaded', injectScript, { once: true });
  }

  // Notify background that content script is ready
  notifyBackground({
    type: 'contentScriptReady',
    url: window.location.href
  });
})();
