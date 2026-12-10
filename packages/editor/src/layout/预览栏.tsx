import { useMemo } from 'react';
import { use编辑器 } from '../store/编辑器状态';
import { use语言 } from '../store/语言状态';
import { 生成GitHubYAML, type IR工作流 } from '@cib/core';

interface Props {
    工作流名称?: string;
    平台?: 'github' | 'gitlab' | 'circleci' | 'jenkins';
}

export function 预览栏({ 工作流名称, 平台 = 'github' }: Props) {
    const IR = use编辑器((s) => s.IR);
    const 语言包 = use语言((s) => s.语言包);
    const 诊断 = use编辑器((s) => s.诊断);
    // 工作流名称：优先用画布上「名称：…」文本框里的值，其次用顶部输入框
    const 画布名称 = use编辑器((s) => s.工作流名称);
    const 名称 = 画布名称?.trim() || 工作流名称 || 语言包.通用.未命名工作流;

    const 平台名 = useMemo(() => {
        switch (平台) {
            case 'github': return 语言包.预览栏.平台GitHub;
            case 'gitlab': return 语言包.预览栏.平台GitLab;
            case 'circleci': return 语言包.预览栏.平台CircleCI;
            case 'jenkins': return 语言包.预览栏.平台Jenkins;
            default: return 语言包.预览栏.平台GitHub;
        }
    }, [平台, 语言包]);

    const 代码 = useMemo(() => {
        try {
            const 工作流: IR工作流 = {
                名称,
                触发器: [
                    { kind: '触发器', keyword: '推送', 事件: 'push', 过滤: { branches: ['main'] } },
                ],
                节点: IR,
            };

            // 未来：按平台选 emitter
            switch (平台) {
                case 'github':
                default:
                    return 生成GitHubYAML(工作流, 语言包);
            }
        } catch (e) {
            return `# ${语言包.预览栏.生成失败}：${(e as Error).message}`;
        }
    }, [IR, 名称, 语言包, 平台]);

    const 错误数 = 诊断.filter((d) => d.级别 === '错误').length;
    const 警告数 = 诊断.length - 错误数;

    return (
        <div
            data-slot="preview"
            style={{
                background: 'var(--cib-preview-bg)',
                color: 'var(--cib-preview-fg)',
                padding: 12,
                overflow: 'auto',
                height: '100%',
            }}
        >
            <h3 style={{ margin: '0 0 12px', color: 'var(--cib-preview-title)' }}>
                {语言包.预览栏.标题}：{平台名}
            </h3>

            {诊断.length > 0 && (
                <div
                    style={{
                        marginBottom: 12,
                        border: `1px solid ${错误数 > 0 ? 'var(--cib-error)' : 'var(--cib-warning)'}`,
                        borderRadius: 4,
                        overflow: 'hidden',
                    }}
                >
                    <div
                        style={{
                            padding: '6px 10px',
                            fontSize: 13,
                            fontWeight: 'bold',
                            background:
                                错误数 > 0 ? 'var(--cib-danger-strong)' : 'var(--cib-warn-strong)',
                            color: '#fff',
                        }}
                    >
                        {语言包.预览栏.问题标题}（{语言包.预览栏.错误} {错误数} · {语言包.预览栏.警告}{' '}
                        {警告数}）
                    </div>
                    <ul style={{ margin: 0, padding: '6px 10px 6px 26px', fontSize: 12.5, lineHeight: 1.7 }}>
                        {诊断.map((d, i) => (
                            <li
                                key={`${d.积木id}-${i}`}
                                style={{ color: d.级别 === '错误' ? 'var(--cib-error)' : 'var(--cib-warning)' }}
                            >
                                {d.消息}
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            <pre style={{ margin: 0, fontSize: 13, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
        {代码}
      </pre>
        </div>
    );
}
