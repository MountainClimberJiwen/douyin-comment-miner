// options.js
// Settings page for LLM provider configuration.
// Settings are stored in chrome.storage.local under 'llmSettings' and are
// the single source of truth used by background.js when running analysis.

const SETTINGS_KEY = 'llmSettings';

// Provider presets: baseUrl/model are defaults the user can still override.
const PROVIDERS = {
  'kimi-coding': {
    baseUrl: 'https://agent-gw.kimi.com/coding',
    model: 'k2p6',
    needsClawId: true,
  },
  'kimi': {
    baseUrl: 'https://api.moonshot.cn',
    model: 'kimi-latest',
  },
  'openai': {
    baseUrl: 'https://api.openai.com',
    model: 'gpt-4o-mini',
  },
  'deepseek': {
    baseUrl: 'https://api.deepseek.com',
    model: 'deepseek-chat',
  },
  'dashscope': {
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode',
    model: 'qwen-plus',
  },
  'zhipu': {
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4-flash',
  },
  'custom': {
    baseUrl: '',
    model: '',
  },
};

const providerSelect = document.getElementById('provider');
const apiKeyInput = document.getElementById('apiKey');
const baseUrlInput = document.getElementById('baseUrl');
const modelInput = document.getElementById('model');
const clawIdInput = document.getElementById('clawId');
const clawIdGroup = document.getElementById('clawIdGroup');
const saveBtn = document.getElementById('saveBtn');
const testBtn = document.getElementById('testBtn');
const statusDiv = document.getElementById('status');

function showStatus(message, type = 'info') {
  statusDiv.textContent = message;
  statusDiv.className = `status ${type}`;
}

function hideStatus() {
  statusDiv.className = 'status';
}

function readForm() {
  return {
    provider: providerSelect.value,
    apiKey: apiKeyInput.value.trim(),
    baseUrl: baseUrlInput.value.trim().replace(/\/+$/, ''),
    model: modelInput.value.trim(),
    clawId: clawIdInput.value.trim(),
  };
}

// "https://api.example.com/v1" -> "https://api.example.com/*"
function originPattern(baseUrl) {
  try {
    return `${new URL(baseUrl).origin}/*`;
  } catch {
    return null;
  }
}

// Ask the user (via Chrome's permission prompt) for access to the LLM
// endpoint's origin. Must be the first await inside a user-gesture handler
// (button click) so Chrome still counts the gesture; if the origin was
// already granted, request() resolves true without showing a prompt.
async function requestHostPermission(baseUrl) {
  const origin = originPattern(baseUrl);
  if (!origin) return { ok: false, reason: 'invalid-url' };
  const granted = await chrome.permissions.request({ origins: [origin] });
  return granted ? { ok: true } : { ok: false, reason: 'denied', origin };
}

function fillForm(settings) {
  providerSelect.value = settings.provider || 'kimi-coding';
  apiKeyInput.value = settings.apiKey || '';
  baseUrlInput.value = settings.baseUrl || '';
  modelInput.value = settings.model || '';
  clawIdInput.value = settings.clawId || '';
  updateClawIdVisibility();
}

function updateClawIdVisibility() {
  const preset = PROVIDERS[providerSelect.value] || {};
  clawIdGroup.classList.toggle('hidden', !preset.needsClawId);
}

// Switching provider fills in the preset baseUrl/model, but never touches
// the API key the user already typed.
providerSelect.addEventListener('change', () => {
  const preset = PROVIDERS[providerSelect.value] || {};
  baseUrlInput.value = preset.baseUrl || '';
  modelInput.value = preset.model || '';
  updateClawIdVisibility();
  hideStatus();
});

async function loadSettings() {
  const stored = await chrome.storage.local.get([SETTINGS_KEY, 'kimiApiKey', 'kimiBaseUrl', 'kimiModel', 'kimiClawId']);
  if (stored[SETTINGS_KEY]) {
    fillForm(stored[SETTINGS_KEY]);
    return;
  }
  // Migrate from the old Kimi-only popup fields if they exist.
  if (stored.kimiApiKey || stored.kimiBaseUrl) {
    fillForm({
      provider: 'kimi-coding',
      apiKey: stored.kimiApiKey || '',
      baseUrl: stored.kimiBaseUrl || PROVIDERS['kimi-coding'].baseUrl,
      model: stored.kimiModel || PROVIDERS['kimi-coding'].model,
      clawId: stored.kimiClawId || '',
    });
    return;
  }
  fillForm({ provider: 'kimi-coding', ...PROVIDERS['kimi-coding'] });
}

async function saveSettings() {
  const settings = readForm();
  await chrome.storage.local.set({ [SETTINGS_KEY]: settings });
  return settings;
}

saveBtn.addEventListener('click', async () => {
  const settings = readForm();
  if (!settings.apiKey) {
    showStatus('请填写 API Key', 'error');
    return;
  }
  if (!settings.baseUrl) {
    showStatus('请填写接入点 Base URL', 'error');
    return;
  }
  const perm = await requestHostPermission(settings.baseUrl);
  await saveSettings();
  if (perm.ok) {
    showStatus('设置已保存', 'success');
  } else if (perm.reason === 'invalid-url') {
    showStatus('设置已保存，但接入点 URL 格式不正确，请检查', 'error');
  } else {
    showStatus(`设置已保存，但你拒绝了访问 ${perm.origin} 的权限，分析功能将无法调用该接口。重新保存可再次授权。`, 'error');
  }
});

// Resolve the full chat completions URL from a base URL:
// - a full .../chat/completions URL is used as-is
// - a base ending in /vN (e.g. .../v1, .../v4) gets /chat/completions
// - anything else gets /v1/chat/completions
function resolveEndpoint(baseUrl) {
  if (baseUrl.endsWith('/chat/completions')) return baseUrl;
  if (/\/v\d+$/.test(baseUrl)) return `${baseUrl}/chat/completions`;
  return `${baseUrl}/v1/chat/completions`;
}

function buildHeaders(settings) {
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${settings.apiKey}`,
  };
  if (settings.provider === 'kimi-coding') {
    headers['User-Agent'] = 'Desktop Kimi Claw Plugin';
    if (settings.clawId) headers['X-Kimi-Claw-ID'] = settings.clawId;
  }
  return headers;
}

testBtn.addEventListener('click', async () => {
  const settings = readForm();
  if (!settings.apiKey) {
    showStatus('请填写 API Key', 'error');
    return;
  }
  if (!settings.baseUrl || !settings.model) {
    showStatus('请填写接入点和模型名称', 'error');
    return;
  }
  const perm = await requestHostPermission(settings.baseUrl);
  if (!perm.ok) {
    showStatus(perm.reason === 'invalid-url'
      ? '接入点 URL 格式不正确，请检查'
      : `你拒绝了访问 ${perm.origin} 的权限，无法测试连接`, 'error');
    return;
  }

  testBtn.disabled = true;
  showStatus('正在测试连接...', 'info');
  try {
    const res = await fetch(resolveEndpoint(settings.baseUrl), {
      method: 'POST',
      headers: buildHeaders(settings),
      body: JSON.stringify({
        model: settings.model,
        messages: [{ role: 'user', content: '你好，请回复"连接成功"四个字即可。' }],
        max_tokens: 20,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || `HTTP ${res.status}`);
    }
    const data = await res.json();
    const content = data.choices?.[0]?.message?.content || '';
    await saveSettings();
    showStatus(`连接成功，模型返回：${content.substring(0, 50) || '(空响应)'}。设置已自动保存。`, 'success');
  } catch (err) {
    console.error(err);
    showStatus(`连接失败: ${err.message}`, 'error');
  } finally {
    testBtn.disabled = false;
  }
});

loadSettings();
