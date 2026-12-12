# 花不花（HuaBuHua Glass）

一个离线优先的 Android 收支记账应用。首页展示收支与预算，支持账单筛选、统计、消费冷静清单、存钱目标以及本地备份与恢复。

## 功能

- 支出、收入和「先想想」三种记录入口
- 月度预算、分类预算和近期收支概览
- 账单搜索、筛选、日历与统计
- 心愿冷静期，可选择购买或记录放弃
- 存钱目标，可将不购买省下的钱存入目标
- 浅色、深色和跟随系统外观
- 自定义首页模块、默认记账方式和常用分类
- 本地 JSON 备份与恢复
- 可选提醒和 Android 系统身份验证应用锁

账本数据默认保存在设备本地。应用不需要网络连接。

## 下载

[下载花不花 16.0 Android APK](release/HuaBuHua-Glass-16.0.apk)

安装包版本为 16.0。覆盖升级时请保留旧应用，以便沿用设备上的本地账本数据。建议重要数据先导出备份。

## 从源码构建

需要 Android Studio 或 JDK 17、Android SDK Platform 36 和 Android Gradle Plugin 9.5.3 对应的 Gradle 版本。

```powershell
$env:JAVA_HOME = "C:\path\to\jdk-17"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:Path = "$env:JAVA_HOME\bin;$env:Path"

# 在 android 目录运行
& "$env:USERPROFILE\.gradle\wrapper\dists\gradle-9.9.3-bin\<wrapper>\gradle-9.9.3\bin\gradle.bat" assembleDebug
```

项目的 Web 界面位于 `portable/`，Android WebView 外壳和桥接代码位于 `android/src/main/`。Gradle 构建会把 `portable/` 资源复制到 Android assets。

构建的 APK 默认使用调试签名。发布签名需要自行配置密钥，不要把签名密钥或密码提交到仓库。

## 开源许可

本项目采用 MIT License，详情见 [LICENSE](LICENSE)。
