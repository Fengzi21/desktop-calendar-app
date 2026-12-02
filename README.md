# 桌面日历

透明悬浮的桌面日历 + 待办小工具，基于 Electron，支持 macOS / Windows。支持后台运行、开机自启、农历节气节假日、待办管理（子任务、颜色、截止日、重复生成）等功能。

## 功能

### 日历

- 无边框透明窗口，背景图片、透明度可自定义
- 农历 / 二十四节气 / 传统节日，基于 [lunar-javascript](https://github.com/6tail/lunar-javascript)
- 法定节假日：格子右上角"休"字角标 + 标题栏提示，官方数据兜底 + `data/holidays.json` 手动覆盖（见[节假日数据维护](#节假日数据维护)）
- 📅 图标一键跳转年月
- 双击格子放大查看/编辑当天待办

### 待办事项

- 新增、编辑、删除、打勾、拖拽排序
- **子任务**：展开清单，独立勾选，完成数徽章（如 `2/5`），每个子任务可单独设置截止日期；无子任务时展开箭头默认隐藏，悬停才显示
- 右键可设置：**颜色**、**截止日**（独立于所在日期，过期会标红；父任务默认取子任务中最晚截止日，可手动修改）、**移动到其他日期**、**重复生成**（每天/每周/每月/每 N 天，次数可自定义）
- **全部代办**（☰ 按钮）：按日期倒序列出全部待办，默认只显示未完成，可勾选显示已完成，支持搜索、点击跳转
- **导出 / 导入**：设置面板中，导出为 JSON 备份，导入为合并（不覆盖，重复任务自动忽略）

### 外观

- 背景图片、透明度、字号、字体可调
- 各元素颜色（标题、日期、节日、节气等）单独可调
- 4 套预设主题：经典蓝 / 暖阳 / 高对比度 / 护眼绿

### 系统集成（macOS / Windows）

- 关闭窗口最小化到菜单栏（Windows 为系统托盘），不退出进程；单击显示/隐藏，右键弹出菜单
- 开机自启动（隐藏启动，不弹窗）
- 快捷键：`Esc` 关面板、方向键切月、`Cmd/Ctrl+N` 新增今天待办

## 安装与运行

需要 [Node.js](https://nodejs.org/)。

```bash
npm install
npm start          # 开发模式
npm run build:mac  # 打包 .app / .dmg（产物在 dist/）
npm run build:win  # 打包 Windows 安装包（产物在 dist/）
```

未做代码签名：macOS 首次打开被拦截，右键"打开"选择信任；Windows 被 SmartScreen 拦截，点"更多信息 → 仍要运行"即可。

## 项目结构

```
├── main.js                 # 主进程：窗口、托盘、文件读写、IPC
├── preload.js              # 预加载脚本
├── index.html / styles.css # 界面结构与样式
├── renderer/                # 渲染进程逻辑（按加载顺序编号，不能打乱）
│   ├── 01-core.js           #   农历/节气引擎、日历与待办渲染、子任务
│   ├── 02-interactions.js   #   拖拽、右键菜单、放大卡片、快捷键
│   ├── 03-nav-settings.js   #   年月选择器、默认主题、设置面板
│   ├── 04-data-overview.js  #   导出/导入、全部代办
│   └── 05-init.js           #   初始化入口
├── vendor/lunar.js         # 农历/节气/节假日库（MIT 协议）
├── data/holidays.json      # 法定节假日数据，手动维护
└── assets/                 # 图标、默认背景图
```

## 数据存储

- **待办 / 界面配置**：`app.getPath('userData')` 下（macOS 一般在 `~/Library/Application Support/桌面日历/`，Windows 一般在 `%APPDATA%\桌面日历\`），原子写入 + 自动备份，读取失败会尝试用备份恢复
- **节假日数据**：`data/holidays.json`，随应用分发，需手动维护

## 节假日数据维护

按年份分组：

```json
{
  "2026": {
    "2026-01-01": { "holiday": true, "name": "元旦" }
  }
}
```

`vendor/lunar.js` 自带的官方数据做兜底，这份 JSON 覆盖它——已收录的年份不用管，官方还没公布的年份，公布后照格式加进去就行。

## 技术栈

- [Electron](https://www.electronjs.org/)
- [lunar-javascript](https://github.com/6tail/lunar-javascript)（MIT 协议，见 `vendor/LICENSE-lunar-javascript.txt`）
- 原生 HTML / CSS / JavaScript，无前端框架

## 已知限制

- 已支持 macOS / Windows 系统集成（后台运行、开机自启、托盘图标）；未做 Linux 适配
- 待办数据无云同步，仅存本机，换电脑需用"导出 / 导入"手动迁移
- 重复待办是一次性批量生成未来实例，非无限周期规则，用完需再次生成
