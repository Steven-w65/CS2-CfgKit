<p align="center">
  <img src="public/cfgkit.svg" width="68" height="68" alt="">
</p>

<h1 align="center">CS2-CfgKit</h1>

<p align="center"><strong>Counter-Strike 2 本地配置工作台</strong></p>

<p align="center">导入游戏配置，可视化调整参数和键位，再预览并导出 CFG。</p>

<p align="center">
  <a href="#功能">功能</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="#项目文档">项目文档</a> ·
  <a href="README.md">English</a>
</p>

![CfgKit 准星编辑器，右侧实时预览准星，底部显示生成的 CFG 源码](docs/images/workbench-zh.png)

## 功能

| 功能               | 可以做什么                                                                                                     |
| ------------------ | -------------------------------------------------------------------------------------------------------------- |
| **导入与编辑**     | 导入 `.vcfg` 和 `.cfg` 文件，也可以从本地预设开始。用 `Ctrl K` 或 `⌘ K` 搜索设置、指令和键位。                 |
| **可视化工作台**   | 在 12 个分类里编辑参数，实时预览准星、雷达和持枪视角，并根据鼠标灵敏度计算 eDPI。                              |
| **键盘与鼠标绑定** | 按操作或在可视化键盘中编辑绑定，录制键盘、鼠标和滚轮输入，处理键位冲突，并支持撤销与重做。                     |
| **CFG 预览与导出** | 编辑时同步查看生成的源码。可选择完整、核心或自定义范围，再复制或下载 CFG。转换报告会列出不支持或有歧义的记录。 |

<table>
  <tr>
    <td width="50%"><a href="docs/images/keyboard-zh.png"><img src="docs/images/keyboard-zh.png" width="380" alt="可视化键盘和鼠标绑定编辑器，当前选中鼠标侧键 4"></a></td>
    <td width="50%"><a href="docs/images/export-zh.png"><img src="docs/images/export-zh.png" width="380" alt="配置导出页面，显示导出范围、键位策略、文件名称及下载按钮"></a></td>
  </tr>
  <tr>
    <td align="center"><strong>键盘与鼠标绑定</strong></td>
    <td align="center"><strong>CFG 导出</strong></td>
  </tr>
</table>

## 快速开始

使用 Node.js 24 LTS 和 pnpm 10.23.0。

```sh
pnpm install
pnpm dev
```

打开 Vite 打印的本地地址。点击**直接开始编辑**，或把配置文件拖进导入区。完成编辑后，在**导出 CFG** 页面核对输出并下载。应用内的配置指南提供文件存放位置和加载方法。

在**高级配置 → 自定义指令**中点击**添加指令**。可以直接输入普通指令，也可以输入 `alias quiet "volume 0.2"` 定义指令别名。编辑器会自动识别，保存后可在键位绑定中输入 `quiet` 调用它。

自定义指令和键位绑定共用本地补全菜单。在多行输入框中，按 `Tab` 补全当前指令名，或用方向键选中候选后按 `Enter` 确认。未用方向键选择时，`Enter` 正常换行。按 `F1` 查看详情，`Esc` 关闭菜单，`Ctrl + 空格` 重新打开。

已启用的指令和键位绑定按所选范围导出。未收录的名称和 `cheat` 等标记不会阻止导出。在游戏中执行前，请先检查 CFG 预览。

## 数据与隐私

配置文件在浏览器内处理，自动保存的草稿存放在本机 IndexedDB。控制台数据仅来自 CS2OpenDev-Docs，当前快照对应 Windows Steam Build **27045800**。各分类的 JSON 文件定义编辑器预设和导入映射。[配置来源](docs/CONFIG-SOURCES.md) · [转换规则](docs/CONVERSION-RULES.md)

## 开发与部署

```sh
pnpm data:verify
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

首次运行浏览器测试时安装 Chromium。

```sh
pnpm exec playwright install chromium
pnpm test:e2e
```

将生成的 `dist/` 目录交给静态服务器托管。使用 GitHub Pages 时，在 Pages 设置中选择 **GitHub Actions**，然后从 `main` 分支运行发布工作流。工作流会设置 `VITE_GITHUB_URL`，用于显示仓库入口。 [Pages 工作流](.github/workflows/pages.yml)

运行 `pnpm data:check-upstream` 可生成上游数据变更的审核报告。

## 项目文档

- [产品范围与使用流程](docs/SIMPLIFICATION-AND-POLISH.md)
- [应用架构](docs/ARCHITECTURE.md)
- [通过 JSON 增删改分类参数和键位](docs/PARAMETER-CONFIG.md)
- [配置来源与更新流程](docs/CONFIG-SOURCES.md)
- [转换规则](docs/CONVERSION-RULES.md)和[键位设计](docs/KEYBIND-SPEC.md)
- [测试说明](docs/TESTING.md)和[实施状态](docs/IMPLEMENTATION-STATUS.md)

## 许可证

CfgKit 是独立项目，软件采用 MIT 许可证。游戏标识与元数据归属于 Valve。 [许可证](LICENSE) · [第三方声明](THIRD-PARTY-NOTICES.md)
