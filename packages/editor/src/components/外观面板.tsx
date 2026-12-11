import { useState } from 'react';
import { use外观 } from '../store/外观状态';
import { use语言 } from '../store/语言状态';
import { 颜色分组顺序, 取分组颜色, 是合法颜色, type 主题模式 } from '../外观/主题';

interface Props {
    onClose: () => void;
}

/** 预设强调色，覆盖常见审美 */
const 预设强调色 = [
    '#425466', // 石板蓝（默认）
    '#2F80ED', // 亮蓝
    '#27AE60', // 绿
    '#8E44AD', // 紫
    '#D35400', // 橙
    '#C0392B', // 红
    '#16A085', // 青
    '#E91E63', // 粉
];

const 模式列表: 主题模式[] = ['浅色', '深色', '跟随系统'];

export function 外观面板({ onClose }: Props) {
    const 语言包 = use语言((s) => s.语言包);
    const 文 = 语言包.外观;

    const 模式 = use外观((s) => s.模式);
    const 自定义 = use外观((s) => s.自定义);
    const 当前配色 = use外观((s) => s.当前配色);
    const 设置模式 = use外观((s) => s.设置模式);
    const 设置颜色 = use外观((s) => s.设置颜色);
    const 清除颜色 = use外观((s) => s.清除颜色);
    const 清除全部覆盖 = use外观((s) => s.清除全部覆盖);
    const 恢复默认 = use外观((s) => s.恢复默认);

    const [展开颜色, set展开颜色] = useState(false);

    const 覆盖 = 自定义.颜色覆盖 ?? {};
    const 修改数 = Object.keys(覆盖).length;

    const 分组名 = (分组: (typeof 颜色分组顺序)[number]) => {
        const 表: Record<string, string> = {
            顶栏: 文.组顶栏,
            画布与积木栏: 文.组画布,
            代码预览: 文.组预览,
            面板与弹窗: 文.组面板,
            状态与强调: 文.组状态,
        };
        return 表[分组] ?? 分组;
    };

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
                aria-label={文.标题}
                data-slot="dialog"
                onClick={(e) => e.stopPropagation()}
                style={{
                    background: 'var(--cib-panel-bg)',
                    color: 'var(--cib-panel-fg)',
                    borderRadius: 8,
                    padding: 24,
                    width: 620,
                    maxWidth: '94vw',
                    maxHeight: '88vh',
                    overflow: 'auto',
                    boxShadow: '0 8px 32px rgba(0,0,0,0.28)',
                }}
            >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                    <strong style={{ fontSize: 16 }}>{文.标题}</strong>
                    <button
                        onClick={onClose}
                        aria-label="close"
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

                {/* ============ 主题模式 ============ */}
                <div style={{ marginBottom: 20 }}>
                    <div style={{ fontSize: 13, fontWeight: 'bold', marginBottom: 8 }}>{文.主题模式}</div>
                    <div style={{ display: 'flex', gap: 8 }}>
                        {模式列表.map((项) => {
                            const 选中 = 模式 === 项;
                            const 名: Record<主题模式, string> = {
                                浅色: 文.浅色,
                                深色: 文.深色,
                                跟随系统: 文.跟随系统,
                            };
                            return (
                                <button
                                    key={项}
                                    onClick={() => 设置模式(项)}
                                    style={{
                                        flex: 1,
                                        padding: '10px 8px',
                                        fontSize: 13,
                                        cursor: 'pointer',
                                        borderRadius: 6,
                                        border: `1px solid ${选中 ? 'var(--cib-accent)' : 'var(--cib-panel-border)'}`,
                                        background: 选中 ? 'var(--cib-accent)' : 'var(--cib-panel-bg)',
                                        color: 选中 ? 'var(--cib-accent-fg)' : 'var(--cib-panel-fg)',
                                    }}
                                >
                                    {名[项]}
                                </button>
                            );
                        })}
                    </div>
                    {模式 === '跟随系统' && (
                        <div style={{ fontSize: 12, color: 'var(--cib-panel-muted)', marginTop: 6 }}>
                            {文.跟随系统说明}
                        </div>
                    )}
                </div>

                {/* ============ 强调色快捷入口 ============ */}
                <div style={{ marginBottom: 20 }}>
                    <div style={{ fontSize: 13, fontWeight: 'bold', marginBottom: 8 }}>{文.强调色}</div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                        {预设强调色.map((色) => (
                            <button
                                key={色}
                                title={色}
                                aria-label={色}
                                onClick={() => 设置颜色('accent', 色)}
                                style={{
                                    width: 30,
                                    height: 30,
                                    borderRadius: '50%',
                                    cursor: 'pointer',
                                    background: 色,
                                    border:
                                        (当前配色['accent'] ?? '').toLowerCase() === 色.toLowerCase()
                                            ? '3px solid var(--cib-panel-fg)'
                                            : '2px solid var(--cib-panel-border)',
                                }}
                            />
                        ))}
                        <取色输入
                           值={当前配色['accent'] ?? '#425466'}
                           标题={文.自定义颜色}
                            onChange={(v) => 设置颜色('accent', v)}
                        />
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--cib-panel-muted)', marginTop: 6 }}>{文.强调色说明}</div>
                </div>

                {/* ============ 全部颜色参数 ============ */}
                <div style={{ marginBottom: 16 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <button
                            onClick={() => set展开颜色((v) => !v)}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 6,
                                border: 'none',
                                background: 'transparent',
                                color: 'var(--cib-panel-fg)',
                                fontSize: 13,
                                fontWeight: 'bold',
                                cursor: 'pointer',
                                padding: 0,
                            }}
                        >
                            <span>{展开颜色 ? '▾' : '▸'}</span>
                            {文.颜色参数}
                            {修改数 > 0 && (
                                <span
                                    style={{
                                        fontSize: 11,
                                        fontWeight: 'normal',
                                        background: 'var(--cib-accent)',
                                        color: 'var(--cib-accent-fg)',
                                        borderRadius: 10,
                                        padding: '1px 8px',
                                    }}
                                >
                                    {修改数}
                                </span>
                            )}
                        </button>
                        {修改数 > 0 && (
                            <button
                                onClick={清除全部覆盖}
                                style={次级按钮}
                            >
                                {文.恢复全部颜色}
                            </button>
                        )}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--cib-panel-muted)', marginTop: 6 }}>{文.颜色说明}</div>

                    {展开颜色 && (
                        <div style={{ marginTop: 12 }}>
                            {颜色分组顺序.map((分组) => (
                                <div key={分组} style={{ marginBottom: 14 }}>
                                    <div
                                        style={{
                                            fontSize: 12,
                                            fontWeight: 'bold',
                                            color: 'var(--cib-panel-muted)',
                                            borderBottom: '1px solid var(--cib-divider)',
                                            paddingBottom: 4,
                                            marginBottom: 8,
                                        }}
                                    >
                                        {分组名(分组)}
                                    </div>
                                    <div
                                        style={{
                                            display: 'grid',
                                            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                                            gap: 6,
                                        }}
                                    >
                                        {取分组颜色(分组).map((参数) => {
                                            const 已被覆盖 = 覆盖[参数.id] !== undefined;
                                            const 当前值 = 当前配色[参数.id] ?? '';
                                            const 显示名 = 文.颜色[参数.id] ?? 参数.名称;
                                            return (
                                                <div
                                                    key={参数.id}
                                                    style={{
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: 8,
                                                        padding: '4px 6px',
                                                        borderRadius: 4,
                                                        background: 已被覆盖 ? 'var(--cib-accent-soft)' : 'transparent',
                                                    }}
                                                >
                                                    <取色输入
                                                        值={当前值}
                                                        标题={显示名}
                                                        onChange={(v) => 设置颜色(参数.id, v)}
                                                    />
                                                    <span
                                                        style={{
                                                            fontSize: 12.5,
                                                            flex: 1,
                                                            overflow: 'hidden',
                                                            textOverflow: 'ellipsis',
                                                            whiteSpace: 'nowrap',
                                                        }}
                                                        title={`${显示名}：${当前值}`}
                                                    >
                                                        {显示名}
                                                    </span>
                                                    {已被覆盖 && (
                                                        <button
                                                            onClick={() => 清除颜色(参数.id)}
                                                            title={文.恢复此项}
                                                            style={{
                                                                border: 'none',
                                                                background: 'transparent',
                                                                color: 'var(--cib-panel-muted)',
                                                                cursor: 'pointer',
                                                                fontSize: 11,
                                                                padding: 0,
                                                            }}
                                                        >
                                                            {文.已修改}
                                                        </button>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button onClick={恢复默认} style={次级按钮}>
                        {文.撤销所有自定义}
                    </button>
                    <button
                        onClick={onClose}
                        style={{
                            padding: '6px 14px',
                            fontSize: 13,
                            borderRadius: 4,
                            cursor: 'pointer',
                            border: '1px solid var(--cib-accent)',
                            background: 'var(--cib-accent)',
                            color: 'var(--cib-accent-fg)',
                        }}
                    >
                        {文.完成}
                    </button>
                </div>
            </div>
        </div>
    );
}

const 次级按钮: React.CSSProperties = {
    padding: '6px 14px',
    fontSize: 13,
    borderRadius: 4,
    cursor: 'pointer',
    border: '1px solid var(--cib-panel-border)',
    background: 'var(--cib-panel-bg)',
    color: 'var(--cib-panel-fg)',
};

/**
 * 颜色输入：原生取色器 + 可手输 rgba(#aabbccdd、rgba(...)) 的文本框。
 * 某些颜色（网格线、遮罩层）需要透明度，取色器给不了，所以保留文本输入。
 */
function 取色输入({
    值,
    标题,
    onChange,
}: {
    值: string;
    标题: string;
    onChange: (v: string) => void;
}) {
    const [草稿, set草稿] = useState<string | null>(null);
    const 当前 = 草稿 ?? 值;

    // 取色器只接受 #rrggbb，遇到 rgba/8 位 hex 时转成近似值
    const 取色器值 = 转六位Hex(值);

    return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <input
                type="color"
                aria-label={标题}
                value={取色器值}
                onChange={(e) => {
                    set草稿(null);
                    onChange(e.target.value);
                }}
                style={{
                    width: 26,
                    height: 26,
                    padding: 0,
                    border: '1px solid var(--cib-panel-border)',
                    borderRadius: 4,
                    background: 'var(--cib-input-bg)',
                    cursor: 'pointer',
                    flex: 'none',
                }}
            />
            <input
                aria-label={`${标题} 值`}
                value={当前}
                onChange={(e) => set草稿(e.target.value)}
                onBlur={() => {
                    if (草稿 !== null) {
                        if (是合法颜色(草稿)) onChange(草稿.trim());
                        set草稿(null);
                    }
                }}
                onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                }}
                spellCheck={false}
                style={{
                    width: 92,
                    fontSize: 11,
                    fontFamily: 'Consolas, "Courier New", monospace',
                    padding: '2px 4px',
                    border: `1px solid ${
                        草稿 !== null && !是合法颜色(草稿) ? 'var(--cib-error)' : 'var(--cib-input-border)'
                    }`,
                    borderRadius: 3,
                    background: 'var(--cib-input-bg)',
                    color: 'var(--cib-input-fg)',
                }}
            />
        </span>
    );
}

/** 把任意颜色写法转成 #rrggbb，用于原生取色器 */
function 转六位Hex(值: string): string {
    const s = (值 ?? '').trim();
    const hex = s.match(/^#([0-9a-fA-F]{6})$/);
    if (hex) return `#${hex[1].toLowerCase()}`;
    const hex8 = s.match(/^#([0-9a-fA-F]{6})[0-9a-fA-F]{2}$/);
    if (hex8) return `#${hex8[1].toLowerCase()}`;
    const hex3 = s.match(/^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/);
    if (hex3) return `#${hex3[1]}${hex3[1]}${hex3[2]}${hex3[2]}${hex3[3]}${hex3[3]}`.toLowerCase();
    const rgb = s.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/);
    if (rgb) {
        const 补 = (n: string) => Number(n).toString(16).padStart(2, '0');
        return `#${补(rgb[1])}${补(rgb[2])}${补(rgb[3])}`;
    }
    return '#000000';
}
