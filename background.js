// background.js
// Service worker for Douyin Comment Miner extension.

chrome.runtime.onInstalled.addListener(() => {
  console.log('[Douyin Comment Miner] Extension installed');
});

// Optional: handle context menu or long-running tasks
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'proxyKimi') {
    // CORS proxy alternative: background can fetch from Kimi too
    fetch('https://api.moonshot.cn/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${request.apiKey}`,
      },
      body: JSON.stringify(request.body),
    })
      .then(async res => {
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error?.message || `HTTP ${res.status}`);
        }
        return res.json();
      })
      .then(data => sendResponse({ success: true, data }))
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true; // async
  }
});
