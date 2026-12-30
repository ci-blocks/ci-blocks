import { describe, it, expect } from 'vitest';
import { 部署SSH } from './block';
import type { IR作业 } from '@cib/block-sdk';

const 作业 = (irs: any): IR作业 => irs[0];

describe('部署到 SSH', () => {
    it('生成 deploy_ssh 作业：checkout + 私钥 + rsync', () => {
        const 作业项 = 作业(
            部署SSH.生成IR({
                主机: 'example.com',
                端口: '22',
                用户名: 'deploy',
                远程目录: '/var/www/html',
                发布目录: 'dist',
                环境: 'production',
                测试命令: '',
            }),
        );
        expect(作业项.id).toBe('deploy_ssh');
        expect(作业项.步骤[0].uses).toContain('actions/checkout');
        const 私钥 = 作业项.步骤.find((s) => s.keyword === '配置 SSH 私钥')!;
        expect(私钥.run).toContain('secrets.SSH_PRIVATE_KEY');
        const rsync = 作业项.步骤.find((s) => s.keyword === 'rsync 部署')!;
        expect(rsync.run).toContain('rsync -avz');
        expect(rsync.run).toContain('deploy@example.com:/var/www/html/');
        expect(rsync.run).toContain('--delete');
    });

    it('端口非 22 时 ssh -p 用自定义端口', () => {
        const 作业项 = 作业(
            部署SSH.生成IR({
                主机: '10.0.0.5',
                端口: '2222',
                用户名: 'root',
                远程目录: '/srv/app',
                发布目录: 'build',
                环境: 'staging',
                测试命令: '',
            }),
        );
        const rsync = 作业项.步骤.find((s) => s.keyword === 'rsync 部署')!;
        expect(rsync.run).toContain('ssh -p 2222');
        expect(rsync.run).toContain('root@10.0.0.5:/srv/app/');
    });

    it('「删除远程多余文件=否」时不加 --delete', () => {
        const 作业项 = 作业(
            部署SSH.生成IR({
                主机: 'h',
                端口: '22',
                用户名: 'u',
                远程目录: '/d',
                发布目录: 'dist',
                环境: 'production',
                删除远程多余文件: '否',
                测试命令: '',
            }),
        );
        const rsync = 作业项.步骤.find((s) => s.keyword === 'rsync 部署')!;
        expect(rsync.run).not.toContain('--delete');
    });

    it('填写测试命令时，部署前插入测试步骤', () => {
        const 作业项 = 作业(
            部署SSH.生成IR({
                主机: 'h',
                端口: '22',
                用户名: 'u',
                远程目录: '/d',
                发布目录: 'dist',
                环境: 'production',
                测试命令: 'npm test',
            }),
        );
        const 测试 = 作业项.步骤.find((s) => s.keyword === '部署前测试');
        expect(测试).toBeTruthy();
        expect(测试!.run).toBe('npm test');
    });

    it('环境 URL 写进 environment.url', () => {
        const 作业项 = 作业(
            部署SSH.生成IR({
                主机: 'h',
                端口: '22',
                用户名: 'u',
                远程目录: '/d',
                发布目录: 'dist',
                环境: 'production',
                环境URL: 'https://example.com',
                测试命令: '',
            }),
        );
        expect(作业项.environment?.url).toBe('https://example.com');
    });

    it('校验：主机 / 用户名 / 远程目录 / 发布目录不能为空', () => {
        const 问题 = 部署SSH.校验!({
            主机: '',
            端口: '22',
            用户名: '',
            远程目录: '',
            发布目录: '',
            环境: 'production',
        });
        expect(问题.filter((p) => p.级别 === '错误').length).toBeGreaterThanOrEqual(4);
    });

    it('校验：端口必须是数字', () => {
        const 问题 = 部署SSH.校验!({
            主机: 'h',
            端口: 'abc',
            用户名: 'u',
            远程目录: '/d',
            发布目录: 'dist',
            环境: 'production',
        });
        expect(问题.some((p) => p.消息.includes('端口'))).toBe(true);
    });
});
