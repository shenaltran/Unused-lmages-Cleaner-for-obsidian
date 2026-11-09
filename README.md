# Unused Images Cleaner 插件构建说明

## 构建步骤

1. **安装依赖**（如果还没有安装）：
   ```bash
   npm install
   ```

2. **构建插件**：
   ```bash
   npm run build
   ```

   这将生成 `remove_code/main.js` 文件。

3. **开发模式**（自动监听文件变化）：
   ```bash
   npm run dev
   ```

## 文件结构

构建完成后，`remove_code` 文件夹应包含：
- `main.ts` - TypeScript 源文件
- `view.ts` - TypeScript 源文件
- `main.js` - 编译后的 JavaScript 文件（构建后生成）
- `manifest.json` - 插件清单
- `styles.css` - 样式文件

## 故障排除

如果遇到 "ENOENT: no such file or directory" 错误：
1. 确保已运行 `npm run build` 生成 `main.js` 文件
2. 检查 `remove_code` 文件夹中是否存在 `main.js`
3. 确保 Obsidian 插件路径正确指向 `remove_code` 文件夹

