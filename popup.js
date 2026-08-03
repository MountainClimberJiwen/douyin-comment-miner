// popup.js
// The popup is a pure view: it renders the task state persisted by
// background.js in chrome.storage.local ('minerState') and only sends
// start commands. Closing the popup never interrupts running tasks.

document.addEventListener('DOMContentLoaded', () => {
  const extractBtn = document.getElementById('extractBtn');
  const analyzeBtn = document.getElementById('analyzeBtn');
  const exportBtn = document.getElementById('exportBtn');
  const settingsBtn = document.getElementById('settingsBtn');
  const promptInput = document.getElementById('prompt');
  const statusDiv = document.getElementById('status');
  const resultsDiv = document.getElementById('results');
  const commentCountSpan = document.getElementById('commentCount');
  const videoTitleSpan = document.getElementById('videoTitle');
  const progressDiv = document.getElementById('progress');
  const progressBar = document.getElementById('progressBar');
  const commentsPanel = document.getElementById('commentsPanel');
  const commentsSummary = document.getElementById('commentsSummary');
  const commentsList = document.getElementById('commentsList');

  const STATE_KEY = 'minerState';
  const SETTINGS_KEY = 'llmSettings';

  settingsBtn.addEventListener('click', () => chrome.runtime.openOptionsPage());

  function showStatus(message, type = 'info') {
    statusDiv.textContent = message;
    statusDiv.className = `status ${type}`;
  }

  function setProgress(percent, visible) {
    progressDiv.classList.toggle('show', visible);
    progressBar.style.width = `${percent}%`;
  }

  function renderResults(analysis) {
    resultsDiv.innerHTML = '';
    resultsDiv.classList.add('show');

    const title = document.createElement('h3');
    title.textContent = '🎯 需求分析结果';
    resultsDiv.appendChild(title);

    const lines = analysis.split('\n').filter(line => line.trim());
    const ul = document.createElement('ul');

    lines.forEach(line => {
      const li = document.createElement('li');
      let cleanLine = line.replace(/^\s*[-*\d]+\.\s*/, '').replace(/\*\*/g, '');
      li.textContent = cleanLine;
      ul.appendChild(li);
    });

    resultsDiv.appendChild(ul);
  }

  // Render the extracted comment list in the collapsible panel.
  function renderComments(comments) {
    commentsList.innerHTML = '';
    if (!comments || comments.length === 0) {
      commentsPanel.classList.remove('show');
      return;
    }
    commentsSummary.textContent = `查看评论（${comments.length} 条）`;
    comments.forEach(c => {
      const li = document.createElement('li');
      li.textContent = c.text;
      if (c.likes) {
        const likes = document.createElement('span');
        likes.className = 'likes';
        likes.textContent = `❤ ${c.likes}`;
        li.appendChild(likes);
      }
      commentsList.appendChild(li);
    });
    commentsPanel.classList.add('show');
  }

  // A task that stays in extracting/analyzing longer than this without a
  // state update is considered dead (the service worker was killed
  // mid-task), so the popup must not stay locked forever.
  const STALE_MS = 5 * 60 * 1000;

  // Render the persisted task state. Called on popup open and on every
  // storage change while the popup is alive.
  function render(state) {
    const s = state || { status: 'idle' };
    const isBusyStatus = s.status === 'extracting' || s.status === 'analyzing';
    const stale = isBusyStatus && s.updatedAt && (Date.now() - s.updatedAt > STALE_MS);
    const busy = isBusyStatus && !stale;

    if (stale) {
      showStatus('上次任务长时间无响应，可能已中断，请重新操作', 'error');
    } else if (s.message) {
      const type = s.status === 'error' ? 'error'
        : (s.status === 'extracted' || s.status === 'done') ? 'success'
        : 'info';
      showStatus(s.message, type);
    }

    setProgress(typeof s.progress === 'number' ? s.progress : 0, busy);

    const comments = s.comments || [];
    if (comments.length > 0) {
      const title = s.videoInfo?.title || '';
      commentCountSpan.textContent = `评论: ${comments.length}`;
      videoTitleSpan.textContent = title.substring(0, 15) + (title.length > 15 ? '...' : '');
    }
    renderComments(comments);

    if (s.analysis) {
      renderResults(s.analysis);
    } else {
      resultsDiv.classList.remove('show');
      resultsDiv.innerHTML = '';
    }

    extractBtn.disabled = busy;
    analyzeBtn.disabled = busy || comments.length === 0;
    exportBtn.disabled = comments.length === 0;
  }

  chrome.storage.local.get(STATE_KEY, (result) => render(result[STATE_KEY]));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[STATE_KEY]) {
      render(changes[STATE_KEY].newValue);
    }
  });

  async function extractComments() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) {
      showStatus('找不到当前标签页', 'error');
      return;
    }
    chrome.runtime.sendMessage({ action: 'startExtract', tabId: tab.id, url: tab.url || '' });
  }

  async function analyzeNeeds() {
    const stored = await chrome.storage.local.get(SETTINGS_KEY);
    const settings = stored[SETTINGS_KEY];
    if (!settings || !settings.apiKey) {
      showStatus('请先在「设置」中配置 LLM 厂商和 API Key', 'error');
      chrome.runtime.openOptionsPage();
      return;
    }
    chrome.runtime.sendMessage({
      action: 'startAnalyze',
      prompt: promptInput.value.trim(),
    });
  }

  async function exportComments() {
    const stored = await chrome.storage.local.get(STATE_KEY);
    const s = stored[STATE_KEY] || {};
    const comments = s.comments || [];
    if (comments.length === 0) return;

    const info = s.videoInfo || { title: '', url: '' };
    const lines = [
      `视频标题: ${info.title || '未识别视频'}`,
      `视频链接: ${info.url || ''}`,
      `评论数量: ${comments.length}`,
      `导出时间: ${new Date().toLocaleString()}`,
      '',
      ...comments.map((c, i) => `${i + 1}. ${c.text} (赞: ${c.likes || 0})`),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const safeTitle = (info.title || 'douyin').replace(/[\\/:*?"<>|]/g, '_').substring(0, 30);
    const a = document.createElement('a');
    a.href = url;
    a.download = `comments-${safeTitle}-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  extractBtn.addEventListener('click', extractComments);
  analyzeBtn.addEventListener('click', analyzeNeeds);
  exportBtn.addEventListener('click', exportComments);
});
