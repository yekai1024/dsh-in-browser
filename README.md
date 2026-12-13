# dsh-in-browser

浏览器打开 DSH。

## 功能

DSH 的 Web 服务没有固定端口，由运行时分配；直接访问还会被拒绝（401），必须带上当前进程的短期认证令牌。想用浏览器打开，就得先查端口、再输入密钥，每次都很麻烦。

这个插件把这件事收进一个按钮：点侧边栏的「DSH Web」，它自动取到当前端口和认证链接，交给系统默认浏览器打开。打开的是同一个 DSH，两侧共用同一份数据，改动实时同步。

## 安装

```sh
dsh plugin --profile desktop add github:yekai1024/dsh-in-browser
```

安装后重启 DeepSeek Harness。

## 使用

点击侧边栏底部的「DSH Web」。DSH 会在系统默认浏览器中打开，可拖到另一块屏幕与主窗口并排使用。

## 已知限制

浏览器窗口中，依赖原生能力的设置项不可用：更新渠道、打开配置文件、目录选择器。其余设置正常。

## 兼容性说明

本插件要求 DSH ≥ 0.3.0-rc.1。如果你还在用 0.2.x 或更早的老版本，请安装 v1.0：

```sh
dsh plugin --profile desktop add dsh-in-browser@1.0.0
```

## License

[MIT](LICENSE)
