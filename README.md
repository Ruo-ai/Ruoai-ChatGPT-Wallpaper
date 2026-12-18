# Ruoai · ChatGPT 壁纸

**v1.1 正式版 | 娱乐 / 个性化 | 免费开源** · [English](README_EN.md) · [隐私政策](docs/privacy.html)

让 ChatGPT 拥有自己的背景。任何人均可免费使用、学习、修改、分享和再发布本项目原创代码（包括商业使用），遵守 MIT 许可并保留版权声明即可。娱乐是项目定位，并非使用限制。第三方组件适用各自许可证；本项目不附送 Steam 工坊壁纸。独立项目，与 OpenAI、Wallpaper Engine 无官方关联。


## 效果展示 / 壁纸来源

以下为实际使用界面截图，不是随扩展附送的壁纸资源。

### ChatGPT 动态壁纸效果
![ChatGPT 壁纸效果](docs/screenshots/chatgpt-wallpaper.webp)

### Wallpaper Engine 壁纸库
![壁纸库](docs/screenshots/wallpaper-library.webp)

### 我的壁纸与设置
![设置](docs/screenshots/wallpaper-settings.webp)

### 示例壁纸与版权声明

以上示例壁纸均来自 [Wallpaper Engine（壁纸引擎）](https://store.steampowered.com/app/431960/) 的 [Steam 创意工坊](https://steamcommunity.com/app/431960/workshop/)，仅用于展示本扩展的实际运行效果，为用户提供个性化背景设置参考。

本项目不包含、不提供、不分发上述第三方壁纸的原始资源文件。若您喜欢示例中的壁纸，请自行前往 Wallpaper Engine 创意工坊搜索、订阅并下载相关资源，再通过本扩展导入使用。

特别感谢 Steam 创意工坊中《就这样吧》《粉黛红妆改版》《黑发girl》《girl-红妆》《girl-金蝶》《loveliss v3 - alexa...》等优秀壁纸作品的创作者，感谢他们的创意、设计与无私分享，让我们能够体验更加丰富、精美的个性化背景效果。也欢迎大家前往 Wallpaper Engine 创意工坊，搜索自己喜欢的壁纸作品，为这些优秀作品点赞、收藏并支持原作者。

所有第三方壁纸及美术作品的版权均归其各自权利人所有，不属于本项目 MIT 开源许可证的授权范围。请尊重原创作品，支持原作者。

本项目为免费开源的娱乐及个性化工具，与 OpenAI、Wallpaper Engine 及 Steam 不存在官方合作或隶属关系。如相关权利人对展示内容存在异议，欢迎通过 GitHub Issues 联系我们，我们将及时处理。


## 功能

- 内置星空、科技、山水主题；支持本地图片、视频、兼容的 Wallpaper Engine 场景和网页项目。
- 壁纸库支持本地下载收藏、搜索、下载状态筛选、去重；小窗每页六张，常用优先。
- 调整暗化程度、缩放、位置、显示方式；可关闭扩展恢复原样。
- 可选窗口共享，仅展示画面，不请求声音。兼容性因项目、浏览器和硬件而异。

## 方法一：从 Edge 商店安装（审核通过后）

1. 打开 https://microsoftedge.microsoft.com/addons/ ，搜索 `Ruoai · ChatGPT 壁纸`。
2. 找到对应发布者 Ruoai 的扩展，点击获取，再点击添加扩展。
3. 打开 https://chatgpt.com/ ，刷新页面。点击工具栏拼图图标，找到扩展并固定。

当前商店仍待正式审核，尚无可确认的商品链接。未上架时请用方法二。

## 方法二：下载 ZIP 手动安装（无需编程）

1. 下载 [v1.1 安装包](releases/Ruoai_ChatGPT_Wallpaper_v1.1.zip)（GitHub 上点击文件后选择 Download raw file，或在正式 Release 中下载）。
2. 右键 ZIP → 全部解压缩，选择固定目录，例如 `D:\RuoaiWallpaper`。确认该目录直接包含 `manifest.json`，不要选择外层目录或 ZIP 文件。
3. 在 Edge 地址栏输入 `edge://extensions/`，开启开发人员模式，点击加载解压缩的扩展，选择上述目录。Chrome 对应 `chrome://extensions/`，兼容性需自行验证。
4. 打开或刷新 ChatGPT，点击工具栏扩展图标即可使用。不要同时启用多个版本，也不要删除已加载的目录。

## 如何使用壁纸

1. 打开扩展小窗，开启右上角开关，点击内置主题即可体验。
2. 点击选择本地图片 / 视频 / scene.pkg，选择自己的文件；导入后可在我的壁纸中再次选择。
3. Wallpaper Engine 用户可打开壁纸库，选择 Steam 的 `steamapps/workshop/content/431960` 文件夹（实际位置取决于 Steam 库），也可选择单个项目目录或导入 ZIP。
4. 点击实时渲染应用壁纸；点击下载到我的壁纸仅保存、不切换当前背景。已下载可筛选，收藏可翻页或删除。
5. 调整暗化、构图、缩放和位置；动态场景可查看首帧、帧率及错误提示。仅对可信项目启用脚本。
6. 应用窗口模式：先运行可信壁纸程序，再从壁纸库选择已运行的应用窗口，在浏览器授权界面选中壁纸专用窗口；保持壁纸库标签页打开，停止共享即可恢复背景。

限制：单项目保存上限 200 MiB；ZIP 不支持加密、分卷或 ZIP64；部分场景 shader、脚本、视频编码可能不兼容。不要导入不可信资源。扩展不启动 EXE。

## 方法三：下载源码并自行修改（从零开始）

### 1. 获取源码

无需 Git：在 GitHub 仓库点击 Code → Download ZIP，解压，进入 `extension/`。

使用 Git：先从 https://git-scm.com/ 安装 Git，打开 PowerShell，执行（仓库正式发布后可用）：

```powershell
git clone https://github.com/Ruo-ai/Ruoai-ChatGPT-Wallpaper.git
cd Ruoai-ChatGPT-Wallpaper
```

### 2. 编辑代码

使用 VS Code（https://code.visualstudio.com/）打开仓库文件夹。无需 npm install 即可加载现有扩展。

| 文件 | 用途 |
|---|---|
| extension/manifest.json | 名称、版本、权限、入口 |
| extension/popup.html / popup.css / popup.js | 小窗布局、样式、交互 |
| extension/content.js / content.css | ChatGPT 页面背景及透明样式 |
| extension/library.html / library.js / library-core.js | 壁纸库与导入 |
| extension/media-store.js | 本地资源存储 |
| extension/appearance.js | 外观设置 |
| extension/scene-render.js / project-render.js / layers.js | 场景与网页渲染 |
| extension/assets/ | 内置主题及图标 |
| extension/vendor/ | 第三方渲染依赖 |

入门练习：打开 `extension/manifest.json`，将 `name` 改为 `我的 ChatGPT 壁纸`，保存（保持合法 JSON）。再按方法二加载 `extension/` 文件夹，而不是仓库根目录。

### 3. 让修改生效

每次修改后打开 `edge://extensions/`，找到自己的扩展，点击重新加载，再刷新 ChatGPT 和壁纸库页面。若改了 `scene-render.js`、`project-render.js` 或沙箱 CSS，先安装 Python 3，在仓库根目录运行 `python extension/tests/build_renderer.py` 重新生成沙箱 HTML，然后重新加载。

### 4. 测试与分享

安装 Node.js 后可运行 `node extension/tests/test_sources.cjs` 和 `node extension/tests/test_render.cjs`。浏览器测试另需 Python Playwright、Chromium 及相应测试资源；详见 `extension/README.txt`。部分历史测试可能依赖本地环境，不保证直接通过。

建议先验证主题切换、导入、收藏、分页、删除、刷新恢复和禁用恢复。不要把个人壁纸、账号信息或缓存提交到仓库。

分享修改版：压缩 `extension/` 内的运行文件（排除 tests），确保 ZIP 根目录包含 manifest.json。别人可按方法二安装。若要发布自己的商店版本，需要自己的开发者账号、合规审核和相应品牌说明；不得冒充官方项目。

## 常见问题

- 无法加载：确认选中 manifest.json 所在目录，查看扩展管理页的错误。
- 背景不变：确认开关已开、只启用一个版本，刷新 ChatGPT。
- 动态场景失败：尝试重新加载原始场景、兼容模式或使用本地视频。
- 更新：备份后替换原目录文件并重新加载，尽量不要卸载原扩展，以免丢失本地收藏。
- 隐私：见 [隐私政策](docs/privacy.html)，删除收藏不会删除原始磁盘文件。

## 许可与反馈

原创代码采用 [MIT](LICENSE)。第三方许可及源码入口见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。请通过 GitHub Issues 反馈，附版本、浏览器、复现步骤和脱敏截图。安全问题请参考 [SECURITY.md](SECURITY.md)。
