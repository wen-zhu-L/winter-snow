# WinterSnow · 桌面下雪桌宠（Windows）

一个会下雪、能滚雪球和堆雪人的 Windows 桌面宠物，基于 **Tauri v2 + Rust Win32 + Three.js WebGL**，画面由 GPU 着色器绘制。

## 功能亮点

- **桌面飘雪**：全屏透明置顶，窗口顶和任务栏自然积雪，窗顶挂彩灯；雪花和雪球只显示在桌面可见区域，不遮挡窗口、菜单和弹框，平时鼠标可穿透操作下面的窗口。
- **滚雪球**：按住左键或右键在积雪上滚动，雪球越滚越大，没有上限；滚走的积雪正好转化为雪球体积。
- **抓、扔、合并、堆雪人**：左键抓起拖动，松手按速度抛出；两颗雪球相撞可合体，轻轻放在另一颗上会粘住，三颗及以上叠成一摞就算堆成雪人；摔得过重会碎成雪粉。
- **自由装饰**：右下角材料堆可取煤炭、树枝、胡萝卜、围巾，能放到任意一颗雪球上；滚轮旋转、`+` / `-` 缩放、右键删除。道具支持自由落体、被新雪掩埋，也可从托盘「道具」菜单补充。
- **托盘菜单**：暂停下雪、开关彩灯、调节雪量、补充道具、查看简短玩法说明、清雪/吹走雪球、退出。

## 下载安装

- 国内：[Gitee 安装包](https://gitee.com/wen-zhu-L/winter-snow/raw/updates/WinterSnow_x64-setup.exe)
- 海外/备用：[GitHub Releases](https://github.com/wen-zhu-L/winter-snow/releases/latest)

下载 `WinterSnow_*_x64-setup.exe`，双击安装即可。仅支持 Windows 10/11 x64。

## 开发构建

需要 Node.js 20+、Rust 稳定版和 MSVC 生成工具。

```powershell
npm install
npm run tauri dev    # 开发运行
npm run tauri build  # 构建 NSIS 安装包
```

## 支持作者

如果 WinterSnow 对你有帮助，欢迎自愿赞赏。赞赏完全自愿，仅作支持开发，不代表购买服务或提供额外售后。

<p align="center">
  <img src="docs/wechat-appreciation.png" alt="WinterSnow 微信赞赏码" width="260" />
</p>

> 请认准本仓库内的赞赏码，不要扫描第三方 Fork 或转载页面里的二维码。