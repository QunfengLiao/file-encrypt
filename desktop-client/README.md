# desktop-client：MediLink 桌面客户端

客户端使用 Electron、Vue 3 和 Vite。「文件共享」经 `CPABE.jar` 处理旧 FAME 文件。「转诊病历」在本机加密原件、使用个人任职私钥核验云端外包结果并打开附件。[转诊业务和验收入口](../specs/001-cpabe-referral/d_tasks.md#tasks)

> 也支持纯浏览器模式（`npm run dev` 后直接访问 `http://localhost:3000`），但加解密相关功能依赖 Electron 主进程提供的 IPC 桥。

---

## 1. 技术栈

| 类别 | 技术 |
| --- | --- |
| 渲染层 | Vue 3（`<script setup>`）、Vite 6、Vue Router 4、Pinia |
| UI | Element Plus、@lucide/vue、motion-v、vue3-image-viewer（图片预览） |
| 上传 | simple-uploader.js（分片/断点续传）、spark-md5 / MD5（秒传校验） |
| 桌面 | Electron 33、electron-builder、electron-store（本地配置）、electron-win-state（窗口状态记忆） |
| 加密 | 内置 `electron/res/CPABE.jar`（Java 子进程，JSON-RPC 调用） |
| 可视化 | ECharts（访问策略树可视化预览） |
| 请求 | Axios（带 JWT 拦截器）、vue-cookie（token 存储） |

---

## 2. 功能列表

### 2.1 病例资料库

默认的「归档病历」供在岗医生上传已关联患者账号的病历，另有「共享转诊病历」入口。患者登录后进入「我的病历」，可以自阅、主动授权，或在「授权管理」中审核、拒绝、撤销授权。两种签署入口都可选择「单份报告」或「按条件筛选多份报告」。医生在「授权调阅」中直接打开单份，或先点「筛选报告」再逐份打开。清单失效后可以重新筛选。

归档、签署和调阅须在桌面端完成。[主进程](electron/controller/ArchiveController.js)管理文件、患者签名密钥和限时预览，[调阅流程](electron/controller/archiveFlow.js)连接院端和本机密码工具。参见[本机演示](../LOCAL-RUN.md#archive)。

「普通文件」沿用以下操作。

- 文件列表：全部文件、文档、图片、音乐、视频按类型筛选
- 新建文件夹、重命名、批量删除、复制、移动（转移）、下载
- 上传：单文件/多文件、拖拽上传、**分片上传 + 断点续传**、**MD5 秒传去重**、上传任务面板（暂停/恢复/取消/重试/进度/速度）
- 文件预览：代码、Office、图片、音乐、视频
- 全局搜索 + 搜索历史
- 面包屑导航、文件夹树。选中资料后，底部悬浮栏显示可用操作。按 Tab 进入，按 Esc 取消并回到复选框。
- 从顶栏查看传输进度。悬停或聚焦进度条可查看速度、大小和剩余时间。

### 2.2 回收站
- 查看回收站、批量还原、彻底删除

### 2.3 分享
- **可视化策略树**（AND/OR + 系统属性）或**文本表达式**两种方式定义访问策略
- 策略树 ECharts 可视化预览、有效性校验
- 创建分享（7 天 / 30 天 / 永久）、取消分享、我的分享、分享给我的文件
- 分享文件下载与保存至我的网盘
- 分享流程自动完成"下载原文 → 本地加密 → 上传密文与 CT → 生成链接"

### 2.4 任职与权限
- 医生在「我的任职与权限」查看工牌、申请转岗或离岗，在「变更记录」查看办理结果。
- 登录后按身份进入[会诊、医院或平台工作台](../specs/004-role-dashboard/b_spec.md)。医生只看个人资料、共享和调阅，医院管理员查看本院人事与审批，TA 查看全平台协作统计。
- 医院管理员在「任职审批」处理本院申请，通过「本院成员」办理入岗和任职变更。审批后由 TA 服务按有效任职处理密钥。
- 平台管理员进入「协作成员」管理账号与属性、重置密码。可删除其他成员，禁止自删。「属性字典」支持按名称搜索、查看取值、单条添加或批量导入。
- 医生和医院管理员从侧栏查看本院已生效的任职公告。公告省略申请原因和密钥信息。

### 2.5 账号与外观
- 头像菜单提供系统设置、修改密码和退出登录。侧栏底部可切换日夜和手动检查更新。界面字体与图标随客户端打包。详见[客户端设计](./DESIGN.md)。
- 登录 / 登出、首次登录强制修改默认密码、忘记密码（找管理员重置）
- 修改密码后自动**本地重加密 SK**（用旧密码解密、新密码加密）

---

## 3. 目录结构

```
desktop-client/
├── index.html
├── package.json              # 脚本与依赖
├── vite.config.js            # Vite 配置（端口 3000、@ 别名、ElementPlus 自动导入）
├── electron/                 # Electron 主进程
│   ├── main.js               # 创建窗口、注册控制器
│   ├── preload/index.js      # contextBridge 暴露 configAPI / fileAPI / CPABEAPI
│   ├── controller/
│   │   ├── configController.js   # electron-store 本地配置
│   │   ├── fileController.js     # 下载/删除/写文件/选目录
│   │   ├── CPABEController.js    # spawn CPABE.jar，JSON-RPC 调用加解密
│   │   └── syncController.js     # 文件同步（占位）
│   └── res/
│       ├── CPABE.jar                 # FAME CP-ABE 算法可执行 jar
│       └── pairingParameters.properties  # JPBC Type A 配对参数
└── src/
    ├── api/        # user / file / recycle / share / cpabe 接口封装
    ├── components/ # 文件表格、按钮组、上传、分享、属性选择、策略树等
    ├── views/      # list-page(文件/图片/音乐/视频/文档/回收站/分享)、admin、login、preview、error
    ├── stores/     # Pinia：user / file / navbar / breadcrumb / task
    ├── utils/      # http(axios 拦截器)、simple-http、cookie、md5、common(panUtil)
    └── router/     # 路由与登录守卫
```

---

## 4. 环境依赖

- Node.js 16+、npm
- **JDK 8+**：客户端运行时会 `spawn('java', ['-jar', 'electron/res/CPABE.jar'])`，请确保 `java` 已在 PATH 中，且 `electron/res/` 下有 `CPABE.jar` 与 `pairingParameters.properties`
- 已启动的 server（默认 `http://127.0.0.1:8082`）

---

## 5. 开发与运行

### 5.1 安装依赖

```bash
npm install
```

### 5.2 浏览器模式

```bash
npm run dev
# 访问 http://localhost:3000
```

> 浏览器模式下 `window.CPABEAPI` 等 IPC 桥不存在，仅用于界面开发调试，加解密/下载功能需在 Electron 中验证。

### 5.3 桌面端（Electron）

```bash
# 终端 1：启动 Vite 开发服务器（Electron 会加载 http://localhost:3000）
npm run dev

# 终端 2：启动 Electron（含主进程控制器）
npm start
```

`npm start` 使用 nodemon 监听 `.js/.vue/.html/.css/.json` 变更自动重启。

<a id="desktop-release"></a>
### 5.4 安装版与三平台构建

[下载桌面客户端](https://github.com/QunfengLiao/file-encrypt/releases)。安装版从本地加载界面，内置精简 Java 运行时、旧版文件加密工具和 CP-ABE、KP-ABE 共用的密码工具。客户端无需 Vite 或单独安装 Java。请按[本地运行说明](../LOCAL-RUN.md#archive)准备同版本的院端 `127.0.0.1:8082`、医疗云 `127.0.0.1:8083` 和数据库。患者签名依赖原设备的系统密钥存储。Linux 需要可用的系统密钥环。

在目标平台安装 Node.js 22、Maven 和 JDK 17，从 `desktop-client/` 执行以下命令。更换 JDK 或架构后，重新执行 Maven 的 `clean package`，再打包对应的运行时。

```bash
npm ci
mvn -f ../crypto-cli/scheme-one/pom.xml clean package
npm run dist
```

安装包输出到 `dist-electron/`。手动运行 [MediLink Desktop 工作流](../.github/workflows/desktop-release.yml)可分别生成 Windows x64 EXE、macOS Apple Silicon 和 Intel DMG、Linux x64 AppImage。工作流逐个平台验证登录页、刷新、文件加解密、病历摘要及归档接口，并在随包 Java 运行时上执行 [KP-ABE 协议测试](../scripts/test-scheme-two.mjs)。连接双服务的[桌面验收](../specs/002-kpabe-archive/e_test-report.md#range-check)单独执行。

当前未配置 Windows 发布者证书和 Apple Developer ID。macOS 包使用本地临时签名，未经 Apple 公证。Linux 下载后请给 AppImage 添加可执行权限。

### 5.5 常用脚本

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 启动 Vite（3000） |
| `npm run build` | Vite 构建（产物 `dist/`） |
| `npm start` | nodemon 启动 Electron |
| `npm run dist` | electron-builder 打包 |

---

## 6. Electron 主进程与 IPC 桥

`electron/preload/index.js` 通过 `contextBridge` 向渲染进程暴露三组 API：

| 桥 | 主要方法 | 说明 |
| --- | --- | --- |
| `configAPI` | `getConfig` / `updateConfig` / `resetConfig` | 读写本地配置（electron-store），含 `defaultDownloadPath`、`secretPassword`（解锁 SK 用）等 |
| `fileAPI` | `downloadFile` / `getDownloadPath` / `selectFolder` / `deleteFile` / `writeFile` / `getFile` | 本地文件操作 |
| `CPABEAPI` | `cpabeEncrypt` / `cpabeDecrypt` / `fileEncrypt` / `fileDecrypt` / `getSKFileName` / `getCTFileName` / `getPKFileName` / `getBPFileName` | 调用 CPABE.jar 完成加解密 |

`electron/controller/CPABEController.js` 启动时 `spawn` 一个 `java -jar CPABE.jar` 子进程，通过 stdin/stdout 交换 JSON-RPC 报文（`{id, method, params}` / `{id, status, result}`），渲染进程每次调用都对应一个递增 id 的 Promise。

### 本地密钥/临时文件位置

| 文件 | 路径 |
| --- | --- |
| 公钥 | `~/.medilink/pk.properties`（登录时从服务端拉取） |
| 用户私钥 | `~/.medilink/<username>.sk`（登录时下载，用密码 AES 加密） |
| 密文 CT | `~/.medilink/<username>.ct` |
| 临时加密文件 | `~/.medilink/tempEncrypt.ct` |
| 配对参数 | `electron/res/pairingParameters.properties` |

---

## 7. 客户端加解密流程

### 7.1 登录初始化（`views/login/index.vue`）
1. 调用 `/user/login` 获取 JWT，并保存到 cookie；
2. 调用 `/cpabe/getPK` 获取公钥并写入 `~/.medilink/pk.properties`；
3. 调用 `/cpabe/getSK` 下载用户私钥到 `~/.medilink/<username>.sk`；
4. 将登录密码写入本地配置 `secretPassword`（后续解锁 SK 使用）；
5. 若为默认密码，强制弹窗修改，并用新密码**本地重加密 SK**（`reEncryptSK`）。

### 7.2 加密上传（`utils/common/index.js` → `encryptFile`）
1. 生成随机密钥 `secretString`；
2. `fileEncrypt`：AES-128-CBC 加密文件 → `tempEncrypt.ct`；
3. `cpabeEncrypt`：用公钥 + 策略树对 `secretString` 做 CP-ABE 加密 → CT；
4. 加密文件上传到特殊目录（`parentId = -10`），CT 通过 `/cpabe/saveCipher` 上传。

### 7.3 分享（`components/buttons/share-button`）
1. 构建策略树（可视化 `Dialog.vue` 或文本 → `/strategy2tree`）；
2. 下载待分享文件到本地 → `encryptFile` 加密 → 上传密文与 CT → `/share` 创建链接；
3. 完成后清理本地临时文件。

### 7.4 解密（`utils/common/index.js` → `decryptFile`）
1. 读取本地 `~/.medilink/<username>.sk` 与 `secretPassword`；
2. `cpabeDecrypt`：CP-ABE 解密 CT 得到 `secretString`（属性需满足策略树）；
3. `fileDecrypt`：用 `secretString` AES 解密文件。

---

## 8. 常见问题

**Q1：打开 Electron 提示 Java 进程报错？**
确认已安装 JDK 8+、`java` 在 PATH 中、`electron/res/CPABE.jar` 存在。可用 `java -jar electron/res/CPABE.jar` 手动验证。

**Q2：登录后无法获取文件列表？**
确认 server 已启动，且 `src/utils/common/index.js` 中 `getUrlPrefix()` 指向正确的服务端地址（默认 `http://127.0.0.1:8082`）。

**Q3：重新构建 CPABE.jar？**
从仓库根目录执行。

```powershell
mvn -f .\crypto-cli\pom.xml clean package
Copy-Item .\crypto-cli\target\CPABE-1.0-SNAPSHOT-jar-with-dependencies.jar .\desktop-client\electron\res\CPABE.jar
```

**Q4：下载/加密目录如何修改？**
本地配置 `defaultDownloadPath` 默认取系统下载目录，可在应用内用户信息处选择目录修改。
