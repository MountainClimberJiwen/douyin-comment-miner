// content.js
// Runs on douyin.com/video/* pages, extracts comments and responds to popup messages.

(function() {
  'use strict';

  // Prevent multiple injections
  if (window.__douyinCommentMinerInstalled) return;
  window.__douyinCommentMinerInstalled = true;

  // Scroll and wait helper
  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  function getVideoTitle() {
    // Try multiple selectors for Douyin web title
    const selectors = [
      'h1[data-e2e="video-title"]',
      'h1',
      'span[data-e2e="video-title"]',
      '.title',
      '[class*="title"]',
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && el.textContent.trim()) {
        return el.textContent.trim();
      }
    }
    return document.title.replace(' - 抖音', '').trim();
  }

  function getCommentElements() {
    // Douyin web comment selectors (may change over time)
    const selectors = [
      '[data-e2e="comment-item"]',
      '[class*="comment-item"]',
      '[class*="comment"]',
      '[class*="CommentItem"]',
      '[class*="commentItem"]',
    ];
    for (const sel of selectors) {
      const els = document.querySelectorAll(sel);
      if (els.length > 0) return { elements: els, selector: sel };
    }
    return { elements: [], selector: null };
  }

  function parseComment(element) {
    // Try to extract text, username, likes, reply count
    let text = '';
    let username = '';
    let likes = 0;
    let replies = 0;

    // Text
    const textSelectors = [
      '[data-e2e="comment-content"]',
      '[class*="comment-content"]',
      '[class*="content"]',
      'span',
      'p',
    ];
    for (const sel of textSelectors) {
      const el = element.querySelector(sel);
      if (el && el.textContent.trim()) {
        text = el.textContent.trim();
        break;
      }
    }

    // Username
    const userSelectors = [
      '[data-e2e="comment-username"]',
      '[class*="user-name"]',
      '[class*="username"]',
      'a',
    ];
    for (const sel of userSelectors) {
      const el = element.querySelector(sel);
      if (el && el.textContent.trim()) {
        username = el.textContent.trim();
        break;
      }
    }

    // Likes
    const likeSelectors = [
      '[data-e2e="comment-like-count"]',
      '[class*="like-count"]',
      '[class*="likeCount"]',
    ];
    for (const sel of likeSelectors) {
      const el = element.querySelector(sel);
      if (el) {
        const num = parseInt(el.textContent.replace(/[^\d]/g, ''), 10);
        if (!isNaN(num)) {
          likes = num;
          break;
        }
      }
    }

    return {
      text: text,
      username: username,
      likes: likes,
      replies: replies,
      raw: element.outerHTML.substring(0, 200),
    };
  }

  async function extractComments(maxScroll = 10, maxComments = 200) {
    const comments = [];
    const seen = new Set();

    for (let i = 0; i < maxScroll; i++) {
      const { elements } = getCommentElements();
      let newFound = 0;

      for (const el of elements) {
        const parsed = parseComment(el);
        if (!parsed.text) continue;
        
        const key = parsed.text + '|' + parsed.username;
        if (seen.has(key)) continue;
        seen.add(key);
        comments.push(parsed);
        newFound++;
      }

      if (comments.length >= maxComments) break;

      // Scroll comments area to load more
      if (newFound === 0 && i > 2) break; // No more new comments

      // Find scrollable comment container
      const scrollSelectors = [
        '[data-e2e="comment-list"]',
        '[class*="comment-list"]',
        '[class*="commentList"]',
        '[class*="comment-container"]',
      ];
      let scrolled = false;
      for (const sel of scrollSelectors) {
        const container = document.querySelector(sel);
        if (container) {
          container.scrollTo(0, container.scrollHeight);
          scrolled = true;
          break;
        }
      }
      if (!scrolled) {
        window.scrollTo(0, document.body.scrollHeight);
      }

      await sleep(1200); // Wait for lazy loading
    }

    return comments;
  }

  // Listen for messages from popup/background
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'extractComments') {
      extractComments(request.maxScroll || 10, request.maxComments || 200)
        .then(comments => {
          sendResponse({
            success: true,
            comments: comments,
            title: getVideoTitle(),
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
