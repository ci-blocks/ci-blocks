import { use外观 } from '../store/外观状态';
import { use语言 } from '../store/语言状态';
import type { 主题模式 } from '../外观/主题';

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

const 模式列表: { 值: 主题模式; 键: '浅色' | '深色' | '跟随系统' }[] = [
    { 值: '浅色', 键: '浅色' },
    { 值: '深色', 键: '深色' },
    { 值: '跟随系统', 键: '跟随系统' },
];

export function 外观面板({ onClose }: Props) {
    const 语言包 = use语言((s) => s.语言包);
    const 文 = 语言包.外观;
    const 模式 = use外观((s) => s.模式);
    const 自定义 = use外观((s) => s.自定义);
    const 设置模式 = use外观((s) => s.设置模式);
    const 设置自定义 = use外观((s) => s.设置自定义);
    const 恢复默认 = use外观((s) => s.恢复默认);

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
                style={{
                    background: 'var(--cib-panel-bg)',
                    color: 'var(--cib-panel-fg)',
                    borderRadius: 8,
                    padding: 24,
                    width: 460,
                    maxWidth: '92vw',
                    boxShadow: '0 8px 32px rgba(0,0,0,0.28)',
                }}
                onClick={(e) => e.stopPropagation()}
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

                {/* 主题模式 */}
                <div style={{ marginBottom: 20 }}>
                    <div style={{ fontSize: 13, fontWeight: 'bold', marginBottom: 8 }}>{文.主题模式}</div>
                    <div style={{ display: 'flex', gap: 8 }}>
                        {模式列表.map((项) => {
                            const 选中 = 模式 === 项.值;
                            return (
                                <button
                                    key={项.值}
                                    onClick={() => 设置模式(项.值)}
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
                                    {文[项.键]}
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

                {/* 强调色 */}
                <div style={{ marginBottom: 20 }}>
                    <div style={{ fontSize: 13, fontWeight: 'bold', marginBottom: 8 }}>{文.强调色}</div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                        {预设强调色.map((色) => (
                            <button
                                key={色}
                                title={色}
                                aria-label={色}
                                onClick={() => 设置自定义({ 强调色: 色 })}
                                style={{
                                    width: 30,
                                    height: 30,
                                    borderRadius: '50%',
                                    cursor: 'pointer',
                                    background: 色,
                                    border:
                                        自定义.强调色.toLowerCase() === 色.toLowerCase()
                                            ? '3px solid var(--cib-panel-fg)'
                                            : '2px solid var(--cib-panel-border)',
                                }}
                            />
                        ))}
                        <input
                            type="color"
                            value={自定义.强调色}
                            onChange={(e) => 设置自定义({ 强调色: e.target.value })}
                            title={文.自定义颜色}
                            style={{
                                width: 34,
                                height: 30,
                                padding: 0,
                                border: '1px solid var(--cib-panel-border)',
                                borderRadius: 6,
                                background: 'var(--cib-input-bg)',
                                cursor: 'pointer',
                            }}
                        />
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--cib-panel-muted)', marginTop: 6 }}>{文.强调色说明}</div>
                </div>

                {/* 画布背景 */}
                <div style={{ marginBottom: 20 }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
                        <input
                            type="checkbox"
                            checked={自定义.自定义画布背景}
                            onChange={(e) => 设置自定义({ 自定义画布背景: e.target.checked })}
                        />
                        {文.自定义画布背景}
                    </label>
                    {自定义.自定义画布背景 && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
                            <input
                                type="color"
                                value={自定义.画布背景}
                                onChange={(e) => 设置自定义({ 画布背景: e.target.value })}
                                style={{
                                    width: 34,
                                    height: 30,
                                    padding: 0,
                                    border: '1px solid var(--cib-panel-border)',
                                    borderRadius: 6,
                                    background: 'var(--cib-input-bg)',
                                    cursor: 'pointer',
                                }}
                            />
                            <span style={{ fontSize: 12, color: 'var(--cib-panel-muted)' }}>{自定义.画布背景}</span>
                        </div>
                    )}
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button
                        onClick={恢复默认}
                        style={{
                            padding: '6px 14px',
                            fontSize: 13,
                            borderRadius: 4,
                            cursor: 'pointer',
                            border: '1px solid var(--cib-panel-border)',
                            background: 'var(--cib-panel-bg)',
                            color: 'var(--cib-panel-fg)',
                        }}
                    >
                        {文.恢复默认}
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
