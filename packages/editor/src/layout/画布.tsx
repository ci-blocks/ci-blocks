import { useEffect, useRef, useState } from 'react';
import * as Blockly from 'blockly';
import 'blockly/blocks';
import { 注册所有积木 } from '../blockly/注册积木';
import { 工作区转IR } from '../blockly/工作区转IR';
import { 初始化右键菜单, 设置右键菜单语言 } from '../blockly/右键菜单';
import { use编辑器 } from '../store/编辑器状态';
import { use语言 } from '../store/语言状态';
import type { CIBBlock, IRNode } from '@cib/block-sdk';
import { 从文本框读名称 } from '@cib/core';
import { 收集诊断, 收集画布诊断, type 积木诊断 } from '../blockly/诊断';
import { 读颜色 } from '../外观/主题';
import { use外观 } from '../store/外观状态';
import { 读画布快照, 存画布快照, 清画布快照 } from '../cib/画布快照';
import { type 语言包 } from '@cib/i18n';

/** 当前主题下的错误色与网格色（Blockly 需要具体颜色，不能直接用 var()） */
const 错误色 = () => 读颜色('error', '#e74c3c');
const 网格色 = () => 读颜色('grid-colour', '#bbbbbb');

import * as zhHans from 'blockly/msg/zh-hans';
import * as zhHant from 'blockly/msg/zh-hant';
import * as en from 'blockly/msg/en';
import * as enGb from 'blockly/msg/en-gb';
import * as ja from 'blockly/msg/ja';
import * as ko from 'blockly/msg/ko';
import * as fr from 'blockly/msg/fr';
import * as de from 'blockly/msg/de';
import * as it from 'blockly/msg/it';
import * as es from 'blockly/msg/es';
import * as pt from 'blockly/msg/pt';
import * as ptBr from 'blockly/msg/pt-br';
import * as ar from 'blockly/msg/ar';

/** Blockly 自带的所有语言消息；没有对应语言的退回英文 */
const Blockly语言包表: Record<string, any> = {
    'zh-CN': zhHans,
    'zh-HK': zhHant,
    'zh-MO': zhHant,
    'zh-TW': zhHant,
    'en-US': en,
    'en-GB': enGb,
    'ja-JP': ja,
    'ko-KR': ko,
    'fr-FR': fr,
    'de-DE': de,
    'it-IT': it,
    'es-ES': es,
    'pt-PT': pt,
    'pt-BR': ptBr,
    'ar-SA': ar,
};

interface Props {
    工作区: React.MutableRefObject<Blockly.WorkspaceSvg | null>;
    工作流名称?: string;
}

const 默认工作流名称 = '未命名工作流';

/**
 * 把诊断结果反映到画布上：有「错误」的积木加红色警示描边 + tooltip 提示，
 * 已修好的积木恢复原样。只动 DOM 样式，不改积木定义，避免触发变更事件导致循环。
 */
function 标记诊断(工作区: Blockly.WorkspaceSvg, 诊断: 积木诊断[]) {
    const 有错的积木 = new Map<string, string[]>();
    for (const d of 诊断) {
        if (d.级别 !== '错误') continue;
        const 现有 = 有错的积木.get(d.积木id) ?? [];
        现有.push(d.消息);
        有错的积木.set(d.积木id, 现有);
    }

    const svg = 工作区.getParentSvg() as SVGElement;
    const 待渲染: string[] = [];
    for (const 积木 of 工作区.getAllBlocks(false)) {
        // 积木的 svgGroup_ 在不同渲染阶段可能还没挂上，统一从工作区 svg 里按 data-id 找
        const 组 = (svg?.querySelector(`[data-id="${积木.id}"]`) as SVGElement | null)
            ?? ((积木 as any).svgGroup_ as SVGElement | undefined);
        const 路径 =
            (组?.querySelector('.blocklyPath') as SVGElement | null) ??
            ((积木 as any).pathObject_?.svgPath as SVGElement | undefined) ??
            null;
        if (!路径) {
            待渲染.push(积木.id);
            continue;
        }

        const 错误列表 = 有错的积木.get(积木.id);
        // Blockly 渲染器会把样式写在路径的 style 里，优先级高于 setAttribute，
        // 直接改属性可能被覆盖，所以同时处理 style 和属性。
        if (错误列表 && 错误列表.length > 0) {
            路径.style.stroke = 错误色();
            路径.style.strokeWidth = '4';
            路径.setAttribute('stroke', 错误色());
            路径.setAttribute('stroke-width', '4');
            路径.style.filter = `drop-shadow(0 0 5px ${错误色()})`;
            路径.setAttribute('data-cib-error', '1');
            积木.setTooltip?.(
                `${积木.type}\n\n${错误列表.map((m) => `• ${m}`).join('\n')}`,
            );
        } else if (路径.getAttribute('data-cib-error') === '1') {
            路径.style.stroke = '';
            路径.style.strokeWidth = '';
            路径.style.filter = '';
            路径.removeAttribute('stroke');
            路径.removeAttribute('stroke-width');
            路径.removeAttribute('data-cib-error');
        }
    }

    // 刚创建/刚载入的积木可能还没渲染出路径，下一帧再补一次标记
    if (待渲染.length > 0) {
        requestAnimationFrame(() => {
            try {
                标记诊断(工作区, 诊断);
            } catch {}
        });
    }
}

/**
 * 积木预览面板（toolbox 的 flyout）固定缩放倍率。
 *
 * Blockly 的 flyout 是挂在同一个 .blocklySvg 里的独立嵌套工作区，它通过
 * flyout.getFlyoutScale() 取自父工作区的倍率。因此主视图一缩放，左侧积木预览里的
 * 积木也会跟着变大/变小。这里把该取值固定在 1，并在每次视口/内容变化后把 flyout
 * 工作区的缩放同步回 1，使其内容始终保持原始尺寸，只有主视图缩放。
 */
const 预览面板固定缩放 = 1;

/** 把预览面板缩放锁定为固定值；返回解除锁定的函数。 */
function 锁定预览面板缩放(工作区: Blockly.WorkspaceSvg): () => void {
    const 预览面板 = 工作区.getToolbox()?.getFlyout();
    if (!预览面板) return () => {};

    // 以类型声明形式覆盖实例方法，不改动原型，避免影响其他工作区
    const 可缩放面板 = 预览面板 as { getFlyoutScale?: () => number };
    const 原有取值 = 可缩放面板.getFlyoutScale;
    if (typeof 原有取值 !== 'function') return () => {};

    const 同步 = () => {
        const 内部工作区 = 预览面板.getWorkspace();
        if (内部工作区.scale !== 预览面板固定缩放) {
            内部工作区.setScale(预览面板固定缩放);
        }
    };

    可缩放面板.getFlyoutScale = () => 预览面板固定缩放;
    同步();

    // 缩放按钮、滚轮、视图菜单、窗口尺寸变化都会重新排版预览面板，此时补一次同步
    工作区.addChangeListener(同步);
    const 自适应 = () => {
        同步();
        预览面板.reflow();
    };
    window.addEventListener('resize', 自适应);

    return () => {
        工作区.removeChangeListener(同步);
        window.removeEventListener('resize', 自适应);
        可缩放面板.getFlyoutScale = 原有取值;
        预览面板.getWorkspace().setScale(工作区.scale);
    };
}

export function 画布({ 工作区, 工作流名称 }: Props) {
    const 容器 = useRef<HTMLDivElement>(null);
    const 快照ref = useRef<any>(null);
    const [缩放, set缩放] = useState(0.9);
    const [logo就绪, setLogo就绪] = useState(false);
    const 积木箱 = use编辑器((s) => s.积木箱);
    const setIR = use编辑器((s) => s.setIR);
    const set诊断 = use编辑器((s) => s.set诊断);
    const 设置工作流名称 = use编辑器((s) => s.设置工作流名称);
    const 语言包 = use语言((s) => s.语言包);
    const 语言 = use语言((s) => s.语言);
    // 主题切换时需要重建工作区，让网格颜色等跟随主题
    const 当前是深色 = use外观((s) => s.当前是深色);
    // 每次收到「载入图纸」请求就自增，用来触发下面的 effect 重建工作区。
    // 用订阅而不是 selector：这样即使图纸对象相同也能触发重建。
    const [载入版本, set载入版本] = useState(0);

    useEffect(() => {
        return use编辑器.subscribe((状态, 上一状态) => {
            if (状态.待载入图纸 && 状态.待载入图纸 !== 上一状态.待载入图纸) {
                set载入版本((v) => v + 1);
            }
        });
    }, []);

    useEffect(() => {
        if (积木箱.length === 0) return;
        if (!容器.current) return;

        setLogo就绪(false);

        const Blockly语言包 = Blockly语言包表[语言] ?? en;
        Blockly.setLocale(Blockly语言包);
        初始化右键菜单();

        let 快照 = 快照ref.current;
        // 内存里没有（组件被 HMR 重建 / 页面刚刷新）就从 localStorage 恢复
        if (!快照) 快照 = 读画布快照();
        // 有待载入的图纸（例如从 YAML 导入）时，以图纸为准重新建工作区，
        // 否则会用旧快照把「当前画布」恢复回来、把图纸覆盖掉。
        const 图纸 = use编辑器.getState().消费待载入图纸();
        if (工作区.current) {
            if (图纸) {
                // 直接作废：不保存快照
                工作区.current.dispose();
                工作区.current = null;
                快照 = null;
                快照ref.current = null;
                清画布快照();
            } else {
                try {
                    快照 = Blockly.serialization.workspaces.save(工作区.current);
                } catch (e) {
                    console.warn('保存工作区失败：', e);
                }
                工作区.current.dispose();
                工作区.current = null;
            }
        }

        容器.current.innerHTML = '';
        设置右键菜单语言(语言包);
        注册所有积木(积木箱, 语言包);

        const ws = Blockly.inject(容器.current, {
            toolbox: 生成工具箱(积木箱, 语言包),
            grid: { spacing: 20, length: 3, colour: 网格色(), snap: true },
            zoom: { controls: true, wheel: true, startScale: 0.9 },
            trashcan: true,
            renderer: 'zelos',
            media: '/blockly-media/',
        });

        工作区.current = ws;

        // 左侧积木预览面板不随主视图缩放
        const 解除预览面板锁定 = 锁定预览面板缩放(ws);

        if (快照) {
            try {
                Blockly.serialization.workspaces.load(快照, ws);
            } catch (e) {
                console.warn('恢复工作区失败：', e);
            }
            const 所有块 = ws.getAllBlocks(false);
            for (const b of 所有块) {
                if (b.type === 'cib/build' && typeof (b as any).updateShape_ === 'function') {
                    try {
                        const 工具链 = b.getFieldValue('工具链');
                        (b as any).updateShape_(工具链);
                    } catch {}
                }
            }
        }

        // 载入外部图纸（从 YAML 导入 / 打开文件等）
        if (图纸) {
            try {
                Blockly.serialization.workspaces.load(图纸 as any, ws);
            } catch (e) {
                console.warn('载入积木图纸失败：', e);
            }
            for (const b of ws.getAllBlocks(false)) {
                if (b.type === 'cib/build' && typeof (b as any).updateShape_ === 'function') {
                    try {
                        const 工具链 = b.getFieldValue('工具链');
                        (b as any).updateShape_(工具链);
                    } catch {}
                }
            }
            try {
                Blockly.svgResize(ws);
            } catch {}
        }

        // 初始居中 + 显示 logo
        setTimeout(() => {
            try {
                Blockly.svgResize(ws);
                set缩放(ws.getScale?.() ?? 0.9);
                setLogo就绪(true);
            } catch (e) {
                console.warn('初始居中失败：', e);
            }
        }, 100);

        // ========== 变更监听：同步 IR + 缩放 ==========
        let 动画帧: number | null = null;
        let 防抖定时: number | null = null;
        let 更新版本 = 0;

        const 更新 = async () => {
            const 本次 = ++更新版本;
            const 当前ws = 工作区.current;
            if (!当前ws) return;

            let nodes: IRNode[] = [];
            let 生成诊断: 积木诊断[] = [];
            try {
                nodes = await 工作区转IR(
                    当前ws,
                    (id) => 积木箱.find((b) => b.id === id),
                    undefined,
                    生成诊断,
                );
            } catch (e) {
                console.error('工作区转 IR 失败：', e);
            }

            // 丢弃过期结果
            if (本次 !== 更新版本) return;
            if (工作区.current !== 当前ws) return;

            setIR(nodes);

            // ===== 诊断：生成期诊断 + 积木自身校验 + 画布级校验，并把有错误的积木标红 =====
            try {
                const 文案 = 语言包.画布校验;
                const 全部积木 = 当前ws.getAllBlocks(false) as any[];
                // 生成期诊断里出现的积木 id（如 cib/contract），换成用户看到的积木名
                const 本地化 = 生成诊断.map((d) => ({
                    ...d,
                    消息: d.消息.replace(/「(cib\/[\w-]+)」/g, (整段, id: string) => {
                        const 名 = 语言包.积木[id]?.keyword;
                        return 名 ? `「${名}」` : 整段;
                    }),
                }));
                const 诊断 = [
                    ...本地化,
                    ...收集诊断(
                        全部积木,
                        (type) => 积木箱.find((b) => b.id === type),
                        文案,
                    ),
                    ...收集画布诊断(
                        全部积木,
                        (type) => 积木箱.find((b) => b.id === type),
                        文案,
                    ),
                ];
                set诊断(诊断);
                标记诊断(当前ws, 诊断);
            } catch (e) {
                console.warn('积木诊断失败：', e);
            }

            // 工作流名称由画布上的「名称：…」文本框承载，读回后同步给预览栏
            const 名称框 = 当前ws
                .getTopBlocks(false)
                .find((b) => b.type === 'cib/text-note' && 从文本框读名称(b.getFieldValue('内容')));
            if (名称框) {
                const 名称 = 从文本框读名称(名称框.getFieldValue('内容'));
                if (名称) 设置工作流名称(名称);
            }

            try {
                快照ref.current = Blockly.serialization.workspaces.save(当前ws);
                存画布快照(快照ref.current);
            } catch {}

            if (动画帧) cancelAnimationFrame(动画帧);
            动画帧 = requestAnimationFrame(() => {
                try {
                    set缩放(当前ws.getScale?.() ?? 0.9);
                } catch {}
            });
        };

        const 触发更新 = () => {
            if (防抖定时) clearTimeout(防抖定时);
            防抖定时 = window.setTimeout(() => {
                防抖定时 = null;
                更新();
            }, 80);
        };

        const 变更处理 = (e: Blockly.Events.Abstract) => {
            // 纯 UI 事件（视口、选中）不触发重算
            if (e.isUiEvent) {
                // 但视口变化仍要同步缩放
                if (动画帧) cancelAnimationFrame(动画帧);
                动画帧 = requestAnimationFrame(() => {
                    try {
                        set缩放(ws.getScale?.() ?? 0.9);
                    } catch {}
                });
                return;
            }
            触发更新();
        };

        ws.addChangeListener(变更处理);
        更新();

        // 把真实工作区挂到 window，便于自动化测试 / 控制台排障时拿到实例
        (window as any).__CIB_WORKSPACE__ = ws;

        const 自适应 = () => Blockly.svgResize(ws);
        window.addEventListener('resize', 自适应);

        return () => {
            window.removeEventListener('resize', 自适应);
            if ((window as any).__CIB_WORKSPACE__ === ws) (window as any).__CIB_WORKSPACE__ = null;
            解除预览面板锁定();
            if (动画帧) cancelAnimationFrame(动画帧);
            if (防抖定时) clearTimeout(防抖定时);
            // 版本自增，让所有在途的异步结果作废
            更新版本++;
        };
    }, [积木箱, 语言, 载入版本, 当前是深色]);

    return (
        <div style={{ position: 'absolute', inset: 0 }}>
            {/* logo：最底层 */}
            {logo就绪 && (
                <img
                    src="/CI-Blocks%20Logo.png"
                    alt="CIB"
                    style={{
                        position: 'absolute',
                        left: '50%',
                        top: '50%',
                        transform: `translate(-50%, -50%) scale(${缩放})`,
                        width: 800,
                        height: 'auto',
                        opacity: 0.3,
                        pointerEvents: 'none',
                        zIndex: 0,
                        userSelect: 'none',
                    }}
                />
            )}

            {/* Blockly 画布：在 logo 之上 */}
            <div
                ref={容器}
                style={{
                    position: 'absolute',
                    inset: 0,
                    zIndex: 1,
                }}
            />
        </div>
    );
}

const 分类顺序: CIBBlock<any>['category'][] = [
    '基础',
    '门禁',
    '构建',
    '校验',
    '科研',
    '项目',
    '审计',
    '环境',
    '部署',
];

const 分类颜色: Record<string, string> = {
    基础: '#3498db',
    门禁: '#c0392b',
    构建: '#27ae60',
    校验: '#2980b9',
    科研: '#8e44ad',
    项目: '#d35400',
    审计: '#16a085',
    环境: '#7f8c8d',
    部署: '#f39c12',
};

const 分类图标: Record<string, string> = {
    基础: '🧩',
    门禁: '🚧',
    构建: '🔨',
    校验: '✅',
    科研: '🔬',
    项目: '📦',
    审计: '📝',
    环境: '⚙️',
    部署: '🚀',
};

function 生成工具箱(积木箱: CIBBlock<any>[], 包: 语言包) {
    const 分类表 = new Map<string, CIBBlock<any>[]>();
    for (const 分类 of 分类顺序) 分类表.set(分类, []);
    for (const b of 积木箱) {
        if (!分类表.has(b.category)) 分类表.set(b.category, []);
        分类表.get(b.category)!.push(b);
    }

    const contents: any[] = [];
    for (const [分类, 列表] of 分类表) {
        if (列表.length === 0) continue;
        const 显示名 = 包.分类[分类 as keyof typeof 包.分类] ?? 分类;
        contents.push({
            kind: 'category',
            name: `${分类图标[分类] ?? ''} ${显示名}`.trim(),
            colour: 分类颜色[分类] ?? '#5b80a5',
            contents: 列表.map((b) => ({ kind: 'block', type: b.id })),
        });
    }

    return { kind: 'categoryToolbox', contents };
}