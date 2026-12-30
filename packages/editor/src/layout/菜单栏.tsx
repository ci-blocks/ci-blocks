import { useState, useRef, useEffect } from 'react';
import * as Blockly from 'blockly';
import {
    导出CIB,
    保存CIB文件,
    导出YAML文件,
    导出JSON文件,
} from '../cib/保存';
import { 读取CIB文件, 应用CIB到工作区 } from '../cib/读取';
import { 取更新公告 } from '../cib/更新公告';
import { 加载模板列表, 加载模板, type 模板元信息 } from '../templates/加载器';
import { use语言 } from '../store/语言状态';
import { use编辑器 } from '../store/编辑器状态';
import type { 平台类型 } from '../store/编辑器状态';
import { 外部积木面板 } from '../components/外部积木面板';
import { YAML导入面板 } from '../components/YAML导入面板';
import { 外观面板 } from '../components/外观面板';
import type { 语言, 语言包 } from '@cib/i18n';

interface Props {
    工作区: React.MutableRefObject<Blockly.WorkspaceSvg | null>;
    工作流名称: string;
    设置工作流名称: (n: string) => void;
}

type 菜单名 = '文件' | '编辑' | '视图' | '工具' | '帮助' | null;

/** 快捷键面板里按键的展示样式 */
const 快捷键样式: React.CSSProperties = {
    display: 'inline-block',
    minWidth: 92,
    textAlign: 'center',
    fontSize: 12,
    fontFamily: 'Consolas, "Courier New", monospace',
    color: 'var(--cib-panel-fg)',
    background: 'var(--cib-panel-hover)',
    border: '1px solid var(--cib-panel-border)',
    borderBottomWidth: 2,
    borderRadius: 4,
    padding: '2px 6px',
};

/** 快捷键清单：与 KeyboardEvent 处理器里的实际行为保持一致 */
function 取快捷键分组(工具: 语言包['工具栏']): { 标题: string; 项: [string, string][] }[] {
    const 帮助 = 工具.帮助菜单;
    return [
        {
            标题: 帮助.分组菜单,
            项: [
                ['F', 工具.文件],
                ['E', 工具.编辑],
                ['V', 工具.视图],
                ['T', 工具.工具],
                ['H', 工具.帮助],
                ['F1', 帮助.快捷键],
                ['Esc', 帮助.快捷键弹层关闭],
            ],
        },
        {
            标题: 帮助.分组编辑器,
            项: [
                ['Ctrl+N', 帮助.快捷键新建],
                ['Ctrl+O', 帮助.快捷键打开],
                ['Ctrl+S', 帮助.快捷键保存],
                ['Ctrl+Shift+S', 工具.另存为],
            ],
        },
        {
            标题: 帮助.分组画布,
            项: [
                ['Ctrl+Z', 帮助.快捷键撤销],
                ['Ctrl+Y', 帮助.快捷键重做],
                ['Ctrl+C', 帮助.快捷键复制],
                ['Ctrl+X', 帮助.快捷键剪切],
                ['Ctrl+V', 帮助.快捷键粘贴],
                ['Ctrl+A', 帮助.快捷键全选],
                ['Delete', 帮助.快捷键删除],
            ],
        },
        {
            标题: 帮助.分组缩放,
            项: [
                ['Ctrl+滚轮', 帮助.快捷键滚轮缩放],
                ['Ctrl+=', 帮助.快捷键放大],
                ['Ctrl+-', 帮助.快捷键缩小],
                ['Ctrl+0', 帮助.快捷键重置缩放],
            ],
        },
    ];
}

/** 判断键盘事件是否发生在输入类元素上 */
function 是在输入中(e: KeyboardEvent): boolean {
    const t = e.target as HTMLElement | null;
    if (!t) return false;
    const tag = t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (t.isContentEditable) return true;
    return false;
}

export function 菜单栏({ 工作区, 工作流名称, 设置工作流名称 }: Props) {
    const [当前菜单, set当前菜单] = useState<菜单名>(null);
    const [提示, set提示] = useState('');
    const [显示关于, set显示关于] = useState(false);
    const [显示快捷键, set显示快捷键] = useState(false);
    const [显示更新公告, set显示更新公告] = useState(false);
    const [显示外观, set显示外观] = useState(false);
    const [显示YAML导入, set显示YAML导入] = useState(false);
    const [显示加载外部积木, set显示加载外部积木] = useState(false);
    const [模板列表, set模板列表] = useState<模板元信息[]>([]);
    const 文件输入 = useRef<HTMLInputElement>(null);
    const 语言 = use语言((s) => s.语言);
    // 目标平台（用于导出与平台选择）
    const 平台 = use编辑器((s) => s.平台);
    const 设置平台 = use编辑器((s) => s.设置平台);
    const 设置语言 = use语言((s) => s.设置语言);
    const 语言包 = use语言((s) => s.语言包);
    // 更新公告随界面语言切换
    const 更新公告列表 = 取更新公告(语言);
    const 菜单容器 = useRef<HTMLDivElement>(null);

    const 工具 = 语言包.工具栏;
    // 快捷键面板内容随界面语言变化
    const 快捷键分组 = 取快捷键分组(工具);

    useEffect(() => {
        const 关 = (e: MouseEvent) => {
            if (菜单容器.current && !菜单容器.current.contains(e.target as Node)) {
                set当前菜单(null);
            }
        };
        document.addEventListener('mousedown', 关);
        return () => document.removeEventListener('mousedown', 关);
    }, []);

    useEffect(() => {
        加载模板列表().then(set模板列表);
    }, []);

    const 显示提示 = (msg: string) => {
        set提示(msg);
        setTimeout(() => set提示(''), 2000);
    };

    const 切换菜单 = (名: '文件' | '编辑' | '视图' | '工具' | '帮助') => {
        set当前菜单((v) => (v === 名 ? null : 名));
    };

    // ========== 文件 ==========
    const 新建 = () => {
        if (!工作区.current) return;
        if (!confirm(工具.新建确认)) return;
        工作区.current.clear();
        设置工作流名称(语言包.通用.未命名工作流);
        set当前菜单(null);
        显示提示(工具.已新建);
    };

    const 从模板新建 = async (文件: string, 名称: string) => {
        if (!工作区.current) return;
        if (!confirm(工具.模板新建确认.replace('%1', 名称))) return;
        try {
            const 数据 = await 加载模板(文件);
            if (!工作区.current) return;
            工作区.current.clear();
            应用CIB到工作区(数据, 工作区.current);
            if (数据.工作流名称) 设置工作流名称(数据.工作流名称);
            if (数据.语言) 设置语言(数据.语言 as 语言);
            显示提示(`${工具.工具菜单.已加载模板}：${名称}`);
        } catch (e) {
            alert(`${工具.工具菜单.加载模板失败}：${(e as Error).message}`);
        }
        set当前菜单(null);
    };

    const 保存 = async () => {
        if (!工作区.current) return;
        const 文件 = 导出CIB(工作区.current, 语言, 工作流名称);
        const 结果 = await 保存CIB文件(文件, 工作流名称 || 语言包.通用.未命名工作流);
        set当前菜单(null);
        if (结果.成功) {
            显示提示(工具.已保存);
        } else if (结果.用户取消) {
            显示提示(工具.取消保存);
        } else {
            alert(`${工具.保存失败}：${结果.错误}`);
        }
    };

    const 另存为 = async () => {
        if (!工作区.current) return;
        const 文件 = 导出CIB(工作区.current, 语言, 工作流名称);
        const 结果 = await 保存CIB文件(文件, `${工作流名称 || 语言包.通用.未命名工作流}-副本`);
        set当前菜单(null);
        if (结果.成功) {
            显示提示(工具.已另存为);
        } else if (结果.用户取消) {
            显示提示(工具.取消保存);
        } else {
            alert(`${工具.保存失败}：${结果.错误}`);
        }
    };

    const 打开 = () => {
        文件输入.current?.click();
        set当前菜单(null);
    };

    const 选择文件 = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const 数据 = await 读取CIB文件(file);
            if (!工作区.current) return;
            应用CIB到工作区(数据, 工作区.current);
            if (数据.工作流名称) 设置工作流名称(数据.工作流名称);
            if (数据.语言) 设置语言(数据.语言 as 语言);
            显示提示(`${工具.已打开}：${file.name}`);
        } catch (err) {
            alert(`${工具.打开失败}：${(err as Error).message}`);
        }
        e.target.value = '';
    };

    const 生成YAML = (平台: 'github' | 'gitlab' | 'gitee' | 'circleci' = 'github'): string | null => {
        const yaml = document.querySelector('pre')?.textContent ?? '';
        if (!yaml) return null;
        // 预览栏已按平台生成；这里确保导出与当前选择一致
        void 平台;
        return yaml;
    };

    const 导出为 = async (格式: 'github' | 'gitlab' | 'gitee' | 'circleci' | 'jenkins' | 'generic') => {
        set当前菜单(null);
        if (格式 !== 'github' && 格式 !== 'gitlab' && 格式 !== 'gitee' && 格式 !== 'circleci' && 格式 !== 'generic') {
            alert(`${工具.暂未实现}：${格式}`);
            return;
        }
        // 导出哪个平台就临时把预览切过去，拿到对应 YAML 后再切回
        const 原平台 = 平台;
        const 目标平台 =
            格式 === 'github' || 格式 === 'gitlab' || 格式 === 'gitee' || 格式 === 'circleci'
                ? 格式
                : 原平台;
        if (目标平台 !== 原平台) {
            设置平台(目标平台);
            // 等 React 重渲染预览栏
            await new Promise((r) => setTimeout(r, 50));
        }
        const yaml = 生成YAML(目标平台);
        if (!yaml) {
            显示提示(工具.工具菜单.无YAML);
            return;
        }
        const 名 = 工作流名称 || 'workflow';
        const 建议名 =
            目标平台 === 'gitlab'
                ? `${名}.gitlab-ci`
                : 目标平台 === 'gitee'
                  ? `${名}.workflow`
                  : 目标平台 === 'circleci'
                    ? 'circleci-config'
                    : 名;
        const 结果 = await 导出YAML文件(yaml, 建议名);
        if (结果.成功) {
            显示提示(工具.已导出);
        } else if (结果.用户取消) {
            显示提示(工具.取消保存);
        } else {
            alert(`${工具.保存失败}：${结果.错误}`);
        }
    };

    const 导出积木JSON = async () => {
        if (!工作区.current) return;
        const json = Blockly.serialization.workspaces.save(工作区.current);
        const 名 = `${工作流名称 || 'workflow'}.blocks`;
        const 结果 = await 导出JSON文件(JSON.stringify(json, null, 2), 名);
        set当前菜单(null);
        if (结果.成功) {
            显示提示(工具.已导出);
        } else if (结果.用户取消) {
            显示提示(工具.取消保存);
        } else {
            alert(`${工具.保存失败}：${结果.错误}`);
        }
    };

    // ========== 编辑 ==========
    const 撤销 = () => {
        if (!工作区.current) return;
        工作区.current.undo(false);
        set当前菜单(null);
    };

    const 重做 = () => {
        if (!工作区.current) return;
        工作区.current.undo(true);
        set当前菜单(null);
    };

    const 复制 = () => {
        if (!工作区.current) return;
        const 选中 = 工作区.current.getSelected() as Blockly.BlockSvg | null;
        if (选中) {
            (Blockly.clipboard as any).copy([选中]);
            显示提示(工具.已复制);
        } else {
            显示提示(工具.未选中积木);
        }
        set当前菜单(null);
    };

    const 剪切 = () => {
        if (!工作区.current) return;
        const 选中 = 工作区.current.getSelected() as Blockly.BlockSvg | null;
        if (选中) {
            (Blockly.clipboard as any).copy([选中]);
            选中.dispose(true);
            显示提示(工具.已剪切);
        } else {
            显示提示(工具.未选中积木);
        }
        set当前菜单(null);
    };

    const 粘贴 = () => {
        if (!工作区.current) return;
        try {
            (Blockly.clipboard as any).paste();
            显示提示(工具.已粘贴);
        } catch (e) {
            显示提示(工具.粘贴失败);
        }
        set当前菜单(null);
    };

    const 删除选中 = () => {
        if (!工作区.current) return;
        const 选中 = 工作区.current.getSelected() as Blockly.BlockSvg | null;
        if (选中) {
            选中.dispose(true);
            显示提示(工具.已删除);
        } else {
            显示提示(工具.未选中积木);
        }
        set当前菜单(null);
    };

    const 全选 = () => {
        if (!工作区.current) return;
        const 所有块 = 工作区.current.getAllBlocks(false) as Blockly.BlockSvg[];
        工作区.current.setSelected?.(所有块[0] ?? null);
        显示提示(工具.已选中.replace('%1', String(所有块.length)));
        set当前菜单(null);
    };

    const 清空画布 = () => {
        if (!工作区.current) return;
        if (!confirm(工具.清空确认)) return;
        工作区.current.clear();
        set当前菜单(null);
        显示提示(工具.已清空);
    };

    // ========== 视图 ==========
    const 放大 = () => {
        if (!工作区.current) return;
        工作区.current.zoomCenter(1);
        set当前菜单(null);
    };

    const 缩小 = () => {
        if (!工作区.current) return;
        工作区.current.zoomCenter(-1);
        set当前菜单(null);
    };

    const 重置缩放 = () => {
        if (!工作区.current) return;
        工作区.current.setScale(0.9);
        set当前菜单(null);
    };

    const 折叠所有 = () => {
        if (!工作区.current) return;
        const 所有块 = 工作区.current.getAllBlocks(false);
        for (const b of 所有块) {
            // Blockly v11 没有 isCollapsible（v9 之前有），直接用 setCollapsed
            if (typeof (b as any).setCollapsed === 'function') (b as any).setCollapsed(true);
        }
        set当前菜单(null);
    };

    const 展开所有 = () => {
        if (!工作区.current) return;
        const 所有块 = 工作区.current.getAllBlocks(false);
        for (const b of 所有块) {
            if (typeof (b as any).setCollapsed === 'function') (b as any).setCollapsed(false);
        }
        set当前菜单(null);
    };

    const 整理积木 = () => {
        if (!工作区.current) return;
        工作区.current.cleanUp();
        set当前菜单(null);
        显示提示(工具.视图菜单.已整理);
    };

    // ========== 工具 ==========
    const 复制YAML = async () => {
        const yaml = 生成YAML();
        if (!yaml) {
            显示提示(工具.工具菜单.无YAML);
            set当前菜单(null);
            return;
        }
        await navigator.clipboard.writeText(yaml);
        显示提示(工具.工具菜单.已复制YAML);
        set当前菜单(null);
    };

    // ========== 帮助 ==========
    const 打开文档 = () => {
        window.open('https://github.com/ZiqianChen2005/ci-blocks#readme', '_blank');
        set当前菜单(null);
    };

    const 打开仓库 = () => {
        window.open('https://github.com/ZiqianChen2005/ci-blocks', '_blank');
        set当前菜单(null);
    };

    // ========== 快捷键 ==========
    useEffect(() => {
        const 处理 = (e: KeyboardEvent) => {
            const ctrl = e.ctrlKey || e.metaKey;

            // ========== 无修饰键 ==========
            if (!ctrl && !e.altKey) {
                // Esc 关菜单
                if (e.key === 'Escape') {
                    set当前菜单(null);
                    return;
                }

                // F1 显示快捷键（不要求在画布焦点上）
                if (e.key === 'F1') {
                    e.preventDefault();
                    set显示快捷键(true);
                    set当前菜单(null);
                    return;
                }

                // 输入框里不处理以下键
                if (是在输入中(e)) return;

                // Delete / Backspace 删除选中积木
                if (e.key === 'Delete' || e.key === 'Backspace') {
                    e.preventDefault();
                    删除选中();
                    return;
                }

                // 菜单快捷键 F / E / V / T / H
                const key = e.key.toLowerCase();
                if (key === 'f') {
                    e.preventDefault();
                    set当前菜单((v) => (v === '文件' ? null : '文件'));
                    return;
                }
                if (key === 'e') {
                    e.preventDefault();
                    set当前菜单((v) => (v === '编辑' ? null : '编辑'));
                    return;
                }
                if (key === 'v') {
                    e.preventDefault();
                    set当前菜单((v) => (v === '视图' ? null : '视图'));
                    return;
                }
                if (key === 't') {
                    e.preventDefault();
                    set当前菜单((v) => (v === '工具' ? null : '工具'));
                    return;
                }
                if (key === 'h') {
                    e.preventDefault();
                    set当前菜单((v) => (v === '帮助' ? null : '帮助'));
                    return;
                }
            }

            // ========== Ctrl/Cmd 组合 ==========
            if (!ctrl) return;

            // 全局：保存 / 打开 / 新建
            if (e.key === 's') {
                e.preventDefault();
                if (e.shiftKey) 另存为();
                else 保存();
                return;
            }
            if (e.key === 'o') { e.preventDefault(); 打开(); return; }
            if (e.key === 'n') { e.preventDefault(); 新建(); return; }

            // 视图缩放
            if (e.key === '=' || e.key === '+') { e.preventDefault(); 放大(); return; }
            if (e.key === '-' || e.key === '_') { e.preventDefault(); 缩小(); return; }
            if (e.key === '0') { e.preventDefault(); 重置缩放(); return; }

            // 其余（Ctrl+Z/Y/C/X/V）交给 Blockly 内置处理
        };
        window.addEventListener('keydown', 处理);
        return () => window.removeEventListener('keydown', 处理);
    }, [工作流名称, 语言]);

    return (
        <>
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '4px 22px',
                    background: 'var(--cib-topbar-bg)',
                    color: 'var(--cib-topbar-fg)',
                    borderBottom: '1px solid var(--cib-topbar-border)',
                    position: 'relative',
                    zIndex: 100,
                    fontSize: 18,
                }}
            >
                <a
                    href="https://github.com/ZiqianChen2005/ci-blocks"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        color: 'var(--cib-topbar-fg)',
                        textDecoration: 'none',
                        cursor: 'pointer',
                    }}
                >
                    <img
                        src="/favicon.svg"
                        alt="CI Blocks"
                        style={{ width: 40, height: 40, display: 'block' }}
                    />
                    <strong>{工具.品牌}</strong>
                </a>

                <div ref={菜单容器} style={{ display: 'flex', gap: 2 }}>
                    {/* 每个菜单按钮用 relative 定位包一层，下拉菜单以各自按钮为基准对齐 */}
                    <div style={{ position: 'relative' }}>
                    {/* 文件 */}
                    <菜单按钮
                        名={工具.文件}
                        快捷键="F"
                        开={当前菜单 === '文件'}
                        onClick={() => 切换菜单('文件')}
                    />
                    {当前菜单 === '文件' && (
                        <下拉菜单>
                            <菜单项 onClick={新建} 快捷键="Ctrl+N">{工具.新建}</菜单项>
                            <子菜单 名={工具.工具菜单.从模板新建}>
                                {模板列表.length === 0 ? (
                                    <菜单项 onClick={() => {}}>{工具.工具菜单.无模板}</菜单项>
                                ) : (
                                    模板列表.map((t) => (
                                        <菜单项 key={t.id} onClick={() => 从模板新建(t.文件, t.名称)}>
                                            {t.名称}
                                        </菜单项>
                                    ))
                                )}
                            </子菜单>
                            <菜单项 onClick={打开} 快捷键="Ctrl+O">{工具.打开}</菜单项>
                            <分隔线 />
                            <菜单项 onClick={保存} 快捷键="Ctrl+S">{工具.保存}</菜单项>
                            <菜单项 onClick={另存为} 快捷键="Ctrl+Shift+S">{工具.另存为}</菜单项>
                            <分隔线 />
                            <子菜单 名={工具.导出为}>
                                <菜单项 onClick={() => 导出为('github')}>{工具.导出GitHubYAML}</菜单项>
                                <菜单项 onClick={() => 导出为('gitlab')}>{工具.导出GitLabYAML}</菜单项>
                                <菜单项 onClick={() => 导出为('gitee')}>{工具.导出GiteeYAML}</菜单项>
                                <菜单项 onClick={() => 导出为('circleci')}>{工具.导出CircleCI}</菜单项>
                                <菜单项 onClick={() => 导出为('jenkins')}>{工具.导出Jenkinsfile}</菜单项>
                                <菜单项 onClick={() => 导出为('generic')}>{工具.导出通用YAML}</菜单项>
                            </子菜单>
                            <分隔线 />
                            <菜单项 onClick={导出积木JSON}>{工具.导出积木JSON}</菜单项>
                            <分隔线 />
                            <菜单项 onClick={() => { set显示YAML导入(true); set当前菜单(null); }}>
                                {语言包.同步.菜单项}
                            </菜单项>
                        </下拉菜单>
                    )}
                    </div>

                    {/* 编辑 */}
                    <div style={{ position: 'relative' }}>
                    <菜单按钮
                        名={工具.编辑}
                        快捷键="E"
                        开={当前菜单 === '编辑'}
                        onClick={() => 切换菜单('编辑')}
                    />
                    {当前菜单 === '编辑' && (
                        <下拉菜单>
                            <菜单项 onClick={撤销} 快捷键="Ctrl+Z">{工具.撤销}</菜单项>
                            <菜单项 onClick={重做} 快捷键="Ctrl+Y">{工具.重做}</菜单项>
                            <分隔线 />
                            <菜单项 onClick={复制} 快捷键="Ctrl+C">{工具.复制}</菜单项>
                            <菜单项 onClick={剪切} 快捷键="Ctrl+X">{工具.剪切}</菜单项>
                            <菜单项 onClick={粘贴} 快捷键="Ctrl+V">{工具.粘贴}</菜单项>
                            <分隔线 />
                            <菜单项 onClick={删除选中} 快捷键="Delete">{工具.删除}</菜单项>
                            <菜单项 onClick={全选} 快捷键="Ctrl+A">{工具.全选}</菜单项>
                            <分隔线 />
                            <菜单项 onClick={清空画布}>{工具.清空画布}</菜单项>
                        </下拉菜单>
                    )}
                    </div>

                    {/* 视图 */}
                    <div style={{ position: 'relative' }}>
                    <菜单按钮
                        名={工具.视图}
                        快捷键="V"
                        开={当前菜单 === '视图'}
                        onClick={() => 切换菜单('视图')}
                    />
                    {当前菜单 === '视图' && (
                        <下拉菜单>
                            <菜单项 onClick={放大} 快捷键="Ctrl+=">{工具.视图菜单.放大}</菜单项>
                            <菜单项 onClick={缩小} 快捷键="Ctrl+-">{工具.视图菜单.缩小}</菜单项>
                            <菜单项 onClick={重置缩放} 快捷键="Ctrl+0">{工具.视图菜单.重置缩放}</菜单项>
                            <分隔线 />
                            <菜单项 onClick={折叠所有}>{工具.视图菜单.折叠所有}</菜单项>
                            <菜单项 onClick={展开所有}>{工具.视图菜单.展开所有}</菜单项>
                            <菜单项 onClick={整理积木}>{工具.视图菜单.整理积木}</菜单项>
                            <分隔线 />
                            <菜单项 onClick={() => { set显示外观(true); set当前菜单(null); }}>
                                {语言包.外观.菜单项}
                            </菜单项>
                        </下拉菜单>
                    )}
                    </div>

                    {/* 工具 */}
                    <div style={{ position: 'relative' }}>
                    <菜单按钮
                        名={工具.工具}
                        快捷键="T"
                        开={当前菜单 === '工具'}
                        onClick={() => 切换菜单('工具')}
                    />
                    {当前菜单 === '工具' && (
                        <下拉菜单>
                            <菜单项 onClick={() => { set显示加载外部积木(true); set当前菜单(null); }}>
                                {工具.工具菜单.加载外部积木}
                            </菜单项>
                            <分隔线 />
                            <菜单项 onClick={复制YAML}>{工具.工具菜单.复制YAML}</菜单项>
                        </下拉菜单>
                    )}
                    </div>

                    {/* 帮助 */}
                    <div style={{ position: 'relative' }}>
                    <菜单按钮
                        名={工具.帮助}
                        快捷键="H"
                        开={当前菜单 === '帮助'}
                        onClick={() => 切换菜单('帮助')}
                    />
                    {当前菜单 === '帮助' && (
                        <下拉菜单>
                            <菜单项 onClick={打开文档}>{工具.帮助菜单.文档}</菜单项>
                            <菜单项
                                onClick={() => { set显示快捷键(true); set当前菜单(null); }}
                                快捷键="F1"
                            >
                                {工具.帮助菜单.快捷键}
                            </菜单项>
                            <菜单项 onClick={() => { set显示更新公告(true); set当前菜单(null); }}>
                                {工具.帮助菜单.更新公告}
                            </菜单项>
                            <分隔线 />
                            <菜单项 onClick={() => { set显示关于(true); set当前菜单(null); }}>
                                {工具.帮助菜单.关于}
                            </菜单项>
                            <菜单项 onClick={打开仓库}>{工具.帮助菜单.GitHub仓库}</菜单项>
                        </下拉菜单>
                    )}
                    </div>
                </div>

                <div style={{ flex: 1 }} />

                <input
                    value={工作流名称}
                    onChange={(e) => 设置工作流名称(e.target.value)}
                    placeholder={工具.工作流名称占位}
                    style={{
                        padding: '4px 8px',
                        border: '1px solid var(--cib-topbar-btn-border)',
                        borderRadius: 4,
                        background: 'var(--cib-topbar-input-bg)',
                        color: 'var(--cib-topbar-fg)',
                        width: 200,
                    }}
                />

                {提示 && <span style={{ fontSize: 12, color: 'var(--cib-success)' }}>{提示}</span>}

                <label style={{ fontSize: 13, fontWeight: 'bold' }}>
                    {语言包.预览栏.平台标签}
                    <select
                        aria-label="CI 平台"
                        value={平台}
                        onChange={(e) => 设置平台(e.target.value as 平台类型)}
                        style={{ marginLeft: 6, padding: '2px 6px' }}
                    >
                        <option value="github">{语言包.预览栏.平台GitHub}</option>
                        <option value="gitlab">{语言包.预览栏.平台GitLab}</option>
                        <option value="gitee">{语言包.预览栏.平台Gitee}</option>
                        <option value="circleci">{语言包.预览栏.平台CircleCI}</option>
                    </select>
                </label>

                <label style={{ fontSize: 13, fontWeight: 'bold' }}>
                    {工具.语言}
                    <select
                        value={语言}
                        onChange={(e) => 设置语言(e.target.value as 语言)}
                        style={{ marginLeft: 6, padding: '2px 6px' }}
                    >
                        <option value="zh-CN">简体中文</option>
                        <option value="zh-HK">繁體中文（香港）</option>
                        <option value="zh-MO">繁體中文（澳門）</option>
                        <option value="zh-TW">繁體中文（台灣）</option>
                        <option value="en-US">English (US)</option>
                        <option value="en-GB">English (UK)</option>
                        <option value="ja-JP">日本語</option>
                        <option value="ko-KR">한국어</option>
                        <option value="fr-FR">Français</option>
                        <option value="de-DE">Deutsch</option>
                        <option value="it-IT">Italiano</option>
                        <option value="es-ES">Español</option>
                        <option value="pt-PT">Português (Portugal)</option>
                        <option value="pt-BR">Português (Brasil)</option>
                        <option value="ar-SA">العربية</option>
                    </select>
                </label>

                <input
                    ref={文件输入}
                    type="file"
                    accept=".cib,application/json"
                    style={{ display: 'none' }}
                    onChange={选择文件}
                />
            </div>

            {/* 弹窗：加载外部积木 —— UI 面板 */}
            {显示加载外部积木 && (
                <弹窗
                    标题={工具.工具菜单.外部积木管理}
                    onClose={() => set显示加载外部积木(false)}
                    width={640}
                >
                    <外部积木面板 on完成={() => set显示加载外部积木(false)} />
                </弹窗>
            )}

            {/* 弹窗：关于 */}
            {显示关于 && (
                <弹窗 标题={工具.帮助菜单.关于标题} onClose={() => set显示关于(false)}>
                    <div
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            textAlign: 'center',
                            lineHeight: 1.5,
                            gap: 0,
                        }}
                    >
                        {/* CIB logo */}
                        <img
                            src="/favicon.svg"
                            alt={语言包.品牌.slogan}
                            style={{ width: 72, height: 72 }}
                        />
                        <img
                            src="/CI-Blocks%20Logo.svg"
                            alt="CI Blocks"
                            style={{ width: 300, height: 'auto', marginBottom: 16 }}
                        />
                        <div style={{ color: 'var(--cib-panel-muted)' }}>{工具.帮助菜单.关于描述}</div>

                        {/* 分隔线 */}
                        <div style={{ height: 1, background: 'var(--cib-divider)', width: '60%', margin: '8px 0' }} />

                        {/* 出品方 logo */}
                        <img
                            src="/”千里科技“logo.svg"
                            alt={语言包.品牌.名称}
                            style={{ width: 120, height: 'auto' }}
                        />
                        <div style={{ color: 'var(--cib-panel-muted)', fontSize: 13 }}>{语言包.品牌.出品}</div>
                        <div style={{ color: 'var(--cib-panel-muted)', fontSize: 11 }}>{语言包.品牌.slogan}</div>
                        <div style={{ marginTop: 8, color: 'var(--cib-panel-muted)', fontSize: 13 }}>
                            {工具.帮助菜单.版本}：{__CIB_VERSION__}
                        </div>
                    </div>
                </弹窗>
            )}

            {/* 弹窗：从 YAML 导入（双向同步） */}
            {显示YAML导入 && (
                <YAML导入面板
                    工作区={工作区}
                    导入消息={显示提示}
                    onClose={() => set显示YAML导入(false)}
                />
            )}

            {/* 弹窗：快捷键 */}
            {显示快捷键 && (
                <弹窗 标题={工具.帮助菜单.快捷键标题} onClose={() => set显示快捷键(false)}>
                    <div style={{ fontSize: 13 }}>
                        {快捷键分组.map(({ 标题, 项 }) => (
                            <div key={标题} style={{ marginBottom: 14 }}>
                                <div
                                    style={{
                                        fontWeight: 'bold',
                                        color: 'var(--cib-accent)',
                                        borderBottom: '1px solid var(--cib-divider)',
                                        paddingBottom: 4,
                                        marginBottom: 6,
                                    }}
                                >
                                    {标题}
                                </div>
                                {项.map(([按键, 说明]) => (
                                    <div
                                        key={按键}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 12,
                                            lineHeight: 2,
                                        }}
                                    >
                                        <kbd style={快捷键样式}>{按键}</kbd>
                                        <span>{说明}</span>
                                    </div>
                                ))}
                            </div>
                        ))}
                    </div>
                </弹窗>
            )}

            {/* 弹窗：外观设置 */}
            {显示外观 && <外观面板 onClose={() => set显示外观(false)} />}

            {/* 弹窗：更新公告 */}
            {显示更新公告 && (
                <弹窗 标题={工具.帮助菜单.更新公告标题} onClose={() => set显示更新公告(false)} width={520}>
                    <div style={{ fontSize: 13, color: 'var(--cib-panel-fg)' }}>
                        {更新公告列表.length === 0 && (
                            <div style={{ color: 'var(--cib-panel-muted)' }}>{工具.帮助菜单.更新公告暂无}</div>
                        )}
                        {更新公告列表.map((条) => {
                            const 是最新 = 条.版本 === 更新公告列表[0].版本;
                            const 分区: [string, string[]][] = [
                                [工具.帮助菜单.更新公告新增, 条.新增],
                                [工具.帮助菜单.更新公告修复, 条.修复],
                                [工具.帮助菜单.更新公告改进, 条.改进],
                            ];
                            return (
                                <div
                                    key={条.版本}
                                    style={{
                                        marginBottom: 18,
                                        paddingBottom: 14,
                                        borderBottom: '1px solid var(--cib-divider)',
                                    }}
                                >
                                    <div
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 8,
                                            marginBottom: 8,
                                        }}
                                    >
                                        <strong style={{ fontSize: 15 }}>v{条.版本}</strong>
                                        {是最新 && (
                                            <span
                                                style={{
                                                    fontSize: 11,
                                                    color: 'var(--cib-accent-fg)',
                                                    background: 'var(--cib-accent)',
                                                    borderRadius: 10,
                                                    padding: '1px 8px',
                                                }}
                                            >
                                                {工具.帮助菜单.更新公告最新}
                                            </span>
                                        )}
                                        <span style={{ color: 'var(--cib-panel-muted)', fontSize: 12 }}>{条.日期}</span>
                                    </div>
                                    {分区.map(([标签, 条目]) =>
                                        条目.length === 0 ? null : (
                                            <div key={标签} style={{ marginBottom: 6 }}>
                                                <div style={{ color: 'var(--cib-panel-muted)', fontWeight: 'bold' }}>
                                                    {标签}
                                                </div>
                                                <ul style={{ margin: '2px 0 0', paddingLeft: 20 }}>
                                                    {条目.map((项) => (
                                                        <li key={项} style={{ lineHeight: 1.7 }}>{项}</li>
                                                    ))}
                                                </ul>
                                            </div>
                                        ),
                                    )}
                                </div>
                            );
                        })}
                        <div style={{ color: 'var(--cib-panel-muted)', fontSize: 12 }}>
                            {工具.帮助菜单.版本}：{__CIB_VERSION__}
                        </div>
                    </div>
                </弹窗>
            )}
        </>
    );
}

// ========== 子组件 ==========
function 菜单按钮({
                      名,
                      开,
                      onClick,
                      快捷键,
                  }: {
    名: string;
    开: boolean;
    onClick: () => void;
    快捷键?: string;
}) {
    return (
        <button
            onClick={onClick}
            style={{
                padding: '4px 8px',
                background: 开 ? 'var(--cib-accent-soft)' : 'transparent',
                border: '1px solid var(--cib-topbar-btn-border)',
                color: 'var(--cib-topbar-fg)',
                borderRadius: 4,
                cursor: 'pointer',
                fontSize: '15px',
                fontWeight: 'bold',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 3,
            }}
        >
            <span>{名}</span>
            {快捷键 && (
                <span
                    style={{
                        fontSize: 10,
                        color: 'var(--cib-topbar-fg)',
                        fontWeight: 'normal',
                        border: '2px solid var(--cib-topbar-btn-border)',
                        borderRadius: 4,
                        padding: '0 4px',
                        lineHeight: 1.4,
                    }}
                >
                    {快捷键}
                </span>
            )}
        </button>
    );
}

function 下拉菜单({ children }: { children: React.ReactNode }) {
    // 外层是与按钮对齐的零尺寸基准点，内层才是真正的菜单；这样菜单的
    // marginTop 不会反过来把基准点一起推下来。
    return (
        <div style={{ position: 'absolute', top: '100%', left: 0 }}>
        <div
            style={{
                marginTop: 4,
                background: 'var(--cib-panel-bg)',
                color: 'var(--cib-panel-fg)',
                border: '1px solid var(--cib-panel-border)',
                borderRadius: 4,
                boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
                minWidth: 260,
                zIndex: 200,
                padding: '4px 0',
            }}
        >
            {children}
        </div>
        </div>
    );
}

function 菜单项({
                    children,
                    onClick,
                    快捷键,
                }: {
    children: React.ReactNode;
    onClick: () => void;
    快捷键?: string;
}) {
    return (
        <div
            onClick={onClick}
            style={{
                padding: '8px 14px',
                cursor: 'pointer',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: 13,
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--cib-panel-hover)')}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--cib-panel-bg)')}
        >
            <span>{children}</span>
            {快捷键 && (
                <span style={{ color: 'var(--cib-panel-muted)', fontSize: 12, marginLeft: 16 }}>
                    {快捷键}
                </span>
            )}
        </div>
    );
}

function 分隔线() {
    return <div style={{ height: 1, background: 'var(--cib-divider)', margin: '4px 0' }} />;
}

function 子菜单({ 名, children }: { 名: string; children: React.ReactNode }) {
    const [悬停, set悬停] = useState(false);
    return (
        <div
            style={{ position: 'relative' }}
            onMouseEnter={() => set悬停(true)}
            onMouseLeave={() => set悬停(false)}
        >
            <div
                style={{
                    padding: '8px 14px',
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: 13,
                    background: 悬停 ? 'var(--cib-panel-hover)' : 'var(--cib-panel-bg)',
                }}
            >
                <span>{名}</span>
                <span style={{ color: 'var(--cib-panel-muted)' }}>▶</span>
            </div>
            {悬停 && (
                <div
                    style={{
                        position: 'absolute',
                        top: 0,
                        left: '100%',
                        marginLeft: 2,
                        background: 'var(--cib-panel-bg)',
                        border: '1px solid var(--cib-panel-border)',
                        borderRadius: 4,
                        boxShadow: '0 2px 8px rgba(0,0,0,0.18)',
                        minWidth: 260,
                        padding: '4px 0',
                        zIndex: 300,
                    }}
                >
                    {children}
                </div>
            )}
        </div>
    );
}

function 弹窗({
                  标题,
                  children,
                  onClose,
                  width,
              }: {
    标题: string;
    children: React.ReactNode;
    onClose: () => void;
    width?: number;
}) {
    return (
        <div
            style={{
                position: 'fixed',
                inset: 0,
                background: 'var(--cib-overlay-bg)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 1000,
            }}
            onClick={onClose}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-label={标题}
                style={{
                    background: 'var(--cib-panel-bg)',
                    color: 'var(--cib-panel-fg)',
                    borderRadius: 8,
                    padding: 24,
                    minWidth: width ?? 400,
                    maxWidth: width ?? 600,
                    maxHeight: '80vh',
                    overflow: 'auto',
                }}
                onClick={(e) => e.stopPropagation()}
            >
                <div
                    style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        marginBottom: 16,
                    }}
                >
                    <strong style={{ fontSize: 16 }}>{标题}</strong>
                    <button
                        onClick={onClose}
                        style={{
                            border: 'none',
                            background: 'transparent',
                            fontSize: 20,
                            cursor: 'pointer',
                            color: 'var(--cib-panel-muted)',
                        }}
                    >
                        ×
                    </button>
                </div>
                {children}
            </div>
        </div>
    );
}