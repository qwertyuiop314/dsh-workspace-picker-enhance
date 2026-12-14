window.__ModuleLoader__.load({
	id: "dsh-workspace-picker-enhance",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

		const react = require("react");
		const primitives = (function(p){return p&&typeof p==="object"?new Proxy(p,{get:function(t,k){var v=t[k];if(v!==undefined)return v;if(typeof k!=="string"||k.indexOf("Icon")!==0)return undefined;var m=/^(Icon[A-Za-z0-9]+?)\d+$/.exec(k);var b=m?m[1]:k;if(t[b+"Regular"]!==undefined)return t[b+"Regular"];if(t[b+"Medium"]!==undefined)return t[b+"Medium"];return undefined;}}):p;})(require("@deepseek-ai/dsh-client-ui-primitives"));
		const { Modal, Button, Tooltip } = primitives;

		/**
		 * DSH 0.1.7 把图标导出从像素尺寸后缀（…14/…16/…20）改成了描边粗细后缀
		 * （…Regular/…Medium）。这里两代名字都探一遍，让同一份 bundle 在 0.1.5
		 * 与 0.1.7+ 上都能拿到组件；两代都没有时仍是 undefined。
		 */
		const icon = (legacy, modern) => primitives[modern] ?? primitives[legacy];
		const IconChevronRightOutline14 = icon('IconChevronRightOutline14', 'IconChevronRightOutlineRegular');
		const IconChevronUpOutline14 = icon('IconChevronUpOutline14', 'IconChevronUpOutlineRegular');
		const IconFolderOpen16 = icon('IconFolderOpen16', 'IconFolderOpenRegular');
		const IconWarningOutline16 = icon('IconWarningOutline16', 'IconWarningOutlineRegular');
		const IconEditOutline16 = icon('IconEditOutline16', 'IconEditOutlineRegular');
		const IconRefreshOutline16 = icon('IconRefreshOutline16', 'IconRefreshOutlineRegular');

		const h = react.createElement;
		const { useState, useEffect, useRef, useCallback } = react;

		// ---------- styles ----------
		const CSS = `
.wpe-dialog.wpe-dialog {
  --dsh-scrollbar-thumb: var(--dsw-alias-scrollbar-bg-l2);
  --dsh-scrollbar-thumb-hover: var(--dsw-alias-scrollbar-hover-l2);
  gap: 0;
  width: min(680px, 100%);
  height: min(520px, 100dvh - 32px);
  padding: 0;
  display: flex;
  flex-direction: column;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 1.45;
}
.wpe-dialog * { box-sizing: border-box; }
.wpe-header {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 14px 10px 16px;
  border-bottom: 1px solid var(--dsw-alias-border-l3);
}
.wpe-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.wpe-title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  line-height: 24px;
  flex: 1;
}
.wpe-toolbar {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 26px;
}
.wpe-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  flex: none;
}
.wpe-icon-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-primary);
}
.wpe-icon-btn:disabled {
  opacity: .45;
  cursor: default;
}
.wpe-crumbs {
  display: flex;
  align-items: center;
  gap: 2px;
  min-width: 0;
  flex: 1;
  overflow-x: auto;
  scrollbar-width: none;
}
.wpe-crumbs::-webkit-scrollbar { display: none; }
.wpe-crumb {
  appearance: none;
  background: transparent;
  border: none;
  padding: 2px 5px;
  border-radius: 5px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  cursor: pointer;
  white-space: nowrap;
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
}
.wpe-crumb:hover {
  color: var(--dsw-alias-label-primary);
  text-decoration: underline;
  background: var(--dsw-alias-interactive-bg-hover);
}
.wpe-crumb-sep {
  display: inline-flex;
  color: var(--dsw-alias-label-tertiary);
  flex: none;
}
.wpe-path {
  font-size: 11px;
  color: var(--dsw-alias-label-secondary);
  padding: 0 2px 2px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  direction: ltr;
}
.wpe-content {
  flex: 1 1 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 10px 12px 12px 14px;
  overflow: hidden;
  position: relative;
}
.wpe-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-right: 4px;
}
.wpe-row {
  display: flex;
  align-items: center;
  gap: 7px;
  width: 100%;
  padding: 5px 8px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
  text-align: left;
  cursor: pointer;
}
.wpe-row:hover { background: var(--dsw-alias-interactive-bg-hover); }
.wpe-row:disabled {
  cursor: not-allowed;
}
.wpe-row-icon { display: inline-flex; flex: none; color: var(--dsw-alias-label-secondary); }
.wpe-row-icon-folder { color: var(--dsw-alias-brand-primary); }
.wpe-row-icon-warn { color: #d97706; }
.wpe-row-name {
  flex: 1 1 0;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.wpe-row-kind {
  flex: none;
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  margin-left: auto;
  padding-left: 8px;
}
.wpe-row-no-permission {
  color: var(--dsw-alias-label-tertiary);
  opacity: .72;
}
.wpe-row-no-permission .wpe-row-name {
  text-decoration: line-through;
}
.wpe-row-system:not(.wpe-row-no-permission) .wpe-row-name {
  color: #b45309;
}
.wpe-row-hidden {
  opacity: .6;
}
.wpe-row-loop {
  opacity: .65;
}
.wpe-empty {
  color: var(--dsw-alias-label-secondary);
  padding: 18px 10px;
  font-size: 13px;
}
.wpe-error {
  color: var(--dsw-alias-state-error-primary);
  padding: 6px 8px;
  font-size: 12px;
  line-height: 18px;
}
.wpe-status {
  color: var(--dsw-alias-label-secondary);
  padding: 4px 8px;
  font-size: 12px;
}
.wpe-toast {
  position: absolute;
  left: 50%;
  bottom: 12px;
  transform: translateX(-50%);
  background: var(--dsw-alias-bg-overlay);
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  padding: 6px 12px;
  font-size: 12px;
  box-shadow: 0 6px 20px rgba(0,0,0,.14);
  z-index: 5;
  white-space: nowrap;
  max-width: 90%;
  overflow: hidden;
  text-overflow: ellipsis;
}
.wpe-footer {
  flex: none;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  border-top: 1px solid var(--dsw-alias-border-l3);
  flex-wrap: wrap;
}
.wpe-footer-gap { flex: 1; }
.wpe-manual {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 8px 2px;
}
.wpe-manual-input {
  width: 100%;
  height: 36px;
  padding: 6px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  outline: none;
}
.wpe-manual-input:focus { border-color: var(--dsw-alias-brand-primary); }
.wpe-manual-actions { display: flex; gap: 8px; justify-content: flex-end; }
/* ---------- create-folder dialog ---------- */
.wpe-create.wpe-create {
  width: min(400px, 100%);
  height: auto;
  max-height: calc(100dvh - 64px);
}
.wpe-create-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 18px 20px 16px;
}
.wpe-create-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  line-height: 22px;
}
.wpe-create-in {
  margin: -6px 0 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
  overflow-wrap: anywhere;
}
.wpe-create-input { height: 34px; }
.wpe-create .wpe-error { padding: 0; }
.wpe-create-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 2px;
}
/* ---------- dark mode adaptation ---------- */
body[data-ds-dark-theme] .wpe-row-icon-warn { color: var(--dsw-static-amber-400); }
body[data-ds-dark-theme] .wpe-row-system:not(.wpe-row-no-permission) .wpe-row-name { color: var(--dsw-static-amber-400); }
body[data-ds-dark-theme] .wpe-toast { background: var(--dsw-alias-bg-layer-3); }
`;

		if (typeof document !== "undefined") {
			// Reuse the existing style tag across HMR module replacement so CSS changes
			// apply without a page reload, and never append a duplicate tag.
			let style = document.querySelector("style[data-plugin-css=\"dsh-workspace-picker-enhance\"]");
			if (style === null) {
				style = document.createElement("style");
				style.dataset.pluginCss = "dsh-workspace-picker-enhance";
				document.head.appendChild(style);
			}
			style.textContent = CSS;
		}

		// ---------- API ----------
		function parseResponse(r) {
			if (r.ok) return r.json();
			return r.json().catch(() => ({ error: 'HTTP ' + r.status }));
		}
		const api = {
			roots: () => fetch('/plugins/workspace-picker-enhance/roots').then(parseResponse),
			list: (path) => fetch('/plugins/workspace-picker-enhance/list?path=' + encodeURIComponent(path)).then(parseResponse),
			/**
			 * Create one child directory under the current level. The host route
			 * answers with `{ path, name }`; failures carry a stable `error` code
			 * (`invalid-name`, `directory-exists`, `parent-not-found`,
			 * `permission-denied`, `create-failed`) mapped to localized copy.
			 */
			mkdir: (path, name) => fetch('/plugins/workspace-picker-enhance/mkdir', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ path, name }),
			}).then(async (response) => {
				const data = await response.json().catch(() => ({ error: 'HTTP ' + response.status }));
				if (response.ok) return data;
				const error = new Error((data && data.message) || (data && data.error) || 'HTTP ' + response.status);
				error.code = (data && data.error) || 'create-failed';
				throw error;
			}),
		};

		// ---------- helpers ----------
		function computerLabel(platform) {
			return platform === 'win32' ? '此电脑' : '/';
		}

		function displayCrumbs(listing, platform) {
			const crumbs = listing && listing.crumbs ? listing.crumbs.slice() : [];
			if (platform === 'win32' && crumbs.length > 0) {
				return [{ name: '此电脑', path: '::computer', kind: 'computer' }, ...crumbs];
			}
			return crumbs;
		}

		function isRootPath(p, platform) {
			if (!p) return false;
			if (platform === 'win32') return /^[A-Za-z]:[\\/]?$/.test(p);
			return p === '/';
		}

		function parentPath(listing, platform) {
			if (!listing || !listing.crumbs || listing.crumbs.length <= 1) return null;
			return listing.crumbs[listing.crumbs.length - 2].path;
		}

		/** Human-readable name of a listing's own directory (its last breadcrumb). */
		function displayDirectoryName(listing) {
			if (!listing) return '';
			const crumbs = listing.crumbs || [];
			const last = crumbs[crumbs.length - 1];
			return (last && last.name) || listing.path || '';
		}

		function rowLabel(entry) {
			if (entry.readable === false) return '无访问权限，不可选择';
			if (entry.loop === true) return '目录循环，无法进入';
			if (entry.system) return '系统目录，修改可能影响系统稳定性';
			return '';
		}

		// ---------- component ----------
		function EnhancedDirectoryFlow(props) {
			const open = props.open;
			const busy = props.busy;
			const onPicked = props.onPicked;
			const onCancel = props.onCancel;
			const t = props.t || ((key) => key);

			const [mode, setMode] = useState('roots'); // roots | dir | manual
			const [rootsData, setRootsData] = useState(null);
			const [listing, setListing] = useState(null);
			const [loading, setLoading] = useState(false);
			const [error, setError] = useState(null);
			const [notice, setNotice] = useState(null);
			const [manualDraft, setManualDraft] = useState('');
			const [selectedPath, setSelectedPath] = useState(null);
			const [folderDialog, setFolderDialog] = useState(false);
			const [folderDraft, setFolderDraft] = useState('');
			const [creatingFolder, setCreatingFolder] = useState(false);
			const [createError, setCreateError] = useState(null);
			const requestSeq = useRef(0);
			const noticeTimer = useRef(null);

			const showNotice = useCallback((text) => {
				setNotice(text);
				if (noticeTimer.current) clearTimeout(noticeTimer.current);
				noticeTimer.current = setTimeout(() => setNotice(null), 2600);
			}, []);

			useEffect(() => () => {
				requestSeq.current += 1;
				if (noticeTimer.current) clearTimeout(noticeTimer.current);
			}, []);

			const goRoots = useCallback(() => {
				const seq = ++requestSeq.current;
				setMode('roots');
				setLoading(true);
				setError(null);
				setListing(null);
				setSelectedPath(null);
				api.roots().then((data) => {
					if (seq !== requestSeq.current) return;
					setRootsData(data);
					setLoading(false);
				}).catch((reason) => {
					if (seq !== requestSeq.current) return;
					setError(reason instanceof Error ? reason.message : String(reason));
					setLoading(false);
				});
			}, []);

			const navigate = useCallback((path) => {
				if (!path || path === '::computer') {
					goRoots();
					return;
				}
				const seq = ++requestSeq.current;
				setMode('dir');
				setLoading(true);
				setError(null);
				setListing(null);
				setSelectedPath(null);
				api.list(path).then((data) => {
					if (seq !== requestSeq.current) return;
					if (data.error) {
						setError(data.error);
						setLoading(false);
						return;
					}
					setListing(data);
					setSelectedPath(data.path);
					setLoading(false);
				}).catch((reason) => {
					if (seq !== requestSeq.current) return;
					setError(reason instanceof Error ? reason.message : String(reason));
					setLoading(false);
				});
			}, [goRoots]);

			const goUp = useCallback(() => {
				if (mode === 'roots') return;
				const platform = rootsData?.platform || (listing && listing.platform) || 'linux';
				if (!listing || isRootPath(listing.path, platform)) {
					goRoots();
					return;
				}
				const parent = parentPath(listing, platform);
				if (parent) navigate(parent);
			}, [mode, rootsData, listing, goRoots, navigate]);

			const handleRowClick = useCallback((entry) => {
				if (entry.readable === false) {
					showNotice('无法访问此文件夹');
					return;
				}
				if (entry.loop === true) {
					showNotice('检测到目录循环，无法进入');
					return;
				}
				navigate(entry.path);
			}, [navigate, showNotice]);

			const enterManual = useCallback(() => {
				const current = mode === 'dir' && listing ? listing.path : '';
				setManualDraft(current || '');
				setMode('manual');
				setError(null);
			}, [mode, listing]);

			const submitManualBrowse = useCallback(() => {
				const draft = manualDraft.trim();
				if (!draft) return;
				navigate(draft);
			}, [manualDraft, navigate]);

			const submitManualPick = useCallback(() => {
				const draft = manualDraft.trim();
				if (!draft) return;
				onPicked(draft);
			}, [manualDraft, onPicked]);

			// ---------- create folder ----------
			/** IME confirmation (e.g. Chinese pinyin Enter) must not submit a half-composed name. */
			const composingFolderName = useRef(false);
			/** Map a host create-failure code onto the dialog's localized alert. */
			const createErrorText = useCallback((reason) => {
				const code = reason && reason.code;
				if (code === 'directory-exists') return t('browser.errFolderExists');
				if (code === 'invalid-name' || code === 'invalid-parent') return t('browser.errFolderName');
				if (code === 'parent-not-found') return t('browser.errParentMissing');
				if (code === 'permission-denied') return t('browser.errPermission');
				if (code === 'method-not-allowed') return t('browser.errUnsupported');
				return t('browser.errCreate');
			}, [t]);

			const openFolderDialog = useCallback(() => {
				if (mode !== 'dir' || !listing || loading || busy) return;
				setFolderDraft('');
				setCreateError(null);
				setCreatingFolder(false);
				setFolderDialog(true);
			}, [mode, listing, loading, busy]);

			const closeFolderDialog = useCallback(() => {
				if (creatingFolder) return;
				setFolderDialog(false);
				setFolderDraft('');
				setCreateError(null);
			}, [creatingFolder]);

			/**
			 * Create the drafted folder inside the level currently listed, then
			 * acknowledge and walk into it so "Select this folder" acts on it.
			 */
			const submitFolder = useCallback(() => {
				if (!listing || creatingFolder) return;
				const parent = listing.path;
				const name = folderDraft.trim();
				if (!name) return;
				setCreatingFolder(true);
				setCreateError(null);
				api.mkdir(parent, name).then((created) => {
					setCreatingFolder(false);
					setFolderDialog(false);
					setFolderDraft('');
					showNotice(t('browser.folderCreated', { name }));
					navigate((created && created.path) || parent);
				}).catch((reason) => {
					setCreatingFolder(false);
					setCreateError(createErrorText(reason));
				});
			}, [listing, creatingFolder, folderDraft, navigate, showNotice, t, createErrorText]);

			useEffect(() => {
				if (!open) return;
				requestSeq.current += 1;
				setMode('roots');
				setListing(null);
				setSelectedPath(null);
				setError(null);
				setNotice(null);
				setManualDraft('');
				setFolderDialog(false);
				setFolderDraft('');
				setCreatingFolder(false);
				setCreateError(null);
				setLoading(true);
				api.roots().then((data) => {
					if (!open) return;
					setRootsData(data);
					setLoading(false);
				}).catch((reason) => {
					if (!open) return;
					setError(reason instanceof Error ? reason.message : String(reason));
					setLoading(false);
				});
				return () => {
					requestSeq.current += 1;
				};
			}, [open]);

			if (!open) return null;

			const platform = rootsData?.platform || (listing && listing.platform) || 'linux';
			const crumbs = mode === 'roots'
				? [{ name: computerLabel(platform), path: '::computer', kind: 'computer' }]
				: (mode === 'dir' && listing ? displayCrumbs(listing, platform) : []);

			const footerOpenDisabled = mode !== 'dir' || !listing || loading || busy;

			const listContent = mode === 'roots'
				? (rootsData ? rootsData.roots : [])
				: (mode === 'dir' && listing ? listing.entries : []);

			const renderRow = (entry, index) => {
				const blocked = entry.readable === false;
				const looped = entry.loop === true;
				const label = rowLabel(entry);
				const icon = blocked
					? h('span', { className: 'wpe-row-icon' }, '🔒')
					: entry.system
						? h(IconWarningOutline16, { size: 15, className: 'wpe-row-icon wpe-row-icon-warn' })
						: h(IconFolderOpen16, { size: 16, className: 'wpe-row-icon wpe-row-icon-folder' });
				const row = h('button', {
					type: 'button',
					key: entry.path || index,
					className: 'wpe-row'
						+ (blocked ? ' wpe-row-no-permission' : '')
						+ (entry.hidden ? ' wpe-row-hidden' : '')
						+ (entry.system ? ' wpe-row-system' : '')
						+ (looped ? ' wpe-row-loop' : ''),
					'aria-disabled': (blocked || looped) || undefined,
					onClick: () => handleRowClick(entry),
					title: label || undefined,
					'aria-label': (entry.name || '') + (label ? '，' + label : ''),
				}, icon, h('span', { className: 'wpe-row-name' }, entry.name || entry.path), h('span', { className: 'wpe-row-kind' }, entry.kind === 'drive' ? '磁盘' : entry.kind === 'mount' ? '挂载点' : entry.kind === 'root' ? '根目录' : '文件夹'));

				if (!label) return row;
				return h(Tooltip, { key: entry.path || index, label, side: 'right' }, row);
			};

			const dialog = h(Modal, {
				open,
				onClose: () => { if (!busy && !folderDialog) onCancel(); },
				title: t('browser.title'),
				className: 'wpe-dialog',
				headless: true,
			},
				h('div', { className: 'wpe-header' },
					h('div', { className: 'wpe-title-row' },
						h('h2', { className: 'wpe-title' }, t('browser.title')),
						h('button', {
							type: 'button',
							className: 'wpe-icon-btn',
							title: t('browser.refresh'),
							onClick: () => {
								if (mode === 'roots') goRoots();
								else if (mode === 'dir' && listing) navigate(listing.path);
							},
							disabled: loading,
						}, h(IconRefreshOutline16, { size: 15 })),
						h('button', {
							type: 'button',
							className: 'wpe-icon-btn',
							title: t('browser.manual'),
							onClick: enterManual,
						}, h(IconEditOutline16, { size: 15 })),
					),
					h('div', { className: 'wpe-toolbar' },
						h('button', {
							type: 'button',
							className: 'wpe-icon-btn',
							title: t('browser.up'),
							onClick: goUp,
							disabled: mode === 'roots' || loading,
						}, h(IconChevronUpOutline14, { size: 15 })),
						h('div', { className: 'wpe-crumbs', role: 'navigation' },
							crumbs.map((crumb, index) => h('span', { key: crumb.path + '-' + index, style: { display: 'inline-flex', alignItems: 'center', minWidth: 0 } },
								index > 0 ? h(IconChevronRightOutline14, { size: 12, className: 'wpe-crumb-sep' }) : null,
								h('button', {
									type: 'button',
									className: 'wpe-crumb',
									disabled: mode === 'roots' || loading,
									onClick: () => {
										if (crumb.path === '::computer') goRoots();
										else navigate(crumb.path);
									},
								}, crumb.name)
							))
						),
					),
					mode === 'dir' && listing ? h('div', { className: 'wpe-path' }, listing.path) : null,
				),
				h('div', { className: 'wpe-content' },
					mode === 'manual' ? h('div', { className: 'wpe-manual' },
						h('input', {
							className: 'wpe-manual-input',
							value: manualDraft,
							placeholder: t('browser.manualPlaceholder'),
							autoFocus: true,
							onChange: (e) => setManualDraft(e.target.value),
							onKeyDown: (e) => {
								if (e.key === 'Enter') submitManualBrowse();
							},
						}),
						h('div', { className: 'wpe-manual-actions' },
							h(Button, { variant: 'outline', onClick: goRoots }, t('browser.backGraphical')),
							h(Button, { variant: 'outline', onClick: submitManualBrowse }, t('browser.browse')),
							h(Button, { variant: 'primary', onClick: submitManualPick }, t('browser.pickPath')),
						),
						error ? h('div', { className: 'wpe-error', role: 'alert' }, error) : null,
					) : h('div', { className: 'wpe-list' },
						loading && listContent.length === 0 ? h('div', { className: 'wpe-status' }, t('browser.loading')) : null,
						listContent.length === 0 && !loading ? h('div', { className: 'wpe-empty' }, t('browser.empty')) : null,
						listContent.map(renderRow),
						error ? h('div', { className: 'wpe-error', role: 'alert' }, error) : null,
					),
					notice ? h('div', { className: 'wpe-toast', role: 'status' }, notice) : null,
				),
				h('div', { className: 'wpe-footer' },
					h(Button, { variant: 'outline', onClick: onCancel, disabled: busy }, t('browser.cancel')),
					h(Button, {
						variant: 'outline',
						onClick: openFolderDialog,
						disabled: mode !== 'dir' || !listing || loading || busy,
					}, t('browser.newFolder')),
					h('span', { className: 'wpe-footer-gap' }),
					h(Button, {
						variant: 'primary',
						disabled: footerOpenDisabled,
						onClick: () => { if (selectedPath) onPicked(selectedPath); },
					}, t('browser.open')),
				)
			);

			const createDialog = folderDialog && mode === 'dir' && listing ? h(Modal, {
				open: true,
				onClose: closeFolderDialog,
				title: t('browser.newFolder'),
				className: 'wpe-dialog wpe-create',
				headless: true,
			},
				h('div', { className: 'wpe-create-body' },
					h('h3', { className: 'wpe-create-title' }, t('browser.newFolder')),
					h('p', { className: 'wpe-create-in' }, t('browser.folderCreateIn', { name: displayDirectoryName(listing) })),
					h('input', {
						className: 'wpe-manual-input wpe-create-input',
						value: folderDraft,
						placeholder: t('browser.folderNamePlaceholder'),
						'aria-label': t('browser.folderName'),
						autoFocus: true,
						disabled: creatingFolder,
						onChange: (event) => setFolderDraft(event.target.value),
						onCompositionStart: () => { composingFolderName.current = true; },
						onCompositionEnd: () => { composingFolderName.current = false; },
						onKeyDown: (event) => {
							if (event.key === 'Enter') {
								if (composingFolderName.current || event.nativeEvent?.isComposing) return;
								event.preventDefault();
								submitFolder();
							} else if (event.key === 'Escape') {
								if (composingFolderName.current) return;
								event.stopPropagation();
								closeFolderDialog();
							}
						},
					}),
					createError ? h('div', { className: 'wpe-error', role: 'alert' }, createError) : null,
					h('div', { className: 'wpe-create-actions' },
						h(Button, { variant: 'outline', onClick: closeFolderDialog, disabled: creatingFolder }, t('browser.cancel')),
						h(Button, {
							variant: 'primary',
							onClick: submitFolder,
							disabled: creatingFolder || folderDraft.trim() === '',
						}, creatingFolder ? t('browser.creatingFolder') : t('browser.create')),
					),
				)
			) : null;

			return h(react.Fragment, null, dialog, createDialog);
		}

		// ---------- flow registration ----------
		const LOCALE_NS = 'workspace-picker-enhance';
		const inject = ['slots', 'locale'];

		function apply(ctx) {
			ctx.effect(() => {
				const disposers = [];
				const dictionaries = [
					['zh', {
						'browser.title': '选择工作区目录',
						'browser.up': '返回上一级',
						'browser.refresh': '刷新',
						'browser.manual': '手动输入路径',
						'browser.manualPlaceholder': '输入完整路径，如 D:\\Projects\\AI',
						'browser.browse': '浏览',
						'browser.pickPath': '选择此路径',
						'browser.backGraphical': '返回图形浏览',
						'browser.open': '选择此文件夹',
						'browser.cancel': '取消',
						'browser.loading': '加载中…',
						'browser.empty': '此位置没有可进入的文件夹',
						'browser.newFolder': '新建文件夹',
						'browser.folderCreateIn': '在"{name}"中新建文件夹',
						'browser.folderName': '文件夹名称',
						'browser.folderNamePlaceholder': '未命名文件夹',
						'browser.create': '创建',
						'browser.creatingFolder': '创建中…',
						'browser.folderCreated': '已创建文件夹「{name}」',
						'browser.errFolderExists': '同名文件夹已存在',
						'browser.errFolderName': '文件夹名称不合法',
						'browser.errParentMissing': '上级目录不存在或不可访问',
						'browser.errPermission': '没有权限在此创建文件夹',
						'browser.errUnsupported': '当前宿主不支持新建文件夹',
						'browser.errCreate': '无法创建文件夹',
					}],
					['en', {
						'browser.title': 'Select Workspace Directory',
						'browser.up': 'Up one level',
						'browser.refresh': 'Refresh',
						'browser.manual': 'Enter path manually',
						'browser.manualPlaceholder': 'Enter full path, e.g. /home/user/project',
						'browser.browse': 'Browse',
						'browser.pickPath': 'Use this path',
						'browser.backGraphical': 'Back to graphical browser',
						'browser.open': 'Select this folder',
						'browser.cancel': 'Cancel',
						'browser.loading': 'Loading…',
						'browser.empty': 'No enterable folders here',
						'browser.newFolder': 'New folder',
						'browser.folderCreateIn': 'New folder in "{name}"',
						'browser.folderName': 'Folder name',
						'browser.folderNamePlaceholder': 'Untitled folder',
						'browser.create': 'Create',
						'browser.creatingFolder': 'Creating…',
						'browser.folderCreated': 'Created folder "{name}"',
						'browser.errFolderExists': 'A folder with that name already exists',
						'browser.errFolderName': 'That folder name is not allowed',
						'browser.errParentMissing': 'The parent folder is missing or unreadable',
						'browser.errPermission': 'No permission to create a folder here',
						'browser.errUnsupported': 'This host does not support creating folders',
						'browser.errCreate': 'Could not create the folder',
					}],
				];
				try {
					for (const [locale, dict] of dictionaries) disposers.push(ctx.locale.register(LOCALE_NS, locale, dict));
				} catch (error) {
					for (const dispose of disposers.reverse()) dispose();
					throw error;
				}
				return () => {
					for (const dispose of disposers) dispose();
				};
			}, 'workspace-picker-enhance: dictionaries');

			const injected = () => ({
				listDirectory: (path, signal) => {
					// The enhanced browser uses its own API for permission/risk metadata.
					// Keep this shape for compatibility with the directory-flow owner.
					return api.list(path);
				},
				createDirectory: (path, name) => api.mkdir(path, name).then((created) => created.path),
				roots: () => api.roots(),
				t: ctx.locale.bind(LOCALE_NS),
			});

			ctx.slots.inject('conversation.hero.workspace.directoryFlow', () => ctx.slots.inject('sidebar.workspaces.directoryFlow', function* () {
				yield ctx.slots.register({
					name: 'conversation.hero.workspace.directoryFlow',
					priority: -1,
					inject: injected,
				}, EnhancedDirectoryFlow);
				yield ctx.slots.register({
					name: 'sidebar.workspaces.directoryFlow',
					priority: -1,
					inject: injected,
				}, EnhancedDirectoryFlow);
			}));

			// DSH 0.3 adds the workspace.picker Factory's own directory-flow hole
			// (used by the DeepSeek chat import dialog). Fill it with the same
			// enhanced flow so the new surface is covered too.
			ctx.slots.inject('workspace.picker.directoryFlow', () => ctx.slots.register({
				name: 'workspace.picker.directoryFlow',
				priority: -1,
				inject: injected,
			}, EnhancedDirectoryFlow));
		}

		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});
