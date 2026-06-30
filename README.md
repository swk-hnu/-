# Dify API v1 - OpenAPI 规范

本仓库包含 [Dify](https://dify.ai) API v1 的 OpenAPI 3.0 规范文件。

## 基础 URL

```
https://api.dify.ai/v1
```

自部署时替换为你的 API 基础 URL。

## API 类型

### 1. 对话型应用 API (`openapi/chat.json`)

支持会话持久化，适用于聊天机器人、客服 AI 等场景。

主要端点：
- `POST /chat-messages` - 发送对话消息（支持 streaming/blocking）
- `POST /chat-messages/{task_id}/stop` - 停止响应
- `GET /messages/{message_id}/suggested` - 获取下一轮建议问题
- `POST /files/upload` - 上传文件
- `GET /files/{file_id}/preview` - 下载文件
- `GET /conversations` - 获取会话列表
- `GET /messages` - 获取会话历史消息
- `POST /messages/{message_id}/feedbacks` - 提交消息反馈

### 2. 文本生成型应用 API (`openapi/completion.json`)

无会话支持，适用于翻译、文章撰写、摘要总结等场景。

主要端点：
- `POST /completion-messages` - 发送消息（支持 streaming/blocking）
- `POST /completion-messages/{task_id}/stop` - 停止响应
- `POST /files/upload` - 上传文件

### 3. 知识库 API (`openapi/knowledge.json`)

管理知识库、文档、分段、元数据和标签。

主要端点：
- `POST /datasets` - 创建空知识库
- `GET /datasets` - 获取知识库列表
- `POST /datasets/{dataset_id}/document/create-by-text` - 从文本创建文档
- `POST /datasets/{dataset_id}/document/create-by-file` - 从文件创建文档
- `POST /datasets/{dataset_id}/retrieve` - 检索分段
- `GET /datasets/{dataset_id}/documents` - 获取文档列表

### 4. 工作流应用 API (`openapi/workflow.json`)

管理和执行工作流应用。

## 认证

所有 API 使用 Bearer Token 认证：

```
Authorization: Bearer {API_KEY}
```

## 来源

这些 OpenAPI 规范来自 [Dify 官方文档](https://github.com/langgenius/dify-docs)。

## 许可证

请参阅 Dify 官方仓库了解许可证信息。
