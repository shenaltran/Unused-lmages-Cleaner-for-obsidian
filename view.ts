import { ItemView, WorkspaceLeaf, TFile, Notice, Plugin } from 'obsidian';

export const VIEW_TYPE_UNUSED_IMAGES = 'unused-images-view';

interface UnusedImage {
	file: TFile;
	path: string;
	selected: boolean;
}

export class UnusedImagesView extends ItemView {
	plugin: Plugin;
	unusedImages: UnusedImage[] = [];
	isScanning: boolean = false;
	
	// UI 元素引用
	private contentEl: HTMLElement | null = null;
	private statusEl: HTMLElement | null = null;
	private resultsContainer: HTMLElement | null = null;
	private scanButton: HTMLButtonElement | null = null;
	private deleteButton: HTMLButtonElement | null = null;

	constructor(leaf: WorkspaceLeaf, plugin: Plugin) {
		super(leaf);
		this.plugin = plugin;
	}

	getViewType(): string {
		return VIEW_TYPE_UNUSED_IMAGES;
	}

	getDisplayText(): string {
		return 'Unused Images Cleaner';
	}

	getIcon(): string {
		return 'trash-2';
	}

	async onOpen() {
		const container = this.containerEl.children[1];
		container.empty();

		// 创建主容器
		this.contentEl = container.createDiv('unused-images-container');

		// 标题
		const titleEl = this.contentEl.createDiv('unused-images-title');
		titleEl.createEl('h2', { text: 'Unused Images Cleaner' });

		// 扫描按钮
		this.scanButton = this.contentEl.createEl('button', {
			text: '扫描未使用的图片',
			cls: 'mod-cta unused-images-scan-button'
		}) as HTMLButtonElement;
		this.scanButton.addEventListener('click', () => this.scanUnusedImages());

		// 状态显示区域
		this.statusEl = this.contentEl.createDiv('unused-images-status');
		this.updateStatus('准备就绪');

		// 结果列表容器
		this.resultsContainer = this.contentEl.createDiv('unused-images-results');

		// 操作按钮容器
		const actionsContainer = this.contentEl.createDiv('unused-images-actions');
		
		const selectAllButton = actionsContainer.createEl('button', {
			text: '全选',
			cls: 'unused-images-action-button'
		});
		selectAllButton.addEventListener('click', () => this.selectAll());

		const selectNoneButton = actionsContainer.createEl('button', {
			text: '全不选',
			cls: 'unused-images-action-button'
		});
		selectNoneButton.addEventListener('click', () => this.selectNone());

		this.deleteButton = actionsContainer.createEl('button', {
			text: '删除选中项',
			cls: 'mod-warning unused-images-delete-button'
		}) as HTMLButtonElement;
		this.deleteButton.addEventListener('click', () => this.deleteSelected());
	}

	updateStatus(message: string) {
		if (this.statusEl) {
			this.statusEl.empty();
			this.statusEl.createSpan({ text: message });
		}
	}

	async scanUnusedImages() {
		if (this.isScanning) return;

		this.isScanning = true;
		this.unusedImages = [];

		if (this.scanButton) {
			this.scanButton.disabled = true;
			this.scanButton.textContent = '扫描中...';
		}

		this.updateStatus('正在扫描图片文件...');

		try {
			// 获取所有图片文件
			const imageExtensions = ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.bmp', '.webp'];
			const allFiles = this.app.vault.getFiles();
			const imageFiles = allFiles.filter(file => 
				imageExtensions.some(ext => file.path.toLowerCase().endsWith(ext))
			);

			this.updateStatus(`找到 ${imageFiles.length} 个图片文件，正在检查引用...`);

			// 获取所有 Markdown 文件
			const markdownFiles = allFiles.filter(file => file.extension === 'md');

			// 读取所有 Markdown 文件内容（异步，不阻塞 UI）
			const markdownContents = await Promise.all(
				markdownFiles.map(async (file) => ({
					path: file.path,
					content: await this.app.vault.read(file)
				}))
			);

			// 检查每个图片是否被引用
			for (const imageFile of imageFiles) {
				const isReferenced = this.isImageReferenced(imageFile, markdownContents);
				
				if (!isReferenced) {
					this.unusedImages.push({
						file: imageFile,
						path: imageFile.path,
						selected: false
					});
				}
			}

			this.updateStatus(`扫描完成！找到 ${this.unusedImages.length} 个未使用的图片`);
			this.renderResults();

		} catch (error) {
			const errorMessage = error instanceof Error ? error.message : String(error);
			new Notice(`扫描出错: ${errorMessage}`);
			this.updateStatus('扫描失败');
		} finally {
			this.isScanning = false;
			if (this.scanButton) {
				this.scanButton.disabled = false;
				this.scanButton.textContent = '扫描未使用的图片';
			}
		}
	}

	isImageReferenced(imageFile: TFile, markdownContents: Array<{ path: string; content: string }>): boolean {
		const imageName = imageFile.name;
		const imagePath = imageFile.path;
		const imageBasename = imageFile.basename;
		const imagePathWithoutExtension = imageFile.path.replace(/\.[^.]+$/, '');

		// 检查多种引用格式
		for (const { content } of markdownContents) {
			// 格式1: ![[image.png]] 或 [[image.png]]
			// 检查完整文件名引用
			if (content.includes(`[[${imageName}]]`) || 
			    content.includes(`[[${imageBasename}]]`)) {
				return true;
			}

			// 检查路径引用（支持相对路径和绝对路径）
			// 格式: ![[path/to/image.png]] 或 [[path/to/image.png]]
			const pathPattern = new RegExp(`\\[\\[([^\\]]*[/\\\\])?${this.escapeRegex(imageBasename)}(\\.[^.]+)?\\]\\]`, 'i');
			if (pathPattern.test(content)) {
				return true;
			}

			// 格式2: ![](path/to/image.jpg) 或 [](path/to/image.jpg)
			// 检查 Markdown 图片链接格式
			const markdownImagePatterns = [
				// ![](image.png)
				new RegExp(`!\\[.*?\\]\\([^)]*${this.escapeRegex(imageName)}[^)]*\\)`, 'i'),
				// ![](path/to/image.png)
				new RegExp(`!\\[.*?\\]\\([^)]*${this.escapeRegex(imagePath)}[^)]*\\)`, 'i'),
				// ![](image) - 无扩展名
				new RegExp(`!\\[.*?\\]\\([^)]*${this.escapeRegex(imageBasename)}[^)]*\\)`, 'i'),
				// 支持 HTML img 标签
				new RegExp(`<img[^>]*src=["'][^"']*${this.escapeRegex(imageName)}[^"']*["'][^>]*>`, 'i'),
				new RegExp(`<img[^>]*src=["'][^"']*${this.escapeRegex(imagePath)}[^"']*["'][^>]*>`, 'i'),
			];

			for (const pattern of markdownImagePatterns) {
				if (pattern.test(content)) {
					return true;
				}
			}
		}

		return false;
	}

	escapeRegex(str: string): string {
		return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	}

	renderResults() {
		if (!this.resultsContainer) return;

		this.resultsContainer.empty();

		if (this.unusedImages.length === 0) {
			this.resultsContainer.createDiv({
				text: '没有找到未使用的图片',
				cls: 'unused-images-empty'
			});
			return;
		}

		// 创建列表
		const listEl = this.resultsContainer.createDiv('unused-images-list');

		for (let i = 0; i < this.unusedImages.length; i++) {
			const item = this.unusedImages[i];
			const itemEl = listEl.createDiv('unused-images-item');

			// 复选框
			const checkbox = itemEl.createEl('input', {
				type: 'checkbox',
				cls: 'unused-images-checkbox'
			}) as HTMLInputElement;
			checkbox.checked = item.selected;
			checkbox.addEventListener('change', (e) => {
				item.selected = (e.target as HTMLInputElement).checked;
				this.updateDeleteButtonState();
			});

			// 文件信息
			const infoEl = itemEl.createDiv('unused-images-item-info');
			infoEl.createDiv({
				text: item.file.name,
				cls: 'unused-images-item-name'
			});
			infoEl.createDiv({
				text: item.path,
				cls: 'unused-images-item-path'
			});

			// 预览按钮
			const previewButton = itemEl.createEl('button', {
				text: '预览',
				cls: 'unused-images-preview-button'
			});
			previewButton.addEventListener('click', async (e) => {
				e.stopPropagation();
				try {
					// 打开图片文件预览
					const leaf = this.app.workspace.getLeaf();
					await leaf.openFile(item.file);
				} catch (error) {
					new Notice(`无法打开文件: ${item.path}`);
					console.error('Preview error:', error);
				}
			});
		}

		this.updateDeleteButtonState();
	}

	updateDeleteButtonState() {
		if (this.deleteButton) {
			const hasSelected = this.unusedImages.some(item => item.selected);
			this.deleteButton.disabled = !hasSelected;
		}
	}

	selectAll() {
		this.unusedImages.forEach(item => item.selected = true);
		this.renderResults();
	}

	selectNone() {
		this.unusedImages.forEach(item => item.selected = false);
		this.renderResults();
	}

	async deleteSelected() {
		const selected = this.unusedImages.filter(item => item.selected);

		if (selected.length === 0) {
			new Notice('请先选择要删除的图片');
			return;
		}

		// 确认对话框 - 显示将删除的文件列表
		const fileListText = selected.map(item => `  - ${item.path}`).join('\n');
		const confirmed = confirm(
			`确定要删除以下 ${selected.length} 个文件吗？\n\n${fileListText}\n\n这些文件将被移动到系统回收站。`
		);

		if (!confirmed) {
			return;
		}

		// 删除文件
		let successCount = 0;
		let failCount = 0;
		const failedFiles: string[] = [];

		this.updateStatus(`正在删除 ${selected.length} 个文件...`);

		for (const item of selected) {
			try {
				// 使用 trash 方法，第二个参数为 true 表示移动到系统回收站
				await this.app.vault.trash(item.file, true);
				successCount++;
			} catch (error) {
				console.error(`删除失败: ${item.path}`, error);
				failCount++;
				failedFiles.push(item.path);
			}
		}

		// 显示结果
		if (failCount === 0) {
			new Notice(`成功删除 ${successCount} 个文件`);
			this.updateStatus(`已删除 ${successCount} 个文件`);
		} else {
			const failMessage = `删除完成：成功 ${successCount} 个，失败 ${failCount} 个\n失败文件：\n${failedFiles.join('\n')}`;
			new Notice(failMessage);
			this.updateStatus(`删除完成：成功 ${successCount} 个，失败 ${failCount} 个`);
		}

		// 更新列表（移除已删除的文件）
		this.unusedImages = this.unusedImages.filter(item => !item.selected);
		this.renderResults();
	}

	async onClose() {
		// 清理工作
		this.contentEl = null;
		this.statusEl = null;
		this.resultsContainer = null;
		this.scanButton = null;
		this.deleteButton = null;
	}
}

