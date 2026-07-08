# Douyin Comment Miner

抖音评论需求挖掘插件 — 从抖音网页版视频中提取评论，用 Kimi AI 分析评论中暴露的潜在需求。

## 功能

- 📍 自动识别当前抖音网页版视频
- 📝 自动滚动加载并提取评论
- 🧠 调用 Kimi 大模型分析评论需求
- 📊 输出按强度排序的需求列表

## 安装

### Chrome / Edge 浏览器

1. 下载本插件文件夹
2. 打开浏览器扩展管理页面：`chrome://extensions/`
3. 开启右上角「开发者模式」
4. 点击「加载已解压的扩展」
5. 选择本插件文件夹

## 使用

1. 打开抖音网页版任意视频
2. 点击浏览器右上角插件图标
3. 输入 Kimi API Key
4. 点击「提取当前视频评论」
5. 等待提取完成后，点击「AI 分析需求」

## 配置

插件需要 Kimi API Key，可在插件弹窗中输入，也会自动保存到浏览器本地存储。

- 获取 API Key: https://platform.moonshot.cn/

## 技术栈

- Manifest V3
- 纯 JavaScript 内容脚本
- Kimi API (Moonshot AI)

## 注意事项

- 抖音网页版结构可能会变，如果提取失败请反馈
- 建议先滚动加载部分评论后再提取，体验更好
- API Key 仅存储在本地，不会上传到任何服务器

## License

MIT

---

## Author & Contact

**MountainClimberJiwen** — 纪文

- 📧 Email: ljwscu@gmail.com
- 💬 WeChat: 扫码添加好友

  <img src="assets/wechat-contact-qr.jpg" width="200" alt="WeChat QR Code">

- 🐙 GitHub: [@MountainClimberJiwen](https://github.com/MountainClimberJiwen)

## Support This Project

如果这个项目对你有帮助，欢迎请我喝杯咖啡 ☕

**Buy Me a Coffee** 🍵

<img src="assets/payment-qr.jpg" width="200" alt="Support QR Code">

> "每一杯咖啡，都是对一个工程师深夜写代码的温柔慰藉。"
