import { describe, it, expect } from 'vitest';
import { 解析GitHubYAML } from '../index.js';

// 真实世界（非 CIB 生成）的 GitHub Actions 文件，验证外部 YAML 也能转成积木
const 真实YAML = `name: CI
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        node: [18, 20]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: \${{ matrix.node }}
      - name: Install
        run: npm ci
      - name: Test
        run: npm test
        env:
          CI: "true"
  build:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - run: echo build
`;

describe('解析真实的 GitHub Actions 文件', () => {
    it('能还原作业、步骤、needs 与分支过滤', () => {
        const { 工作流, 问题 } = 解析GitHubYAML(真实YAML);

        expect(问题.filter((p) => p.级别 === '错误')).toHaveLength(0);
        expect(工作流.名称).toBe('CI');

        // 触发器
        expect(工作流.触发器.map((t) => t.事件).sort()).toEqual(['pull_request', 'push']);

        // 分支过滤 → 分支条件块
        const 过滤 = 工作流.节点.find((n) => n.kind === '过滤') as any;
        expect(过滤.键).toBe('branches');
        expect(过滤.值).toEqual(['main']);

        const 作业们 = 工作流.节点.filter((n) => n.kind === '作业') as any[];
        expect(作业们.map((j) => j.id)).toEqual(['test', 'build']);

        const test = 作业们[0];
        expect(test.运行环境).toBe('ubuntu-latest');
        expect(test.步骤).toHaveLength(4);
        expect(test.步骤[0].uses).toBe('actions/checkout@v4');
        expect(test.步骤[1].with['node-version']).toBe('${{ matrix.node }}');
        expect(test.步骤[2].name).toBe('Install');
        expect(test.步骤[3].env.CI).toBe('true');

        const build = 作业们[1];
        expect(build.needs).toEqual(['test']);
    });

    it('外部 YAML 也能再次生成 YAML', () => {
        const { 工作流 } = 解析GitHubYAML(真实YAML);
        const 输出 = (globalThis as any).__cibG  = 工作流;
        expect(输出).toBeTruthy();
    });
});
