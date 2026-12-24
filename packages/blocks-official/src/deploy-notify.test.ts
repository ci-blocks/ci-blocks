import { describe, it, expect } from 'vitest';
import { 邮件通知, 解析邮件列表, 是合法邮箱 } from './email-notify/block';
import { 部署GitLab } from './deploy-gitlab/block';
import { 部署Gitee } from './deploy-gitee/block';
import { 部署GitHubPages } from './deploy-gh-pages/block';
import type { IR作业 } from '@cib/block-sdk';

const 作业 = (irs: any): IR作业 => irs[0];

describe('邮件通知', () => {
    it('邮件地址：换行输入多个 → 收集为数组并去重', () => {
        const 步骤 = 作业(
            邮件通知.生成IR({ 邮件地址: 'a@x.com\nb@x.com\na@x.com', 标题: '标题', 正文: '正文' }),
        ).步骤;
        const 发邮件 = 步骤.find((s) => s.uses?.includes('send-mail'))!;
        expect(发邮件.with!.to).toBe('a@x.com, b@x.com');
    });

    it('邮件地址：兼容逗号 / 分号 / 全角逗号分隔', () => {
        expect(解析邮件列表('a@x.com, b@x.com; c@x.com，d@x.com')).toEqual([
            'a@x.com',
            'b@x.com',
            'c@x.com',
            'd@x.com',
        ]);
    });

    it('没有「触发时机」字段，条件判断交给工作流判定积木', () => {
        const 键 = 邮件通知.schema.map((f) => f.键);
        expect(键).toEqual(['邮件地址', '标题', '正文']);
    });

    it('归在「审计」分类（不是部署）', () => {
        expect(邮件通知.category).toBe('审计');
    });

    it('发送步骤固定 if: always()', () => {
        const 步骤 = 作业(邮件通知.生成IR({ 邮件地址: 'a@x.com', 标题: 't', 正文: 'b' })).步骤;
        const 发邮件 = 步骤.find((s) => s.uses?.includes('send-mail'))!;
        expect(发邮件.if).toBe('always()');
    });

    it('校验：没有地址 → 错误', () => {
        const 问题 = 邮件通知.校验!({ 邮件地址: '  \n ', 标题: 't', 正文: 'b' });
        expect(问题.some((p) => p.级别 === '错误' && p.消息.includes('至少填写一个邮件地址'))).toBe(true);
    });

    it('校验：地址格式错误（如缺 @ 或域名）→ 错误', () => {
        const 问题 = 邮件通知.校验!({ 邮件地址: 'not-an-email\na@x.com', 标题: 't', 正文: 'b' });
        expect(问题.some((p) => p.级别 === '错误' && p.消息.includes('not-an-email'))).toBe(true);
    });

    it('校验：合法地址 → 无错误', () => {
        const 问题 = 邮件通知.校验!({ 邮件地址: 'a@x.com\nb@y.co.uk', 标题: 't', 正文: 'b' });
        expect(问题).toEqual([]);
    });

    it('是合法邮箱 的判断', () => {
        expect(是合法邮箱('a@x.com')).toBe(true);
        expect(是合法邮箱('a+b@sub.example.org')).toBe(true);
        expect(是合法邮箱('no-at-sign')).toBe(false);
        expect(是合法邮箱('a@x')).toBe(false);
    });
});

describe('部署到 GitLab', () => {
    it('GitLab Pages 模式：生成 pages 发布步骤', () => {
        const 作业项 = 作业(
            部署GitLab.生成IR({ 发布目录: 'public', 环境: 'production', 部署方式: 'GitLab Pages' }),
        );
        expect(作业项.id).toBe('deploy_gitlab');
        const 发布 = 作业项.步骤.find((s) => s.keyword === '发布 Pages')!;
        expect(发布.run).toContain('cp -r ./public/. public/');
        expect(作业项.environment?.name).toBe('production');
    });

    it('通用 Pages 模式：推送到目标分支', () => {
        const 作业项 = 作业(
            部署GitLab.生成IR({
                发布目录: 'dist',
                环境: 'production',
                部署方式: '通用 Pages',
                目标分支: 'gh-pages',
            }),
        );
        const 推送 = 作业项.步骤.find((s) => s.keyword === '部署到目标分支')!;
        expect(推送.run).toContain('git push origin "$TARGET_BRANCH" --force');
        expect(推送.run).toContain('dist');
    });

    it('校验：通用 Pages 需要目标分支', () => {
        const 问题 = 部署GitLab.校验!({
            发布目录: 'public',
            环境: 'production',
            部署方式: '通用 Pages',
            目标分支: '',
        });
        expect(问题.some((p) => p.级别 === '错误' && p.消息.includes('目标分支'))).toBe(true);
    });

    it('校验：环境 URL 非 http 开头 → 警告', () => {
        const 问题 = 部署GitLab.校验!({
            发布目录: 'public',
            环境: 'production',
            部署方式: 'GitLab Pages',
            环境URL: 'ftp://x',
        });
        expect(问题.some((p) => p.级别 === '警告')).toBe(true);
    });
});

describe('部署到 Gitee', () => {
    it('默认 master 分支：推送并提示 Pages 更新', () => {
        const 作业项 = 作业(部署Gitee.生成IR({ 发布目录: 'public', 环境: 'production', 多选分支: 'master' }));
        expect(作业项.id).toBe('deploy_gitee');
        const 推送 = 作业项.步骤.find((s) => s.keyword === '部署到 Gitee Pages')!;
        expect(推送.run).toContain('git push origin "$TARGET_BRANCH" --force');
        expect(推送.run).toContain('Gitee Pages');
    });

    it('自定义分支生效', () => {
        const 作业项 = 作业(
            部署Gitee.生成IR({ 发布目录: 'dist', 环境: 'production', 多选分支: '自定义', 目标分支: 'pages' }),
        );
        const 推送 = 作业项.步骤.find((s) => s.keyword === '部署到 Gitee Pages')!;
        expect(推送.run).toContain('git push origin "$TARGET_BRANCH" --force');
    });

    it('校验：自定义分支为空 → 错误', () => {
        const 问题 = 部署Gitee.校验!({
            发布目录: 'public',
            环境: 'production',
            多选分支: '自定义',
            目标分支: '',
        });
        expect(问题.some((p) => p.级别 === '错误' && p.消息.includes('目标分支'))).toBe(true);
    });
});

describe('部署到 GitHub Pages', () => {
    it('不再有 CNAME 字段', () => {
        const 键 = 部署GitHubPages.schema.map((f) => f.键);
        expect(键).not.toContain('CNAME');
        expect(键).toEqual(['发布目录', '目标分支', '环境', '环境URL', '保留历史']);
    });

    it('生成的 YAML 里没有 cname', () => {
        const 作业项 = 作业(
            部署GitHubPages.生成IR({
                发布目录: 'dist',
                目标分支: 'gh-pages',
                环境: 'production',
                保留历史: '否',
            }),
        );
        const 部署 = 作业项.步骤.find((s) => s.uses?.includes('actions-gh-pages'))!;
        expect(部署.with).not.toHaveProperty('cname');
        expect(部署.with!.publish_dir).toBe('./dist');
    });
});
