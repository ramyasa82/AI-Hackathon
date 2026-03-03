// Popup script to display WebRTC metrics

let refreshInterval = null;

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('refreshBtn').addEventListener('click', refreshMetrics);
  refreshMetrics();
  refreshInterval = setInterval(refreshMetrics, 1500);
});

window.addEventListener('beforeunload', () => {
  if (refreshInterval) clearInterval(refreshInterval);
});

function refreshMetrics() {
  chrome.storage.local.get(['webrtcMetrics'], (result) => {
    const metrics = result.webrtcMetrics || {};
    const tabs = Object.values(metrics);

    const emptyState = document.getElementById('emptyState');
    const metricsContainer = document.getElementById('metricsContainer');

    if (tabs.length === 0) {
      emptyState.style.display = 'block';
      metricsContainer.style.display = 'none';
      return;
    }

    emptyState.style.display = 'none';
    metricsContainer.style.display = 'block';

    chrome.tabs.query({}, (allTabs) => {
      const tabMap = {};
      allTabs.forEach(tab => tabMap[tab.id] = tab);
      renderMetrics(tabs, tabMap);
    });
  });
}

function renderMetrics(tabs, tabMap) {
  const container = document.getElementById('metricsContainer');
  container.innerHTML = '';

  tabs.forEach(tabData => {
    const tab = tabMap[tabData.tabId];
    const tabUrl = tab?.url || tabData.url || 'Unknown';
    const domain = getDomainFromUrl(tabUrl);

    const tabCard = document.createElement('div');
    tabCard.className = 'tab-card';

    // Header
    const tabHeader = document.createElement('div');
    tabHeader.className = 'tab-header';

    const tabTitle = document.createElement('div');
    tabTitle.className = 'tab-title';
    tabTitle.textContent = domain || 'Unknown Tab';

    const tabUrlEl = document.createElement('div');
    tabUrlEl.className = 'tab-url';
    tabUrlEl.textContent = tabUrl;
    tabUrlEl.title = tabUrl;

    tabHeader.appendChild(tabTitle);
    tabHeader.appendChild(tabUrlEl);
    tabCard.appendChild(tabHeader);

    // Show each connection separately (matches console output)
    const connections = Object.values(tabData.connections || {});

    if (connections.length === 0) {
      const noFlows = document.createElement('div');
      noFlows.className = 'no-flows';
      noFlows.textContent = 'No media flows detected yet...';
      tabCard.appendChild(noFlows);
    } else {
      connections.forEach((conn, connIdx) => {
        const connContainer = document.createElement('div');
        connContainer.className = 'connection-container';
        connContainer.style.marginBottom = '12px';

        const flows = conn.flows || [];
        if (flows.length === 0) {
          const noFlows = document.createElement('div');
          noFlows.className = 'no-flows';
          noFlows.textContent = 'No flows';
          connContainer.appendChild(noFlows);
        } else {
          // Show flows in same order as console
          flows.forEach((flow, idx) => {
            connContainer.appendChild(createFlowCard(flow, idx));
          });
        }

        tabCard.appendChild(connContainer);
      });
    }

    container.appendChild(tabCard);
  });
}

function createFlowCard(flow, idx) {
  const card = document.createElement('div');
  card.className = 'flow-card';

  // Dim inactive flows
  if (flow.label === 'inactive' || flow.hasTraffic === false) {
    card.style.opacity = '0.5';
  }

  const header = document.createElement('div');
  header.className = 'flow-header';

  const flowType = document.createElement('div');
  flowType.className = `flow-type flow-type-${flow.kind}`;

  // Build label: "Video (outbound)" or "Video (outbound) [screen]"
  let labelText = `${capitalize(flow.kind)} (${flow.direction})`;
  if (flow.label) {
    labelText += ` [${flow.label}]`;
  }
  flowType.textContent = labelText;
  header.appendChild(flowType);
  card.appendChild(header);

  const grid = document.createElement('div');
  grid.className = 'metrics-grid';

  grid.appendChild(createMetricCard('Latency',
    flow.latency != null ? `${flow.latency.toFixed(1)} ms` : 'N/A',
    flow.latency, { good: 100, warning: 200 }));

  grid.appendChild(createMetricCard('Jitter',
    flow.jitter != null ? `${flow.jitter.toFixed(1)} ms` : 'N/A',
    flow.jitter, { good: 30, warning: 50 }));

  grid.appendChild(createMetricCard('Packet Loss',
    flow.packetLoss != null ? `${flow.packetLoss.toFixed(2)}%` : 'N/A',
    flow.packetLoss, { good: 1, warning: 3 }));

  card.appendChild(grid);

  // Add 5-tuple info
  if (flow.fiveTuple) {
    const t = flow.fiveTuple;
    const types = t.localType && t.remoteType ? ` [${t.localType}↔${t.remoteType}]` : '';
    const tupleEl = document.createElement('div');
    tupleEl.className = 'five-tuple';
    tupleEl.style.fontSize = '10px';
    tupleEl.style.color = '#666';
    tupleEl.style.marginTop = '6px';
    tupleEl.style.fontFamily = 'monospace';
    tupleEl.textContent = `${t.localIp}:${t.localPort} ↔ ${t.remoteIp}:${t.remotePort} (${t.protocol})${types}`;
    card.appendChild(tupleEl);
  }

  return card;
}

function createMetricCard(label, value, numericValue, thresholds) {
  const card = document.createElement('div');
  card.className = 'metric-card';

  const labelEl = document.createElement('div');
  labelEl.className = 'metric-label';
  labelEl.textContent = label;

  const valueEl = document.createElement('div');
  valueEl.className = 'metric-value';
  valueEl.textContent = value;

  if (numericValue != null && !isNaN(numericValue)) {
    if (numericValue > thresholds.warning) {
      valueEl.classList.add('metric-bad');
    } else if (numericValue > thresholds.good) {
      valueEl.classList.add('metric-warning');
    } else {
      valueEl.classList.add('metric-good');
    }
  } else {
    valueEl.classList.add('metric-na');
  }

  card.appendChild(labelEl);
  card.appendChild(valueEl);
  return card;
}

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function getDomainFromUrl(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}
