# 石化公文排版工具 (SINOPEC Document Formatter)

<p align="center">
  <img src="https://img.shields.io/badge/React-19.2-blue?logo=react&logoColor=white&style=flat-square" alt="React" />
  <img src="https://img.shields.io/badge/TypeScript-6.0-blue?logo=typescript&logoColor=white&style=flat-square" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Vite-8.0-purple?logo=vite&logoColor=white&style=flat-square" alt="Vite" />
  <img src="https://img.shields.io/badge/PizZip-3.2-orange?style=flat-square" alt="PizZip" />
  <img src="https://img.shields.io/badge/开源协议-MIT-green?style=flat-square" alt="License" />
</p>

<p align="center">
  <b>简体中文</b> | <a href="README_en.md">English</a>
</p>

石化公文排版工具是一款专为中国石化企业及各级行政机关定制的**高品质、100% 纯本地离线的单页 Web 应用 (SPA)**。它能够自动将日常杂乱、标点格式混乱的草稿文本，一键清洗、重排并规范化为完全符合国家标准及石化企业公文规范的高清排版文件。

当前版本：**v3.1.1**。模板管理页可基于任意内置或自定义样式直接下载含 `{{BODY_PLACEHOLDER}}` 的空白 Word 模板，旧版 `shihua-doc-formatter` 的模板数据会与已有新版模板安全合并。

本工具通过将传统的 Word VBA 排版宏算法完整移植并重构到前端浏览器沙箱中运行，**彻底消除了敏感文件在上传服务器解析时的数据外泄隐患**，为您提供一款现代、极速、安全的公文排版新方案。

---

## ✨ 核心特色

*   **VBA 排版算法前端深度重构**：
    *   **标点与格式清洗**：自动将中文语境下误用的半角括号、逗号等规范为全角，清除多余不可见字符和多余空格，并对列表进行悬挂缩进整理。
    *   **5级标题自动树形重编号**：深度解析并自动顺序累加重新计算多达5层嵌套标题（例如：`一、` $\rightarrow$ `（一）` $\rightarrow$ `1.` $\rightarrow$ `（1）` $\rightarrow$ `①`），自动修正点号与顿号的混用。
    *   **落款与日期自动格式化**：智能推导并右缩进落款单位与日期，自动将如 `2026/05/27` 等非标准日期字段大写规范化为符合公文标准的中文传统大写日期。
*   **同步联动双列标准管理器**：
    *   并排提供 **“公文标准：”** 与 **“公文类型：”** 两列联动选择框。内置标准包含 **中石化企业标准 (Q/SH 0758—2019)** 和 **国家通用公文标准 (GB/T 9704—2012)**。
    *   与 **“模板管理页”** 实现 100% 数据打通。您在模板编辑器里克隆、新建或导入的任何自定义排版模板，都会动态同步到左侧的标准下拉列表中，并实时支配右侧的 A4 实时预览排版与纸张样式。
*   **“其他”类型普通正文模板（空白模板）**：
    *   非常适用于书写普通的随笔、长文、纪要或自定义段落。在该模式下启动“扁平正文模式”，跳过发文字号、主送机关、落款日期等法定公文特定要素的硬性拆分与红线警告校验（避免红色红叉报错，提供绿色温馨诊断），默认以当前标准的“默认正文格式”（仿宋三号，27磅行距，两端对齐）优雅平铺。
    *   **保留大纲重编号**：即便在空白模板下，只要段落中出现了 `一、` 或 `（一）` 等，系统依然会自动对其进行标点校正和 1-5 级标题树重新顺序编号，保障极高的实用性。
*   **Word 底层 XML 字体提取与合规规范诊断**：
    *   **二进制字体析出**：基于 `PizZip` 二进制底层，自主解析 Word `.docx` 包内的 `styles.xml` 与 `document.xml`，深度提取每个段落所实际包含的东亚中文字体（eastAsia）和西文字体（ascii）。
    *   **合规性比对与大纲标红**：智能归一化字体别名后（如将 `simhei`、`heitisc` 对齐至黑体），结合 GBT 9704-2012 国家及石化企标规范进行期望字体比对，对字体不符的段落进行红色警告和诊断错误呈现，彻底消除了手工校对字体规范的难题。
*   **本地配置管理与公文历史追溯系统**：
*   **一键还原历史现场**：每次文本格式化后，系统自动依配置将排版数据与元数据写入本机 IndexedDB（上限 20 条，安全离线，支持检索与一键清空）。点击即可还原当时填写的文本、文种、元数据及模板选择；旧 localStorage 数据会自动迁移。
    *   **配置导入/导出体系**：支持在「系统设置」弹窗中，将本机的自定义排版模板、最近常用元数据和个性化设置一键打包导出为本地 `.json` 文件，并允许跨电脑/跨浏览器无感一键导入合并，极佳地服务了离线生产环境下的协同转移。
    *   **旧版无损迁移**：自动识别 `shihua-doc-formatter` 使用的 `customTemplates` 本地数据，并兼容导入旧版单模板及批量 JSON；旧存储键会原样保留作为回退备份。
*   **100% 离线运行，安全合规**：
*   **零业务 API 调用与文件上传**。所有 mammoth 文档解析、正则规则清洗和 docx 二进制文件压缩全部在您本机的浏览器沙箱中执行；若未配置静态 Word 模板，会自动使用本地 OOXML 生成器完成导出。

---

## 📸 运行快照与效果

### 1. 新版双列并排标准/类型选择器
![标准并排](review-screenshots/01_new_parallel_selectors.png)

### 2. A4 纸张实时预览与自动排版效果
![A4预览](review-screenshots/04_parsed_a4_preview.png)

### 3. 多维度格式诊断报告面板
![诊断面板](review-screenshots/05_diagnose_report_panel.png)

---

## 🚀 快速启动

从 [GitHub Releases](https://github.com/Superhedgehoger/shihuaGW/releases/latest) 下载预构建版本。免安装 ZIP 解压后，Windows 双击 `start.bat`，macOS 双击 `start-macos.command`。单文件 Web 版直接用浏览器打开 HTML。两种下载均可离线使用。

### 准备环境
- Node.js 22.12.0 或更高版本
- npm 10.0.0 或更高版本

### 安装依赖
克隆本项目仓库并安装依赖包：
```bash
git clone https://github.com/Superhedgehoger/shihuaGW.git
cd shihuaGW
npm install
```

### 开发模式运行
在本地启动 Vite 开发服务器：
```bash
npm run dev
```
打开浏览器访问 `http://localhost:5173/` 即可直接使用。

### 生产环境打包
将应用编译为轻量级、高度压缩的纯静态单页发布包：
```bash
npm run build
```
编译好的静态文件将被存放在 `dist/` 目录下，您可以将其部署在任何内网 Web 服务器或静态文件服务器上。

发布 GitHub Release 后，GitHub Actions 会自动生成 ZIP 和单文件 HTML，并上传到对应的 Release。本地可运行 `npm run release:package`，附件生成在 `release-dist/`。

### 质量验证

```bash
npm run typecheck
npm test
npm run test:e2e
npm run test:cli
```

端到端测试会启动本地静态预览，在 Chromium 中验证文本处理、三种模式和 Word 下载，不会上传文档内容。

### Node.js 命令行工具

```bash
npm run build:core
node dist-cli/shihua-core.mjs --help
```

命令行工具可读取 UTF-8 的 TXT、Markdown 和 DOCX 文件，在本机输出诊断 JSON 或格式化 DOCX。输入和输出都保留在本地。

```bash
node dist-cli/shihua-core.mjs --input ./notice.txt --doc-type 通知 --standard gb
```

```bash
node dist-cli/shihua-core.mjs \
  --input ./notice.docx \
  --doc-type 通知 \
  --standard gb \
  --metadata ./metadata.json \
  --output-json ./result.json \
  --output-docx ./formatted.docx
```

`metadata.json` 使用 `MetadataForm` 字段名，字段值为字符串。可选字段包括 `fileNumber`、`salutation`、`signoffOrg`、`signoffDate`、`cc`、`meetingNumber`、`drafter`、`dept`、`phone`、`deptReviewer`、`officeReviewer` 和 `approver`。省略 `--output-json` 时，JSON 写入标准输出。`--doc-type` 默认 `报告`，`--mode` 默认 `full`，`--standard` 默认 `qsh`。成功退出码为 `0`，参数、输入文件或导出失败时退出码为 `1`，错误信息写入标准错误。`--help` 显示完整参数说明。

JSON 输出包含 `structure`、`metadata`、`diagnosticReport`、`validationResults` 和 `fontReport`。诊断发现格式问题时仍完成处理并返回退出码 `0`，自动化调用方可检查诊断结果来决定后续操作。

---

## ⌨️ 全局快捷键

使用快捷键可以成倍提高公文排版处理效率：
-   **`Ctrl + Enter`**：一键自动执行文本解析、标点清洗与自动排版。
-   **`Ctrl + S`**：一键自动校验并触发标准公文 `.docx` 文档的导出下载。

---

### 2026-08-09 - shihua-doc-formatter 合并收口
*   **[兼容]** 新增旧版 `customTemplates` 自动迁移，映射页边距、字体、字号、粗体、对齐、缩进和行距。
*   **[兼容]** 模板管理页支持旧版 `{ templates: [...] }` 批量导出与单模板 JSON。
*   **[测试]** 新增 3 项旧模板迁移回归；旧项目功能完成并入后进入只读归档。

### v3.0.0 (2026-05-30) - 离线模板与规则引擎升级版
*   **[新增]** **离线自定义 Word 模板 (Base64)**：支持用户通过“模板管理页”直接上传带有 `{{BODY_PLACEHOLDER}}` 的自定义 `.docx` 模板文件，自动转换为 Base64 并利用浏览器本地缓存存储，导出排版文档时实现高保真结构无缝注入。
*   **[新增]** **浏览器端打印预览机制**：新增 A4 页面排版的独立 `@media print` 打印预览呈现，点击导出旁的预览按钮可直接调用浏览器进行完美分页与页边距复现打印。
*   **[重构]** **公文规则引擎 JSON 化**：将原先硬编码的正文提取、结构标红以及各类大纲解析校验正则彻底解耦。新增了 `qsh-rules.json` (石化标准) 与 `gb-rules.json` (国家标准) 等动态化可装配的配置表，并完善了基于 Vitest 的单元测试。
*   **[新增]** **模板市场聚合页**：支持更直观地网格化查看、应用与删除自定义模板。

---

### v2.7.3 (2026-05-30)
*   **[修复]** **模板注入路径样式同步**：`injectIntoTemplate`（有 Word 模板文件时的注入路径）不再使用静态 `PARA_STYLES`，改为与 `buildDocxFromScratch` 一致，均调用 `elementStyleToWordStyle()` 从当前 `TemplateConfig` 动态读取样式，修复了有模板文件时用户自定义样式无效的隐性风险。
*   **[修复]** **最近元数据实际写入**：将 `addRecentMetadata()` 的实际调用添加到 `useDocumentStore.processDocument()` 中，尾随历史记录写入，修复了配置导出中“最近元数据”始终为空的缺陷。
*   **[修复]** **配置导入提示精确化**：设置弹窗的导入成功提示现展示 `importUserTemplates` 实际合并成功的模板数量，并明确显示因格式缺失而被跳过的模板数量和原因，不再仅依赖配置文件里记录的数字。

---

### v2.7.2 (2026-05-30)
*   **[修复]** **多公文类型结构校验同步导出阻断**：`validator.ts` 中的必填项校验（落款日期/机关、主送机关）现已覆盖报告、请示、通知、函、批复、决定、通报、意见等全部严格公文类型，落款日期/机关缺失时触发 `error` 级别阻断导出（而非仅限红头文件）。
*   **[修复]** **字体核心校验完整性**：`validator.ts` 中的字体校验项现同时统计 `fontReport.structureIssues`（标题、落款等结构字段的字体问题），与诊断面板呈现完全一致。
*   **[修复]** **预览与导出样式一致性**：`templateInjector.ts` 的 fallback 导出路径（`buildDocxFromScratch`）新增 `elementStyleToWordStyle()` 转换器，改为从当前 `TemplateConfig` 动态读取字号、字体、行距，彻底消除用户自定义模板后预览与导出不一致的问题。
*   **[修复]** **上传文件字体映射错位**：`InputPanel.tsx` 上传操作由追加改为覆盖，确保字体信息数组与文本行号永久精准对应。
*   **[完善]** **配置管理 UI 接入**：「系统设置」弹窗新增「配置管理」分组，提供「导出全部配置」和「导入配置文件」两个交互按钮，实现 `configManager.ts` 已有逻辑的完整 UI 暴露。

---

### v2.7.1 (2026-05-30)
*   **[修复]** **历史记录模板还原缺陷**：修复了因组件间状态解耦导致排版历史中的活跃模板ID无法被正确持久化的问题，现在通过历史回溯能够 100% 准确地还原当时所选的自定义排版模板。
*   **[修复]** **导出乱码彻底根治**：在 `injectIntoTemplate` 注入修改后，对 DOM 序列化结果重新前置补充了合规的 `UTF-8` XML 声明头；同时全面将底层压缩组件的二进制生成参数收敛切换为 `type: 'blob'` 形式。解决了导致部分 Windows Word 打开文件出现中文字符（`å•Šå•Š` 等）黑块错乱的极隐蔽 Bug。
*   **[完善]** **全生命周期字体与结构诊断覆盖**：将字体合规诊断下沉延伸至公文的非正文模块（包含主标题、主送机关、落款发文单位与落款日期）；同时将结构必填项诊断推广到了“报告”、“请示”、“通知”等核心类型，进一步提升自动化排布与容错报警的精准度。

---

### v2.7.0 (2026-05-29) - 终极功能大合并版
*   **[重磅新增]** **Word 二进制 XML 字体析出与合规规约诊断**：自主实现 `.docx` 压缩包解包解析 `styles.xml` 与 `document.xml` 中东亚与西文段落字体（eastAsia & ascii），融合 GBT 9704-2012 国家及石化企标规范进行期望字体比对，支持在诊断报告和校验结果面板进行高亮标红警告，彻底填补字体诊断的技术盲区。
*   **[新增]** **本地配置导入/导出体系**：支持将本机的个性化系统设置、自定义排版模板以及最近填写的常用公文元数据一键导出为本地的 `.json` 离线配置文件，并提供一键导入与解析合并能力，满足在隔离内网条件下的平滑协作与配置迁移。
*   **[新增]** **文档处理历史追溯系统**：引入 localStorage 本地历史数据库（容量上限 20 条，安全离线运行），自动对日常处理的公文大纲和排版参数进行归档，并在点击某条历史时，**100% 深度还原恢复其公文类型、文本内容、元数据及排版模板**，一键恢复现场。
*   **[新增]** **系统设置面板**：支持“自动保存历史记录”一键切换（保存行为受此控制），提供可选的深色主题切换等体验增强项。
*   **[重构]** **界面极致美学升级 (Vanilla CSS 纯净重构)**：抛弃原有多余无依赖的 Tailwind 类名，自主设计并以 CSS 变量与 Vanilla 语法在全局 `src/index.css` 追加了高质感弹窗与 Switch 开关动效（Cubic Bezier 贝塞尔过渡与磨砂玻璃 blur(8px) 等特效），实现零依赖膨胀，100% 契合原有架构。

### v1.3.0 (2026-05-27)
*   **[新增]** **老版 Word (`.doc`) 离线解析**：全新基于 `cfb`（OLE复合解压引擎）和 UTF-16LE 启发式扫描设计了纯前端 `.doc` 文本抽提器，实现 100% 离线脱水提取。
*   **[新增]** **Markdown (`.md` / `.markdown`) 支持**：上传面板无缝打通对 `.md` 文本大纲的读取支持。
*   **[修复]** **上传 DOCX 二次导出乱码缺陷**：针对从外部文档中抽出的隐藏低位非合规 XML 字符进行正规化强力清洗，完美消除其破坏 `document.xml` 树架构引发 Word 渲染回退为“怪异符号黑块”的隐蔽 Bug。
*   **[更新]** **上传交互体验优化**：全线升级上传按钮与拖拽提示文案，增加大小写不敏感的多格式防呆文件后缀匹配。

### v1.2.0 (2026-05-27)
*   **[修复]** **PizZip 编码乱码根治**：重写 XML 字符串压包流程，使用 `TextEncoder.encode()` 统一编译为 `Uint8Array` 并在压包时强制加入 `{ binary: true }` 二进制打包声明，**彻底杜绝了导出文件中文显示为黑块字符的顽疾**。
*   **[重构]** **并排标准切换面板**：ModeSelector 去掉原有公文类型层级分组。并排新增“公文标准”切换框，支持“石化标准 (Q/SH)”与“国家标准 (GB/T)”双列并排联动。
*   **[联动]** **活跃模板实时同步**：公文标准选项实时拉取自系统底层的“模板管理器”所有内置和自定义克隆模板，保证左侧选项与右侧预览、导出和模板管理页数据 100% 保持一致。
*   **[新增]** **“其他”自适应正文大纲模板**：新增 `'其他'` 类型空白模板，豁免发文字号等死板公文要素诊断，默认应用优雅仿宋正文但保留大纲自动重编号。

### v1.1.0 (2026-05-26)
*   **[移植]** **VBA 自动排版逻辑前端移植**：将传统公文自动重编号、标点全角规范、三四级标题补全句号、日期转换等 VBA 排版核心算法完整移植为浏览器端离线 JS 引擎。
*   **[修复]** **自适应容错导出**：彻底修复当后端缺失 Word 模板文件时系统报错阻塞的严重 Bug，新增纯前端 OOXML 自适应从零构建导出模式。
*   **[验证]** **Playwright 自动化 Review 交互测试**：引入无头浏览器仿真脚本，实现对引导窗关闭、表单填充、解析、诊断以及导出的多角度画面捕获与控制台零报错审查。

---

## 🛡️ 开源协议

本项目基于 MIT 协议开源 - 详情请参阅 [LICENSE](LICENSE) 文件。
