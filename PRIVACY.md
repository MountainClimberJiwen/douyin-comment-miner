# 隐私政策 / Privacy Policy

**抖音评论需求挖掘（Douyin Comment Miner）**
生效日期：2026-07-30

## 中文

### 我们收集什么

本扩展**不收集、上传或分享任何用户数据到开发者自己的服务器**——开发者没有运营任何服务器。

扩展在你本地浏览器中处理以下数据：

- **LLM 配置**（API Key、接入点地址、模型名称）：仅保存在浏览器本地 `chrome.storage.local` 中，仅用于向你自己配置的模型服务发起请求。
- **抖音评论内容**：仅在你主动点击"提取评论"时，从当前打开的抖音视频页面读取评论文本，临时保存在本地存储中，用于展示和导出。

### 数据发送给谁

仅在你主动点击"AI 分析需求"时，扩展会将评论文本和视频标题**直接发送到你本人在设置页中配置的 LLM 服务接入点**（如 Moonshot、OpenAI、DeepSeek 等），使用你自己的 API Key。该请求不经过任何第三方中转。

评论数据发送给 LLM 服务商后，其处理方式由该服务商的隐私政策约束，请查阅你选用的服务商的政策。

### 权限用途

- `storage`：保存你的 LLM 配置和提取结果（均在本地）。
- `activeTab` / `scripting`：在你点击提取按钮时，向当前抖音视频页注入脚本读取评论。
- `https://www.douyin.com/*`：在上述页面运行提取脚本。
- 可选主机权限：仅当你在设置页保存 LLM 接入点时，按你确认的域名逐一申请，用于调用模型 API。

### 联系我们

如有隐私相关问题，请通过 Chrome 应用商店页面提供的联系方式反馈。

---

## English

This extension does **not** collect, transmit, or share any user data to the developer. The developer operates no servers.

Data handled locally in your browser:

- **LLM settings** (API key, endpoint, model): stored only in local `chrome.storage.local`, used solely to call the model provider you configured yourself.
- **Douyin comments**: read from the currently open Douyin video page only when you click "extract", kept in local storage for display and export.

Comments and the video title are sent **directly to the LLM endpoint you configured in the settings page**, using your own API key, only when you click "AI analyze". No third-party relay is involved. Once sent, the data is governed by that provider's privacy policy.

Permissions are used solely for: local storage of settings/results, injecting the extraction script into the current Douyin tab on your click, and calling your chosen LLM API over origins you explicitly grant.

Last updated: 2026-07-30
