import { Plugin } from 'obsidian';
import { UnusedImagesView, VIEW_TYPE_UNUSED_IMAGES } from './view';

export default class UnusedImagesCleanerPlugin extends Plugin {
	view: UnusedImagesView;

	async onload() {
		// 注册视图
		this.registerView(
			VIEW_TYPE_UNUSED_IMAGES,
			(leaf) => new UnusedImagesView(leaf, this)
		);

		// 添加右侧栏图标
		this.addRibbonIcon('trash-2', 'Unused Images Cleaner', () => {
			this.activateView();
		});

		// 添加命令
		this.addCommand({
			id: 'open-unused-images-view',
			name: 'Open Unused Images Cleaner',
			callback: () => {
				this.activateView();
			}
		});
	}

	async onunload() {
		// 卸载视图
		this.app.workspace.detachLeavesOfType(VIEW_TYPE_UNUSED_IMAGES);
	}

	async activateView() {
		const { workspace } = this.app;

		let leaf = workspace.getLeavesOfType(VIEW_TYPE_UNUSED_IMAGES)[0];

		if (!leaf) {
			leaf = workspace.getRightLeaf(false);
			await leaf.setViewState({
				type: VIEW_TYPE_UNUSED_IMAGES,
				active: true,
			});
		}

		workspace.revealLeaf(leaf);
	}
}

