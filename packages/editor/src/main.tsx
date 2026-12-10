import 'blockly';
import 'blockly/blocks';
import '@blockly/field-multilineinput';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { 初始化外观 } from './store/外观状态';
import './main.css';

// 主题要在渲染前应用，避免先闪一下默认配色
初始化外观();

createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>,
);
