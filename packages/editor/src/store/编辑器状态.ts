import { create } from 'zustand';
import type { CIBBlock } from '@cib/block-sdk';
import type { IRNode } from '@cib/core';
import type { 积木诊断 } from '../blockly/诊断';

/** 支持生成的目标平台 */
export type 平台类型 = 'github' | 'gitlab' | 'gitee' | 'circleci';

export interface 外部积木条目 {    id: string;
    名称: string;
    url: string;
    来源: 'URL' | '本地';
    状态: '加载中' | '成功' | '失败';
    错误?: string;
    积木: CIBBlock<any>[];
    积木数量: number;
}

interface 编辑器状态 {
    IR: IRNode[];
    setIR: (n: IRNode[]) => void;

    /** 画布积木的校验结果（来自各积木的 校验() 函数） */
    诊断: 积木诊断[];
    set诊断: (d: 积木诊断[]) => void;

    内置积木: CIBBlock<any>[];
    设置积木箱: (b: CIBBlock<any>[]) => void;

    外部积木列表: 外部积木条目[];
    添加外部积木: (项: 外部积木条目) => void;
    更新外部积木: (id: string, 补丁: Partial<外部积木条目>) => void;
    移除外部积木: (id: string) => void;
    清空外部积木: () => void;

    积木箱: CIBBlock<any>[];

    /** 待载入画布的积木图纸（Blockly 工作区 JSON），由画布组件消费 */
    待载入图纸: unknown | null;
    请求载入图纸: (图纸: unknown) => void;
    消费待载入图纸: () => unknown | null;

    /** 当前工作流名称（YAML 的 name）；由画布扫描「文本框」积木得出 */
    工作流名称: string;
    设置工作流名称: (名称: string) => void;

    /** 当前预览/导出的目标平台 */
    平台: 平台类型;
    设置平台: (p: 平台类型) => void;
}

const 平台存储键 = 'cib-platform';

function 读平台(): 平台类型 {
    try {
        const v = localStorage.getItem(平台存储键);
        if (v === 'github' || v === 'gitlab' || v === 'gitee' || v === 'circleci') return v;
    } catch {}
    return 'github';
}

function 写平台(p: 平台类型) {
    try {
        localStorage.setItem(平台存储键, p);
    } catch {}
}

function 取外部成功积木(列表: 外部积木条目[]): CIBBlock<any>[] {
    return 列表.filter((e) => e.状态 === '成功').flatMap((e) => e.积木);
}

export const use编辑器 = create<编辑器状态>((set) => ({
    IR: [],
    setIR: (n) => set({ IR: n }),

    诊断: [],
    set诊断: (d) => set({ 诊断: d }),

    内置积木: [],
    设置积木箱: (b) =>
        set((s) => ({
            内置积木: b,
            积木箱: [...b, ...取外部成功积木(s.外部积木列表)],
        })),

    外部积木列表: [],
    添加外部积木: (项) =>
        set((s) => {
            const 新列表 = [...s.外部积木列表, 项];
            return {
                外部积木列表: 新列表,
                积木箱: [...s.内置积木, ...取外部成功积木(新列表)],
            };
        }),
    更新外部积木: (id, 补丁) =>
        set((s) => {
            const 新列表 = s.外部积木列表.map((e) =>
                e.id === id ? { ...e, ...补丁 } : e,
            );
            return {
                外部积木列表: 新列表,
                积木箱: [...s.内置积木, ...取外部成功积木(新列表)],
            };
        }),
    移除外部积木: (id) =>
        set((s) => {
            const 新列表 = s.外部积木列表.filter((e) => e.id !== id);
            return {
                外部积木列表: 新列表,
                积木箱: [...s.内置积木, ...取外部成功积木(新列表)],
            };
        }),
    清空外部积木: () =>
        set((s) => ({
            外部积木列表: [],
            积木箱: [...s.内置积木],
        })),

    积木箱: [],
    待载入图纸: null,
    请求载入图纸: (图纸) => set({ 待载入图纸: 图纸 }),
    消费待载入图纸: () => {
        let 取到: unknown | null = null;
        // 用 set 回调读取并清空，避免在初始化器里引用 use编辑器 导致类型推断失败
        set((s) => {
            取到 = s.待载入图纸;
            return 取到 ? { 待载入图纸: null } : {};
        });
        return 取到;
    },

    工作流名称: '',
    设置工作流名称: (名称) => set({ 工作流名称: 名称 }),

    平台: 读平台(),
    设置平台: (平台) => {
        写平台(平台);
        set({ 平台 });
    },
}));

/** 兼容旧 API：全局导出 设置积木箱 */
export const 设置积木箱 = (b: CIBBlock<any>[]) =>
    use编辑器.getState().设置积木箱(b);