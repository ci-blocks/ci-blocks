import { useRef, useState } from 'react';
import { use语言 } from '../store/语言状态';
import { use编辑器 } from '../store/编辑器状态';
import {
    YAML转积木图纸,
    图纸转JSON,
    报告摘要,
    type 同步结果,
} from '../cib/双向同步';
import type * as Blockly from 'blockly';

interface Props {
    工作区: React.MutableRefObject<Blockly.WorkspaceSvg | null>;
    导入消息: (消息: string) => void;
    onClose: () => void;
}

/**
 * 「从 YAML 导入」面板：
 *   YAML →（解析）→ IR →（还原）→ 积木图纸 →（预览确认）→ 画布
 * 导入前必须先看到预览与往返核对结果，避免一键覆盖掉用户当前的画布。
 */
export function YAML导入面板({ 工作区, onClose, 导入消息 }: Props) {
    const 语言包 = use语言((s) => s.语言包);
    const 文 = 语言包.同步;
    const 请求载入图纸 = use编辑器((s) => s.请求载入图纸);

    const [源, set源] = useState('');
    const [结果, set结果] = useState<同步结果 | null>(null);
    const [错误, set错误] = useState('');
    const [导入错误, set导入错误] = useState('');
    const [忙碌, set忙碌] = useState(false);
    const 文件输入 = useRef<HTMLInputElement>(null);

    const 转换 = () => {
        set错误('');
        set导入错误('');
        if (!源.trim()) {
            set错误(文.输入为空);
            return;
        }
        set忙碌(true);
        try {
            set结果(YAML转积木图纸(源));
        } catch (e) {
            set结果(null);
            set错误(`${文.解析失败}：${(e as Error).message}`);
        } finally {
            set忙碌(false);
        }
    };

    const 选择文件 = async (文件: File | undefined) => {
        if (!文件) return;
        const 文本 = await 文件.text();
        set源(文本);
        set结果(null);
        set错误('');
        set导入错误('');
    };

    const 导入 = () => {
        if (!结果) return;
        if (!confirm(文.导入确认)) return;
        // 交给画布组件重建工作区：直接往现有工作区塞积木会被画布的重建逻辑覆盖掉
        请求载入图纸(结果.图纸);
        导入消息(文.已导入);
        onClose();
    };

    const 导出JSON = () => {
        if (!结果) return;
        const 内容 = 图纸转JSON(结果.图纸);
        const blob = new Blob([内容], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${结果.报告.名称 || 'workflow'}.blocks.json`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const 摘要行 = 结果 ? 报告摘要(结果.报告, 语言包) : [];
    const 错误数 = 结果?.报告.问题.filter((p) => p.级别 === '错误').length ?? 0;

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
                style={{
                    background: 'var(--cib-panel-bg)',
                    color: 'var(--cib-panel-fg)',
                    borderRadius: 8,
                    padding: 24,
                    width: 860,
                    maxWidth: '94vw',
                    maxHeight: '88vh',
                    overflow: 'auto',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12,
                }}
                onClick={(e) => e.stopPropagation()}
            >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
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

                <div style={{ fontSize: 13, color: 'var(--cib-panel-muted)', lineHeight: 1.6 }}>{文.说明}</div>

                <textarea
                    value={源}
                    onChange={(e) => {
                        set源(e.target.value);
                        set结果(null);
                    }}
                    placeholder={文.输入占位}
                    spellCheck={false}
                    style={{
                        width: '100%',
                        height: 200,
                        fontFamily: 'Consolas, "Courier New", monospace',
                        fontSize: 12.5,
                        lineHeight: 1.5,
                        padding: 10,
                        border: '1px solid var(--cib-input-border)',
                        borderRadius: 4,
                        resize: 'vertical',
                        color: 'var(--cib-panel-fg)',
                        background: 'var(--cib-input-bg)',
                    }}
                />

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button onClick={() => 文件输入.current?.click()} style={按钮样式(false)}>
                        {文.从文件读取}
                    </button>
                    <input
                        ref={文件输入}
                        type="file"
                        accept=".yml,.yaml,text/yaml"
                        style={{ display: 'none' }}
                        onChange={(e) => {
                            选择文件(e.target.files?.[0]);
                            e.target.value = '';
                        }}
                    />
                    <button onClick={转换} disabled={忙碌} style={按钮样式(true)}>
                        {忙碌 ? 文.转换中 : 文.转换}
                    </button>
                    {结果 && (
                        <>
                            <button onClick={导入} style={按钮样式(true)}>
                                {文.导入到画布}
                            </button>
                            <button onClick={导出JSON} style={按钮样式(false)}>
                                {文.导出图纸JSON}
                            </button>
                        </>
                    )}
                </div>

                {(错误 || 导入错误) && (
                    <div
                        style={{
                            color: 'var(--cib-error)',
                            background: 'var(--cib-error-bg)',
                            border: '1px solid var(--cib-error-border)',
                            borderRadius: 4,
                            padding: '8px 10px',
                            fontSize: 13,
                        }}
                    >
                        {错误 || 导入错误}
                    </div>
                )}

                {结果 && (
                    <div style={{ fontSize: 13 }}>
                        <div style={{ fontWeight: 'bold', marginBottom: 6 }}>{文.结果标签}</div>
                        <ul style={{ margin: '0 0 8px', paddingLeft: 20, lineHeight: 1.8 }}>
                            {摘要行.map((行) => (
                                <li key={行}>{行}</li>
                            ))}
                        </ul>

                        {结果.报告.问题.length > 0 ? (
                            <details style={{ marginBottom: 8 }}>
                                <summary style={{ cursor: 'pointer', color: 'var(--cib-panel-muted)' }}>
                                    {文.问题概要
                                        .replace('%1', String(错误数))
                                        .replace(
                                            '%2',
                                            String(结果.报告.问题.length - 错误数),
                                        )}
                                </summary>
                                <ul style={{ margin: '6px 0 0', paddingLeft: 20, color: 'var(--cib-panel-muted)' }}>
                                    {结果.报告.问题.map((p, i) => (
                                        <li key={i}>
                                            [{p.级别}] {p.路径}：{p.消息}
                                        </li>
                                    ))}
                                </ul>
                            </details>
                        ) : (
                            <div style={{ color: 'var(--cib-success)', marginBottom: 8 }}>{文.无问题}</div>
                        )}

                        <details>
                            <summary style={{ cursor: 'pointer', color: 'var(--cib-panel-muted)' }}>
                                {文.图纸预览}
                            </summary>
                            <pre
                                style={{
                                    margin: '6px 0 0',
                                    padding: 10,
                                    background: 'var(--cib-code-bg)',
                                    border: '1px solid var(--cib-divider)',
                                    borderRadius: 4,
                                    fontSize: 12,
                                    maxHeight: 240,
                                    overflow: 'auto',
                                    whiteSpace: 'pre-wrap',
                                    color: 'var(--cib-panel-fg)',
                                }}
                            >
                                {图纸转JSON(结果.图纸)}
                            </pre>
                        </details>
                    </div>
                )}
            </div>
        </div>
    );
}

function 按钮样式(主要: boolean): React.CSSProperties {
    return {
        padding: '6px 14px',
        fontSize: 13,
        borderRadius: 4,
        cursor: 'pointer',
        border: `1px solid ${主要 ? 'var(--cib-accent)' : 'var(--cib-panel-border)'}`,
        background: 主要 ? 'var(--cib-accent)' : 'var(--cib-panel-bg)',
        color: 主要 ? 'var(--cib-accent-fg)' : 'var(--cib-panel-fg)',
    };
}
