// Background Service Worker
// Coordinates data from all tabs and manages storage

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const tabId = sender.tab?.id;

  if (message.type === 'metricsUpdate' && tabId && message.metrics) {
    handleMetricsUpdate(message, tabId);
  } else if (message.type === 'connectionClosed' && tabId) {
    handleConnectionClosed(message, tabId);
  }
});

// Handle metrics update from content script
function handleMetricsUpdate(message, tabId) {
  chrome.storage.local.get(['webrtcMetrics'], (result) => {
    const metrics = result.webrtcMetrics || {};
    const connectionId = message.connectionId;

    if (!metrics[tabId]) {
      metrics[tabId] = {
        tabId: tabId,
        url: message.url || '',
        connections: {},
        lastUpdate: Date.now()
      };
    }

    metrics[tabId].connections[connectionId] = {
      connectionId: connectionId,
      flows: message.metrics.flows || [],
      timestamp: message.metrics.timestamp || Date.now(),
      lastUpdate: Date.now(),
      connectionState: message.connectionState,
      iceConnectionState: message.iceConnectionState
    };

    metrics[tabId].lastUpdate = Date.now();
    metrics[tabId].url = message.url || metrics[tabId].url;

    chrome.storage.local.set({ webrtcMetrics: metrics });
  });
}

// Handle connection closed
function handleConnectionClosed(message, tabId) {
  chrome.storage.local.get(['webrtcMetrics'], (result) => {
    const metrics = result.webrtcMetrics || {};

    if (metrics[tabId]?.connections[message.connectionId]) {
      delete metrics[tabId].connections[message.connectionId];

      if (Object.keys(metrics[tabId].connections).length === 0) {
        delete metrics[tabId];
      }

      chrome.storage.local.set({ webrtcMetrics: metrics });
    }
  });
}

// Clean up metrics when tabs are closed
chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.local.get(['webrtcMetrics'], (result) => {
    const metrics = result.webrtcMetrics || {};
    if (metrics[tabId]) {
      delete metrics[tabId];
      chrome.storage.local.set({ webrtcMetrics: metrics });
    }
  });
});

// Periodic cleanup of stale data (every 30 seconds)
setInterval(() => {
  chrome.storage.local.get(['webrtcMetrics'], (result) => {
    const metrics = result.webrtcMetrics || {};
    const now = Date.now();
    let updated = false;

    Object.keys(metrics).forEach(tabId => {
      const tab = metrics[tabId];

      if (!tab.connections || Object.keys(tab.connections).length === 0) {
        delete metrics[tabId];
        updated = true;
        return;
      }

      // Remove connections stale for more than 60 seconds
      Object.keys(tab.connections).forEach(connId => {
        const conn = tab.connections[connId];
        if (now - conn.lastUpdate > 60000) {
          delete tab.connections[connId];
          updated = true;
        }
      });

      if (Object.keys(tab.connections).length === 0) {
        delete metrics[tabId];
        updated = true;
      }
    });

    if (updated) {
      chrome.storage.local.set({ webrtcMetrics: metrics });
    }
  });
}, 30000);
