# 智慧工作台

[English](README.md) | 中文

智慧工作台（`dsh`）是一个开源 agent 工作台。

它构建于**一切皆插件**的架构之上，由 [Cordis](https://github.com/cordiverse/cordis) 驱动，其设计参见论文 [_A Programming Paradigm for Spatiotemporal Composability_](https://arxiv.org/abs/2608.25512)。

文档：[docs/user/guide/index.zh.md](docs/user/guide/index.zh.md)

## 开发者预览版

智慧工作台处于 _开发者预览_ 阶段，正在快速迭代。**未来将出现破坏兼容性的变更。**

运行本项目前，请阅读[安全说明](SAFETY.zh.md)。

<a id="run"></a>

## 运行

<a id="run-from-source"></a>

### 从源码运行

如需从仓库源码运行：

```sh
git clone <your-repository-url>
cd smart-workbench
pnpm install
pnpm run build
pnpm dsh web
```

`pnpm run build` 会准备仓库产物。`pnpm dsh web` 会直接使用这些已构建产物，不会重新构建。

## 社区与支持

- 通过本仓库的 issue 跟踪器提交反馈或 bug 报告。
- 在本仓库中记录你的插件，便于其他用户发现。

## 贡献

见 [CONTRIBUTING.zh.md](CONTRIBUTING.zh.md)。

## 开发

从[开发指南](docs/development.zh.md)和[架构文档](docs/architecture.zh.md)开始。

`pnpm run dev:web` 会在一个终端内完成构建、启动，并在源码变更时重建客户端 bundle；`make help` 会列出 Web 和 Desktop 对应的 Make 目标，完整表格见开发指南的应用命令章节。

Agent 请遵循 [AGENTS.md](AGENTS.md)。

## 许可证

[MIT](LICENSE)

第三方依赖及其许可证见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
