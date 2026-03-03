/**
 * Service worker for WebRTC Logger. Used for future optional features (e.g. persistent storage).
 */
chrome.runtime.onInstalled.addListener(function () {
  console.log('WebRTC Conversation Logger installed');
});
