// popup.js

document.addEventListener('DOMContentLoaded', () => {
  const extractBtn = document.getElementById('extractBtn');
  const analyzeBtn = document.getElementById('analyzeBtn');
  const apiKeyInput = document.getElementById('apiKey');
  const promptInput = document.getElementById('prompt');
  const statusDiv = document.getElementById('status');
  const resultsDiv = document.getElementById('results');
  const commentCountSpan = document.getElementById('commentCount');
  const videoTitleSpan = document.getElementById('videoTitle');
  const progressDiv = document.getElementById('progress');
  const progressBar = document.getElementById('progressBar');

  let extractedComments = [];
  let videoInfo = { title: '', url: '' };

  // Load saved API key
  chrome.storage.local.get(['kimiApiKey'], (result) => {
    if (result.kimiApiKey) {
      apiKeyInput.value = result.kimiApiKey;
    }
  });

  // Save API key on change
  apiKeyInput.addEventListener('change', () => {
    chrome.storage.local.set({ kimiApiKey: apiKeyInput.value.trim() });
  });

  function showStatus(message, type = 'info') {
    statusDiv.textContent = message;
    statusDiv.className = `status ${type}`;
  }

  function setProgress(percent) {
    progressDiv.classList.add('show');
    progressBar.style.width = `${percent}%`;
    if (percent >= 100) {
      setTimeout(() => progressDiv.classList.remove('show'), 500);
    }
  }

  function renderResults(analysis) {
    resultsDiv.innerHTML = '';
    resultsDiv.classList.add('show');

    const title = document.createElement('h3');
    title.textContent = '🎯 需求分析结果';
    resultsDiv.appendChild(title);

    // Parse markdown-style lists
    const lines = analysis.split('\n').filter(line => line.trim());
    const ul = document.createElement('ul');
    
    lines.forEach(line => {
      const li = document.createElement('li');
      // Remove markdown list markers and bold
      let cleanLine = line.replace(/^\s*[-*\d]+\.\s*/, '').replace(/\*\*/g, '');
      li.textContent = cleanLine;
      ul.appendChild(li);
    });

    resultsDiv.appendChild(ul);
  }

  async function extractComments() {
    extractBtn.disabled = true;
    analyzeBtn.disabled = true;
    showStatus('正在注入脚本提取评论...', 'info');
    setProgress(20);

    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      
      if (!tab.url || !tab.url.includes('douyin.com/video')) {
        showStatus('请先打开抖音网页版视频页面 (douyin.com/video/...)', 'error');
        extractBtn.disabled = false;
        return;
      }

      // Send message to content script to extract comments
      const result = await chrome.tabs.sendMessage(tab.id, { action: 'extractComments' });
      
      if (!result || result.error) {
        showStatus(result?.error || '提取失败，请检查页面是否加载完成', 'error');
        extractBtn.disabled = false;
        return;
      }

      extractedComments = result.comments || [];
      videoInfo = {
        title: result.title || '未识别视频',
        url: tab.url,
      };

      commentCountSpan.textContent = `评论: ${extractedComments.length}`;
      videoTitleSpan.textContent = videoInfo.title.substring(0, 15) + (videoInfo.title.length > 15 ? '...' : '');

      if (extractedComments.length === 0) {
        showStatus('未提取到评论，请尝试向下滚动加载更多评论后重试', 'error');
        extractBtn.disabled = false;
        return;
      }

      setProgress(100);
      showStatus(`成功提取 ${extractedComments.length} 条评论，可以点击 AI 分析`, 'success');
      analyzeBtn.disabled = false;
      extractBtn.disabled = false;

    } catch (err) {
      console.error(err);
      showStatus(`提取出错: ${err.message}`, 'error');
      extractBtn.disabled = false;
    }
  }

  async function analyzeNeeds() {
    if (extractedComments.length === 0) {
      showStatus('请先提取评论', 'error');
      return;
    }

    const apiKey = apiKeyInput.value.trim();
    if (!apiKey) {
      showStatus('请输入 Kimi API Key', 'error');
      apiKeyInput.focus();
      return;
    }

    analyzeBtn.disabled = true;
    extractBtn.disabled = true;
    showStatus('正在调用 Kimi AI 分析需求...', 'info');
    setProgress(30);

    try {
      // Prepare comments text
      const commentsText = extractedComments
        .map((c, i) => `${i + 1}. ${c.text} (赞: ${c.likes})`)
        .join('\n');

      const systemPrompt = '你是一位专业的消费者需求分析师，擅长从社交媒体评论中发现商业机会。';
      const userPrompt = `${promptInput.value.trim()}\n\n视频信息：\n标题：${videoInfo.title}\nURL：${videoInfo.url}\n\n评论内容（共 ${extractedComments.length} 条）：\n\n${commentsText}`;

      const response = await fetch('https://api.moonshot.cn/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: 'kimi-latest',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.7,
          max_tokens: 2000,
        }),
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error?.message || `HTTP ${response.status}`);
      }

      setProgress(80);
      const data = await response.json();
      const analysis = data.choices[0].message.content;

      setProgress(100);
      renderResults(analysis);
      showStatus('分析完成！', 'success');

    } catch (err) {
      console.error(err);
      showStatus(`AI 分析失败: ${err.message}`, 'error');
    } finally {
      analyzeBtn.disabled = false;
      extractBtn.disabled = false;
    }
  }

  extractBtn.addEventListener('click', extractComments);
  analyzeBtn.addEventListener('click', analyzeNeeds);
});
