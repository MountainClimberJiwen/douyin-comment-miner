// content.js
// Runs on douyin.com/video/* pages, extracts comments and responds to popup messages.

(function() {
  'use strict';

  // Prevent multiple injections
  if (window.__douyinCommentMinerInstalled) return;
  window.__douyinCommentMinerInstalled = true;

  const sleep = (ms) => new Promise(r => setTimeout(r, ms));

  // Modal ID extraction helpers
  function getModalId() {
    const href = location.href;
    const m = href.match(/modal_id=(\d+)/) || href.match(/\/video\/(\d+)/);
    return m ? m[1] : '';
  }

  function getVideoTitle() {
    const selectors = [
      'h1',
      '[data-e2e="video-title"]',
      '.title',
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && el.textContent.trim()) return el.textContent.trim();
    }
    return document.title.replace(' - 抖音', '').trim();
  }

  function getVideoAuthor() {
    const userInfo = document.querySelector('[data-e2e="user-info"]');
    if (userInfo) {
      // Author name is the text of the first user link inside the user-info card
      const authorLink = userInfo.querySelector('a[href*="/user/"]') || userInfo.querySelector('a');
      if (authorLink && authorLink.textContent.trim()) return authorLink.textContent.trim();
      const titleDiv = userInfo.querySelector('[data-click-from="title"]');
      if (titleDiv && titleDiv.textContent.trim()) return titleDiv.textContent.trim();
      const firstLine = userInfo.innerText.split('\n')[0];
      if (firstLine && firstLine.trim()) return firstLine.trim();
    }
    const el = document.querySelector('[data-e2e="video-author"]') || document.querySelector('.u9tve46U');
    return el ? el.textContent.trim() : '';
  }

  // Close login / modal overlays that block the UI.
  // Only hide elements that look like real overlay layers (fixed/absolute,
  // covering the viewport) and never hide containers holding the video
  // player or the comment list — the video detail page itself is rendered
  // inside elements whose class names contain "modal".
  function closeOverlays() {
    const video = document.querySelector('video');
    const commentList = getCommentList();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const selectors = [
      '[class*="login"]',
      '[class*="Login"]',
      '[class*="modal"]',
      '[class*="Modal"]',
      '[class*="dialog"]',
      '[class*="Dialog"]',
      '[class*="mask"]',
      '[class*="Mask"]',
    ];
    selectors.forEach(sel => {
      document.querySelectorAll(sel).forEach(el => {
        if (!(el instanceof HTMLElement)) return;
        if (video && el.contains(video)) return;
        if (commentList && el.contains(commentList)) return;
        const cs = getComputedStyle(el);
        if (cs.position !== 'fixed' && cs.position !== 'absolute') return;
        const r = el.getBoundingClientRect();
        if (r.width < vw * 0.8 || r.height < vh * 0.8) return;
        el.style.display = 'none';
        el.style.pointerEvents = 'none';
      });
    });
    document.body.style.overflow = '';
  }

  // Pause the current video and prevent auto-switching
  function pauseVideo() {
    const video = document.querySelector('video');
    if (video) {
      video.pause();
      video.muted = true;
      video.loop = true;
      if (video.currentTime > video.duration * 0.7) video.currentTime = 1;
    }
    return video ? video.paused : true;
  }

  // Disable the auto-play-next toggle ("连播")
  function disableAutoplay() {
    const all = [...document.querySelectorAll('*')];
    const lianbo = all.find(el => (el.innerText || '').trim() === '连播');
    if (lianbo && lianbo.click) {
      lianbo.click();
      return true;
    }
    return false;
  }

  // Open the comments panel
  function openCommentsPanel() {
    const all = [...document.querySelectorAll('div, span, button')];
    const countBtn = all.find(el => {
      const t = el.textContent.trim();
      const r = el.getBoundingClientRect();
      return /^\d+$/.test(t) && r.width > 30 && r.height > 30 && r.top >= 300 && r.top <= 420;
    });
    if (countBtn) {
      countBtn.click();
      return true;
    }
    const textBtn = all.find(el => el.textContent.trim() === '评论' && el.children.length === 0);
    if (textBtn) {
      textBtn.click();
      return true;
    }
    return false;
  }

  // Get the comment list container
  function getCommentList() {
    return document.querySelector('[data-e2e="comment-list"]')
      || document.querySelector('[class*="comment-mainContent"]')
      || document.querySelector('[class*="comment-list"]')
      || document.querySelector('[class*="commentList"]');
  }

  // Comment item selector
  function getCommentItems() {
    const list = getCommentList();
    if (!list) return [];
    const byE2e = list.querySelectorAll('[data-e2e="comment-item"]');
    if (byE2e.length) return byE2e;
    const byClass = list.querySelectorAll('[class*="comment-item"]');
    if (byClass.length) return byClass;
    return list.children;
  }

  // Parse a single comment element
  function parseComment(el) {
    if (!el) return null;

    const isReply = el.closest && (el.closest('[class*="replyContainer"]') !== null);

    // The info wrap contains username and the "..." menu; it sits right before the content.
    const infoWrap = el.querySelector('[class*="comment-item-info-wrap"]');

    const usernameEl =
      el.querySelector('[data-e2e="comment-username"]') ||
      (infoWrap && (infoWrap.querySelector('a[href*="/user/"]') || infoWrap.querySelector('a'))) ||
      el.querySelector('a[href*="/user/"]') ||
      el.querySelector('a');
    const username = usernameEl ? usernameEl.textContent.trim() : '';

    const contentEl =
      el.querySelector('[data-e2e="comment-content"]') ||
      el.querySelector('[class*="comment-content"]') ||
      (infoWrap && infoWrap.nextElementSibling) ||
      el.children[1];
    let content = '';
    if (contentEl) {
      const clone = contentEl.cloneNode(true);
      clone.querySelectorAll('.semi-tag, [class*="tag"], [class*="author-tag"]').forEach(t => t.remove());
      content = clone.textContent.trim();
      if (!content) {
        const emojis = [...contentEl.querySelectorAll('img')];
        content = emojis.map(img => img.alt || img.title || '[表情]').join('');
      }
    }

    // The stats container (like/share/reply) sits at the bottom; time is usually just before it.
    const statsContainer =
      el.querySelector('[data-e2e="comment-like-count"]')?.closest('[class*="comment-item-stats-container"]') ||
      el.querySelector('[class*="comment-item-stats-container"]');

    const timeEl =
      el.querySelector('[data-e2e="comment-time"]') ||
      el.querySelector('[class*="comment-time"]') ||
      (statsContainer && statsContainer.previousElementSibling) ||
      (contentEl && contentEl.nextElementSibling);
    const timeText = timeEl ? timeEl.textContent.trim() : '';
    const timeMatch = timeText.match(/(.+?)(?:\s*·\s*(.+))?$/);

    let likes = 0;
    if (statsContainer) {
      // The first direct child whose text is a plain number is the like count.
      const likeEl = [...statsContainer.children].find(c => /^\d+$/.test(c.textContent.trim())) ||
        statsContainer.querySelector('p, span, div');
      if (likeEl) {
        const num = parseInt(likeEl.textContent.replace(/[^\d]/g, ''), 10);
        if (!isNaN(num)) likes = num;
      }
    }

    const authorTag = el.querySelector('.semi-tag') || el.querySelector('[class*="author-tag"]');

    return {
      text: content,
      username: username,
      likes: likes,
      time: timeMatch ? timeMatch[1] : timeText,
      location: timeMatch ? (timeMatch[2] || '') : '',
      is_author: !!authorTag,
      is_reply: isReply,
    };
  }

  // Scroll inside the comment panel
  function scrollPanel(amount = 500) {
    const list = getCommentList();
    if (list) {
      list.scrollBy(0, amount);
      return true;
    }
    return false;
  }

  // Click "expand X replies" buttons
  function clickExpandButtons(max = 10) {
    const list = getCommentList();
    if (!list) return 0;

    const btns = [
      ...list.querySelectorAll('[class*="comment-reply-expand-btn"]'),
      ...list.querySelectorAll('button, span, div'),
    ].filter((b, i, arr) => arr.indexOf(b) === i).filter(b => {
      const directText = [...b.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join('');
      const t = directText || (b.textContent || '').trim();
      return t.startsWith('展开') && t.includes('回复');
    }).slice(0, max);

    let clicked = 0;
    btns.forEach(btn => {
      try {
        const rect = btn.getBoundingClientRect();
        const listRect = list.getBoundingClientRect();
        const relativeTop = rect.top - listRect.top + list.scrollTop;
        list.scrollTop = Math.max(0, relativeTop - 150);
        btn.click();
        clicked++;
      } catch (e) {
        // ignore
      }
    });
    return clicked;
  }

  // Ensure we are still on the target video page
  function ensureTarget(targetModalId) {
    if (!targetModalId) return true;
    const current = getModalId();
    if (current && current !== targetModalId) {
      location.href = `https://www.douyin.com/jingxuan?modal_id=${targetModalId}`;
      return false;
    }
    return true;
  }

  // Main extraction routine
  async function extractComments(maxScroll = 60, maxComments = 500) {
    const targetModalId = getModalId();

    closeOverlays();
    pauseVideo();
    disableAutoplay();

    // Try to open comments panel if not already open
    const list = getCommentList();
    if (!list || list.querySelectorAll('[data-e2e="comment-item"]').length === 0) {
      openCommentsPanel();
      await sleep(1500);
    }

    closeOverlays();
    pauseVideo();
    disableAutoplay();

    const comments = [];
    const seen = new Set();
    let prevHeight = 0;
    let noChangeCount = 0;

    // Phase 1: scroll to load comments
    for (let i = 0; i < maxScroll; i++) {
      ensureTarget(targetModalId);
      closeOverlays();
      pauseVideo();

      const items = getCommentItems();
      let newFound = 0;
      items.forEach(el => {
        const c = parseComment(el);
        if (!c || !c.text) return;
        const key = c.username + '::' + c.text + '::' + c.time;
        if (seen.has(key)) return;
        seen.add(key);
        comments.push(c);
        newFound++;
      });

      if (comments.length >= maxComments) break;

      const panel = getCommentList();
      const height = panel ? panel.scrollHeight : 0;
      if (height === prevHeight) {
        noChangeCount++;
        if (noChangeCount >= 4) break;
      } else {
        noChangeCount = 0;
      }
      prevHeight = height;

      scrollPanel(500);
      await sleep(1000);
    }

    // Phase 2: expand replies
    for (let r = 0; r < 20; r++) {
      ensureTarget(targetModalId);
      const clicked = clickExpandButtons(15);
      if (clicked === 0) break;
      await sleep(1000);
    }

    // Phase 3: scroll again after expanding
    for (let i = 0; i < 20; i++) {
      ensureTarget(targetModalId);
      closeOverlays();
      pauseVideo();

      const items = getCommentItems();
      let newFound = 0;
      items.forEach(el => {
        const c = parseComment(el);
        if (!c || !c.text) return;
        const key = c.username + '::' + c.text + '::' + c.time;
        if (seen.has(key)) return;
        seen.add(key);
        comments.push(c);
        newFound++;
      });

      if (comments.length >= maxComments) break;
      scrollPanel(500);
      await sleep(800);
    }

    return comments;
  }

  // Listen for messages from popup/background
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'extractComments') {
      extractComments(request.maxScroll || 60, request.maxComments || 500)
        .then(comments => {
          sendResponse({
            success: true,
            comments: comments,
            title: getVideoTitle(),
            author: getVideoAuthor(),
            url: window.location.href,
            count: comments.length,
          });
        })
        .catch(err => {
          sendResponse({
            success: false,
            error: err.message,
          });
        });
      return true; // Keep channel open for async
    }

    if (request.action === 'ping') {
      sendResponse({ pong: true, url: window.location.href });
      return true;
    }
  });

  console.log('[Douyin Comment Miner] Content script installed');
})();
