// background.js
// Service worker for Douyin Comment Miner extension.
// Orchestrates extraction and AI analysis so tasks survive the popup closing.
// Progress and results are persisted in chrome.storage.local under 'minerState';
// the popup is only a view that renders that state.

const STATE_KEY = 'minerState';
const SETTINGS_KEY = 'llmSettings';

async function setState(patch) {
  const stored = await chrome.storage.local.get(STATE_KEY);
  const prev = stored[STATE_KEY] || {};
  await chrome.storage.local.set({
    [STATE_KEY]: { ...prev, ...patch, updatedAt: Date.now() },
  });
}

// Load LLM settings, migrating the legacy Kimi-only popup fields if needed.
async function getSettings() {
  const stored = await chrome.storage.local.get([SETTINGS_KEY, 'kimiApiKey', 'kimiBaseUrl', 'kimiModel', 'kimiClawId']);
  if (stored[SETTINGS_KEY]) return stored[SETTINGS_KEY];
  if (stored.kimiApiKey) {
    return {
      provider: 'kimi-coding',
      apiKey: stored.kimiApiKey,
      baseUrl: stored.kimiBaseUrl || 'https://agent-gw.kimi.com/coding',
      model: stored.kimiModel || 'k2p6',
      clawId: stored.kimiClawId || '',
    };
  }
  return null;
}

// Resolve the full chat completions URL from a base URL:
// - a full .../chat/completions URL is used as-is
// - a base ending in /vN (e.g. .../v1, .../v4) gets /chat/completions
// - anything else gets /v1/chat/completions
function resolveEndpoint(baseUrl) {
  if (baseUrl.endsWith('/chat/completions')) return baseUrl;
  if (/\/v\d+$/.test(baseUrl)) return `${baseUrl}/chat/completions`;
  return `${baseUrl}/v1/chat/completions`;
}

async function callLLM({ settings, body }) {
  const baseUrl = (settings.baseUrl || '').replace(/\/+$/, '');
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${settings.apiKey}`,
  };
  if (settings.provider === 'kimi-coding') {
    headers['User-Agent'] = 'Desktop Kimi Claw Plugin';
    if (settings.clawId) headers['X-Kimi-Claw-ID'] = settings.clawId;
  }
  // Abort long-hanging requests so a stuck call surfaces as an error
  // instead of leaving the task in 'analyzing' forever.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120000);
  let res;
  try {
    res = await fetch(resolveEndpoint(baseUrl), {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('请求超时（120秒），请检查接入点或稍后重试');
    throw err;
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || `HTTP ${res.status}`);
  }
  return res.json();
}

// Send a message to the tab's content script; if it is not injected yet
// (page opened before the extension was loaded/reloaded), inject it on demand
// and retry once.
async function sendToContentScript(tabId, message) {
  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch (err) {
    if (!/Receiving end does not exist|Could not establish connection/i.test(err.message)) throw err;
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
    return chrome.tabs.sendMessage(tabId, message);
  }
}

async function startExtract(tabId, tabUrl) {
  if (!tabUrl || !tabUrl.includes('douyin.com')) {
    await setState({ status: 'error', message: '请先打开抖音网页版视频页面 (douyin.com/...)' });
    return;
  }

  await setState({
    status: 'extracting',
    message: '正在注入脚本提取评论...',
    progress: 20,
    comments: [],
    videoInfo: { title: '', url: tabUrl },
    analysis: '',
  });

  try {
    const result = await sendToContentScript(tabId, { action: 'extractComments' });

    if (!result || result.error) {
      throw new Error(result?.error || '提取失败，请检查页面是否加载完成');
    }

    const comments = result.comments || [];
    if (comments.length === 0) {
      throw new Error('未提取到评论，请尝试向下滚动加载更多评论后重试');
    }

    await setState({
      status: 'extracted',
      message: `成功提取 ${comments.length} 条评论，可以点击 AI 分析`,
      progress: 100,
      comments,
      videoInfo: { title: result.title || '未识别视频', url: tabUrl },
    });
  } catch (err) {
    console.error(err);
    await setState({ status: 'error', message: `提取出错: ${err.message}` });
  }
}

async function startAnalyze(prompt) {
  const stored = await chrome.storage.local.get(STATE_KEY);
  const state = stored[STATE_KEY] || {};
  const comments = state.comments || [];
  const videoInfo = state.videoInfo || { title: '', url: '' };

  if (comments.length === 0) {
    await setState({ status: 'error', message: '请先提取评论' });
    return;
  }

  const settings = await getSettings();
  if (!settings || !settings.apiKey) {
    await setState({ status: 'error', message: '请先在「设置」中配置 LLM 厂商和 API Key' });
    return;
  }
  if (!settings.baseUrl || !settings.model) {
    await setState({ status: 'error', message: 'LLM 接入点或模型未配置，请检查「设置」' });
    return;
  }

  // The endpoint origin is an optional host permission granted from the
  // settings page; if it is missing (e.g. user denied the prompt), fail
  // with a clear message instead of a raw network error.
  try {
    const origin = `${new URL(settings.baseUrl).origin}/*`;
    const granted = await chrome.permissions.contains({ origins: [origin] });
    if (!granted) {
      await setState({ status: 'error', message: `尚未授权访问 ${origin}，请打开「设置」重新保存一次以完成授权` });
      return;
    }
  } catch {
    await setState({ status: 'error', message: '接入点 URL 格式不正确，请检查「设置」' });
    return;
  }

  await setState({ status: 'analyzing', message: '正在调用 AI 分析需求...', progress: 30, analysis: '' });

  try {
    const commentsText = comments
      .map((c, i) => `${i + 1}. ${c.text} (赞: ${c.likes})`)
      .join('\n');

    const systemPrompt = '你是一位专业的消费者需求分析师，擅长从社交媒体评论中发现商业机会。';
    const userPrompt = `${prompt}\n\n视频信息：\n标题：${videoInfo.title}\nURL：${videoInfo.url}\n\n评论内容（共 ${comments.length} 条）：\n\n${commentsText}`;

    const data = await callLLM({
      settings,
      body: {
        model: settings.model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        max_tokens: 2000,
      },
    });

    const analysis = data.choices?.[0]?.message?.content || data.choices?.[0]?.message?.reasoning_content || '';

    await setState({
      status: 'done',
      message: '分析完成！',
      progress: 100,
      analysis,
    });
  } catch (err) {
    console.error(err);
    await setState({ status: 'error', message: `AI 分析失败: ${err.message}` });
  }
}

chrome.runtime.onInstalled.addListener(() => {
  console.log('[Douyin Comment Miner] Extension installed');
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'startExtract') {
    startExtract(request.tabId, request.url);
    sendResponse({ ok: true });
    return;
  }
  if (request.action === 'startAnalyze') {
    startAnalyze(request.prompt || '');
    sendResponse({ ok: true });
    return;
  }
});
