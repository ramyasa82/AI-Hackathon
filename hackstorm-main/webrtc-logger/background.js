/**
 * Service worker for WebRTC Logger. Holds log per tab so it survives page reload (e.g. cancel meeting).
 */
var MAX_ENTRIES = 50000;
var logByTab = Object.create(null);

function getTabId(sender) {
  return sender && sender.tab && sender.tab.id;
}

chrome.runtime.onMessage.addListener(function (request, sender, sendResponse) {
  var tabId = request.tabId !== undefined ? request.tabId : getTabId(sender);

  if (request.action === 'appendLog') {
    if (tabId == null) {
      sendResponse({ ok: false });
      return false;
    }
    if (!logByTab[tabId]) logByTab[tabId] = [];
    var log = logByTab[tabId];
    log.push(request.entry);
    if (log.length > MAX_ENTRIES) log.shift();
    sendResponse({ ok: true });
    return false;
  }

  if (request.action === 'getLog') {
    var id = request.tabId != null ? request.tabId : tabId;
    var log = (id != null && logByTab[id]) ? logByTab[id].slice() : [];
    chrome.storage.local.get(['meetingCorrelationId', 'participantName'], function (stored) {
      var first = log.length ? log[0] : null;
      sendResponse({
        log: log,
        url: first ? first.url : null,
        sessionId: first ? first.sessionId : null,
        meetingCorrelationId: stored.meetingCorrelationId || null,
        participantName: stored.participantName || null,
      });
    });
    return true;
  }

  if (request.action === 'getLogCount') {
    var cid = request.tabId != null ? request.tabId : tabId;
    var count = (cid != null && logByTab[cid]) ? logByTab[cid].length : 0;
    sendResponse({ count: count, sessionId: null });
    return false;
  }

  if (request.action === 'clearLog') {
    var clearId = request.tabId != null ? request.tabId : tabId;
    if (clearId != null && logByTab[clearId]) {
      logByTab[clearId].length = 0;
    }
    sendResponse({ ok: true });
    return false;
  }

  return false;
});

chrome.tabs.onRemoved.addListener(function (tabId) {
  delete logByTab[tabId];
});

chrome.runtime.onInstalled.addListener(function () {
  console.log('WebRTC Conversation Logger installed');
});
