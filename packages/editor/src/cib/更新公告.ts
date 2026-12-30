import type { 语言 } from '@cib/i18n';

/**
 * 更新公告（已本地化）。
 *
 * 这里只记录「面向用户的改动」，按版本从新到旧排列，最新版本放第一条。
 * 发布新版本时：把 package.json 的 version 改成新版本号，并在每个语言的数组最前面
 * 各追加一条同版本条目（版本号与 package.json 保持一致，弹窗底部显示的就是 package.json 的版本）。
 */
export interface 本地化更新条目 {
    版本: string;
    日期: string;
    /** 新增功能 */
    新增: string[];
    /** 问题修复 */
    修复: string[];
    /** 体验改进 */
    改进: string[];
}

const zhCN: 本地化更新条目[] = [
    {
        版本: '0.7.2',
        日期: '2026-12-30',
        新增: [
            '新增 CircleCI 平台：生成 .circleci/config.yml（jobs / workflows / requires）',
            '新增「部署到 SSH」积木：通过 SSH / rsync 把构建产物部署到自己的服务器',
        ],
        修复: [],
        改进: [
            '积木支持折叠 / 展开：右键积木即可折叠为一行摘要，再次右键展开',
            '「视图 → 折叠所有积木 / 展开所有积木」现在真正生效（此前点击无反应）',
        ],
    },
    {
        版本: '0.7.1',
        日期: '2026-12-27',
        新增: [
            '新增模板「Java SpringBoot 项目」：支持 JDK 17 + Maven 构建 + JUnit 测试 + 测试报告上传',
            '「从模板新建」菜单现在列出 Java SpringBoot 与数模竞赛两个模板',
        ],
        修复: [],
        改进: [
            '时间铡刀、次数铡刀改为「通过时执行」/「失败时执行」两条分支',
            '工作流判定条件改为「判定工作流」+「成功时执行」/「失败时执行」',
            '同一类积木放多个（如成功/失败分支各一个邮件通知）不再互相覆盖，作业 id 自动去重',
        ],
    },
    {
        版本: '0.7.0',
        日期: '2026-12-24',
        新增: [
            '新增「邮件通知」积木：流水线结束后发送邮件，邮件地址支持换行输入多个（也兼容逗号 / 分号分隔）',
            '新增「部署到 GitLab」积木：支持 GitLab Pages 原生发布与通用 Pages（推送到目标分支）两种方式',
            '新增「部署到 Gitee」积木：推送构建产物到 Gitee Pages 分支',
        ],
        修复: [],
        改进: [
            '邮件地址会自动去重并做格式校验，非法地址会标红提示',
            '部署积木支持填写部署环境与环境 URL，与 GitHub Pages 保持一致',
        ],
    },
    {
        版本: '0.6.0',
        日期: '2026-12-20',
        新增: [
            '新增 9 种语言：韩语、英语（英国）、法语、德语、意大利语、西班牙语、葡萄牙语（葡萄牙 / 巴西）、阿拉伯语（沙特阿拉伯）',
            '语言下拉框扩充到 15 种语言，切换实时生效',
            '每种语言都有对应的默认时区（如韩语 UTC+09:00、法语 UTC+01:00、阿拉伯语 UTC+03:00）',
        ],
        修复: [],
        改进: [
            'Blockly 自身的界面文案也跟随所选语言切换（删除积木、撤销等）',
            '新增 9 种语言的译文与英文版结构逐项对齐，不会漏翻',
        ],
    },
    {
        版本: '0.5.4',
        日期: '2026-12-20',
        新增: [
            '支持 GitLab CI：生成 .gitlab-ci.yml，使用 workflow:rules、needs、artifacts.reports.dotenv',
            '支持 Gitee Go：生成 .workflow/*.yml 流水线，含内置 checkout / build@nodejs 步骤',
            '顶栏新增「CI 平台」下拉框，预览栏实时切换 GitHub Actions / GitLab CI / Gitee Go 三种输出',
            '「文件 → 导出为」新增 Gitee Go 选项；GitLab CI 导出也已接通',
        ],
        修复: ['修复导出 GitLab / Gitee 时提示「暂未实现」的问题'],
        改进: [
            '平台选择会记住（保存在浏览器本地），下次打开自动恢复',
            '导出的文件名按平台命名：GitHub 用工作流名，GitLab 加 .gitlab-ci 后缀，Gitee 加 .workflow 后缀',
        ],
    },
    {
        版本: '0.5.3',
        日期: '2026-12-11',
        新增: [
            '外观设置支持修改全部 37 个颜色参数（顶栏、画布、积木栏、代码预览、面板、状态色等）',
            '每个颜色都可用取色器选，也可直接输入 #rrggbb / rgba() 精确值（网格线、遮罩层支持透明度）',
            '已修改的项会标出，可单项恢复默认，也可一键恢复全部颜色',
        ],
        修复: [],
        改进: [
            '颜色覆盖在浅色 / 深色主题下分别生效，切换主题不会丢失',
            '外观面板按「顶栏 / 画布与积木栏 / 代码预览 / 面板与弹窗 / 状态与强调」分组展示',
        ],
    },
    {
        版本: '0.5.2',
        日期: '2026-12-10',
        新增: [
            '全新外观设置（视图 → 外观设置…）：支持浅色 / 深色 / 跟随系统三种主题',
            '支持自定义强调色与画布背景色，设置会自动保存',
            '整站颜色统一改用主题变量，深色模式下菜单、弹窗、代码预览、积木工具栏同步换色',
        ],
        修复: [
            '修复切换主题后画布网格仍是旧颜色的问题',
        ],
        改进: [
            '主题切换带平滑过渡，不会出现闪白',
            '强调色会自动调整按钮文字颜色，保证不同底色下都看得清',
        ],
    },
    {
        版本: '0.5.1',
        日期: '2026-12-09',
        新增: [
            '新增「解析测试报告」积木：选择测试框架（Vitest / Jest / Mocha / Pytest / JUnit / Go / Rust 等）后自动生成标准命令，'
            + '并把 JUnit / JSON 报告与覆盖率上传为产物',
            '项目根目录新增一键启动脚本：Windows 用 start.bat（可双击）、Linux 用 start.sh、'
            + 'macOS 用 start.command（可双击），自动检查环境、安装依赖、生成积木索引并启动编辑器',
        ],
        修复: [
            '修复积木步骤缺少 id 字段、无法在后续步骤引用其输出（如测试退出码）的问题',
        ],
        改进: [
            '测试结果会写入 CI 的步骤摘要，打开运行记录就能看到框架与退出码，不用翻日志',
        ],
    },
    {
        版本: '0.5.0',
        日期: '2026-12-08',
        新增: [
            '新增画布级校验：依赖的作业不存在、画布上没有任何作业、多个积木生成同一个作业，都会在预览栏提示',
            '时间铡刀的基准时间已经过去时会给出提醒，避免配出永远不会成立的条件',
            '更新公告随界面语言切换（简体 / 繁体 / 英文 / 日文）',
        ],
        修复: [
            '修复「依赖的作业」填了不存在的 id 时只在控制台告警、界面上看不到的问题',
        ],
        改进: [
            '依赖错误现在会直接标红对应积木，并列出可用的作业 id',
        ],
    },
    {
        版本: '0.4.2',
        日期: '2026-12-08',
        新增: [
            '配置诊断：积木填错会立刻标红，右侧预览栏顶部列出具体问题，不用等 CI 跑到线上才发现',
            '「成品校验」「契约对应」「追根溯源」新增「安装依赖」选项（pnpm / npm / yarn / bun / pip / uv / 自定义）',
            '依赖关系改为全部自动推导：积木上不再有「依赖的作业」字段，按画布顺序自动串行；'
            + '「成品校验」自动接在前一块「自动编译」之后，前面不是自动编译时报错标红',
        ],
        修复: [
            '修复「时间铡刀」通过门禁形态使用时只输出一行提示、实际什么都没检查的问题',
            '修复「文件 → 从模板新建」在没有模板时显示 undefined 的问题',
            '修复部分编辑器模板/解析相关的类型错误',
        ],
        改进: [
            '校验类积木单独运行时不再因为缺依赖而失败：可按需在同一步里先安装依赖',
            'YAML 导入会把作业依赖写进「依赖的作业」，再次生成时依赖关系不会丢',
        ],
    },
    {
        版本: '0.4.1',
        日期: '2026-12-08',
        新增: [],
        修复: [
            '修复作业之间没有依赖关系、会并行执行的问题：画布上相邻的作业现在按顺序执行，'
            + '「成品校验」「契约对应」等校验积木会等构建完成后再运行，不再与构建抢跑',
            '修复积木上显式声明的依赖不生效的问题，现在会正确写入 YAML 的 needs',
            '修复依赖了不存在作业时生成无效 YAML 的问题，现在会忽略该依赖并提示',
            '修复 YAML 导入时作业顺序未按依赖排列、导致重新生成顺序错乱的问题',
        ],
        改进: [
            '作业也可以显式依赖条件作业和判定作业，用于精确控制执行顺序',
        ],
    },
    {
        版本: '0.4.0',
        日期: '2026-12-07',
        新增: [
            '双向同步：支持把 GitHub Actions YAML 逆向转换回积木图纸',
            '「文件 → 从 YAML 导入…」可粘贴 YAML 或选择 .yml 文件，导入前先预览',
            '导入结果带往返核对：还原后的积木重新生成的 YAML 会与原文比对',
            '支持把解析出的积木图纸导出为 JSON，便于保存与版本管理',
        ],
        修复: [
            '补齐 CI 日志相关文案，修复由此引发的类型报错',
            '修复部分语言包缺少字段导致构建检查报错的问题',
        ],
        改进: [
            '双向同步同时支持 CIB 生成的 YAML 与手写的 GitHub Actions 配置',
            '无法逐个还原的步骤会以文本框保留原始命令，不会静默丢数据',
        ],
    },
    {
        版本: '0.3.1',
        日期: '2026-10-05',
        新增: [
            '帮助菜单新增「更新公告」，可随时查看各版本的新增、修复与改进',
            '快捷键面板补充 Esc 关闭弹窗的说明，按键改为键帽样式对齐显示',
        ],
        修复: [
            '修复「帮助 → 快捷键」面板空白、快捷键清单不显示的问题（白底白字）',
            '修复菜单栏、关于、快捷键等弹窗文字不可见的问题',
            '修复快捷键面板引用缺失文案导致的类型错误与空白条目',
            '修复顶部菜单的子菜单没有对齐到各自菜单按钮、偏移到窗口最左侧的问题',
            '修复子菜单与菜单按钮之间缺少间距、紧贴按钮的问题',
        ],
        改进: [
            '左侧积木预览面板不再随画布缩放变大变小，浏览积木时始终保持清晰',
            '缩放时左侧分类栏宽度保持固定，不再随滚动条出现而晃动',
            '新增繁中、英文、日文对应文案，快捷键面板与更新公告随界面语言切换',
        ],
    },
    {
        版本: '0.3.0',
        日期: '2026-09-29',
        新增: [
            '支持加载外部积木，并在沙箱中隔离执行',
            '新增繁体中文（香港 / 澳门 / 台湾）与日语界面',
            '菜单栏支持键盘快捷键（F / E / V / T / H 打开对应菜单，Ctrl+S 保存等）',
        ],
        修复: [],
        改进: [
            '二创积木加载面板的交互与提示更清晰',
            '积木模块索引改为脚本自动生成',
        ],
    },
    {
        版本: '0.2.0',
        日期: '2026-09-26',
        新增: [
            '菜单栏样式调整，左上角新增组织 logo',
            '关于界面新增出品方详情',
            '支持从模板新建工作流',
        ],
        修复: [],
        改进: [],
    },
];

const zhHant: 本地化更新条目[] = [
    {
        版本: '0.7.2',
        日期: '2026-12-30',
        新增: [
            '新增 CircleCI 平台：產生 .circleci/config.yml（jobs / workflows / requires）',
            '新增「部署到 SSH」積木：透過 SSH / rsync 把建置產物部署到自己的伺服器',
        ],
        修复: [],
        改进: [
            '積木支援摺疊 / 展開：右鍵積木即可摺疊為一行摘要，再次右鍵展開',
            '「檢視 → 摺疊所有積木 / 展開所有積木」現在真正生效（先前點擊無反應）',
        ],
    },
    {
        版本: '0.7.1',
        日期: '2026-12-27',
        新增: [
            '新增範本「Java SpringBoot 專案」：支援 JDK 17 + Maven 建置 + JUnit 測試 + 測試報告上傳',
            '「從範本新增」選單現在列出 Java SpringBoot 與數模競賽兩個範本',
        ],
        修复: [],
        改进: [
            '時間閘刀、次數閘刀改為「通過時執行」/「失敗時執行」兩條分支',
            '工作流程判定條件改為「判定工作流程」+「成功時執行」/「失敗時執行」',
            '同類積木放多個（如成功/失敗分支各一個郵件通知）不再互相覆蓋，作業 id 自動去重',
        ],
    },
    {
        版本: '0.7.0',
        日期: '2026-12-24',
        新增: [
            '新增「郵件通知」積木：流水線結束後寄送郵件，郵件地址支援換行輸入多個（也支援逗號 / 分號分隔）',
            '新增「部署到 GitLab」積木：支援 GitLab Pages 原生發佈與通用 Pages（推送到目標分支）兩種方式',
            '新增「部署到 Gitee」積木：推送建置產物到 Gitee Pages 分支',
        ],
        修复: [],
        改进: [
            '郵件地址會自動去重並做格式檢查，非法地址會標紅提示',
            '部署積木支援填寫部署環境與環境 URL，與 GitHub Pages 保持一致',
        ],
    },
    {
        版本: '0.6.0',
        日期: '2026-12-20',
        新增: [
            '新增 9 種語言：韓語、英語（英國）、法語、德語、義大利語、西班牙語、葡萄牙語（葡萄牙 / 巴西）、阿拉伯語（沙烏地阿拉伯）',
            '語言下拉選單擴充到 15 種語言，切換即時生效',
            '每種語言都有對應的預設時區（如韓語 UTC+09:00、法語 UTC+01:00、阿拉伯語 UTC+03:00）',
        ],
        修复: [],
        改进: [
            'Blockly 本身的介面文案也會跟隨所選語言切換',
            '新增 9 種語言的譯文與英文版結構逐項對齊，不會漏翻',
        ],
    },
    {
        版本: '0.5.4',
        日期: '2026-12-20',
        新增: [
            '支援 GitLab CI：產生 .gitlab-ci.yml，使用 workflow:rules、needs、artifacts.reports.dotenv',
            '支援 Gitee Go：產生 .workflow/*.yml 流水線，含內建 checkout / build@nodejs 步驟',
            '頂欄新增「CI 平台」下拉選單，預覽欄即時切換 GitHub Actions / GitLab CI / Gitee Go 三種輸出',
            '「檔案 → 匯出為」新增 Gitee Go 選項；GitLab CI 匯出也已接通',
        ],
        修复: ['修正匯出 GitLab / Gitee 時提示「暫未實作」的問題'],
        改进: [
            '平台選擇會記住（儲存在瀏覽器本機），下次開啟自動恢復',
            '匯出檔名依平台命名：GitHub 用工作流名，GitLab 加 .gitlab-ci 後綴，Gitee 加 .workflow 後綴',
        ],
    },
    {
        版本: '0.5.3',
        日期: '2026-12-11',
        新增: [
            '外觀設定支援修改全部 37 個顏色參數（頂欄、畫布、積木列、程式碼預覽、面板、狀態色等）',
            '每個顏色都可用取色器選，也可直接輸入 #rrggbb / rgba() 精確值（格線、遮罩層支援透明度）',
            '已修改的項目會標出，可單項恢復預設，也可一鍵恢復全部顏色',
        ],
        修复: [],
        改进: [
            '顏色覆蓋在淺色 / 深色主題下分別生效，切換主題不會遺失',
            '外觀面板依「頂欄 / 畫布與積木列 / 程式碼預覽 / 面板與彈窗 / 狀態與強調」分組',
        ],
    },
    {
        版本: '0.5.2',
        日期: '2026-12-10',
        新增: [
            '全新外觀設定（檢視 → 外觀設定…）：支援淺色 / 深色 / 跟隨系統三種主題',
            '支援自訂強調色與畫布背景色，設定會自動儲存',
            '全站顏色統一改用主題變數，深色模式下選單、彈窗、程式碼預覽、積木工具列同步換色',
        ],
        修复: ['修復切換主題後畫布格線仍是舊顏色的問題'],
        改进: ['主題切換帶平滑過渡，不會出現閃白', '強調色會自動調整按鈕文字顏色，保證不同底色下都看得清'],
    },
    {
        版本: '0.5.1',
        日期: '2026-12-09',
        新增: [
            '新增「解析測試報告」積木：選擇測試框架（Vitest / Jest / Mocha / Pytest / JUnit / Go / Rust 等）後自動產生標準指令，'
            + '並把 JUnit / JSON 報告與覆蓋率上傳為產物',
            '專案根目錄新增一鍵啟動腳本：Windows 用 start.bat（可雙擊）、Linux 用 start.sh、'
            + 'macOS 用 start.command（可雙擊），自動檢查環境、安裝依賴、產生積木索引並啟動編輯器',
        ],
        修复: ['修復積木步驟缺少 id 欄位、無法在後續步驟引用其輸出（如測試退出碼）的問題'],
        改进: ['測試結果會寫入 CI 的步驟摘要，打開執行記錄就能看到框架與退出碼，不用翻日誌'],
    },
    {
        版本: '0.5.0',
        日期: '2026-12-08',
        新增: [
            '新增畫布層級檢查：依賴的作業不存在、畫布上沒有任何作業、多個積木產生同一個作業，都會在預覽欄提示',
            '時間閘刀的基準時間已經過去時會給出提醒，避免設定出永遠不會成立的條件',
            '更新公告隨介面語言切換（簡體 / 繁體 / 英文 / 日文）',
        ],
        修复: [
            '修復「依賴的作業」填入不存在的 id 時只在主控台警告、介面上看不到的問題',
        ],
        改进: [
            '依賴錯誤現在會直接標紅對應積木，並列出可用的作業 id',
        ],
    },
    {
        版本: '0.4.2',
        日期: '2026-12-08',
        新增: [
            '設定診斷：積木填錯會立刻標紅，右側預覽欄頂部列出具體問題，不用等 CI 跑到線上才發現',
            '「成品校驗」「契約對應」「追根溯源」新增「安裝依賴」選項（pnpm / npm / yarn / bun / pip / uv / 自訂）',
            '作業積木新增「依賴的作業」欄位，可直接指定依賴，留空則依照畫布順序自動串行',
        ],
        修复: [
            '修復「時間閘刀」以門禁形式使用時只輸出一行提示、實際什麼都沒檢查的問題',
            '修復「檔案 → 從範本新建」在沒有範本時顯示 undefined 的問題',
            '修復部分編輯器範本／解析相關的型別錯誤',
        ],
        改进: [
            '校驗類積木單獨執行時不再因為缺少依賴而失敗：可依需求在同一步裡先安裝依賴',
            'YAML 匯入會把作業依賴寫進「依賴的作業」，再次產生時依賴關係不會遺失',
        ],
    },
    {
        版本: '0.4.1',
        日期: '2026-12-08',
        新增: [],
        修复: [
            '修復作業之間沒有依賴關係、會並行執行的問題',
            '修復積木上明確宣告的依賴不生效的問題，現在會正確寫入 YAML 的 needs',
            '修復依賴不存在的作業時產生無效 YAML 的問題',
            '修復 YAML 匯入時作業順序未依依賴排列、導致重新產生順序錯亂的問題',
        ],
        改进: ['作業也可以明確依賴條件作業和判定作業，用於精確控制執行順序'],
    },
    {
        版本: '0.4.0',
        日期: '2026-12-07',
        新增: [
            '雙向同步：支援把 GitHub Actions YAML 逆向轉換回積木圖紙',
            '「檔案 → 從 YAML 匯入…」可貼上 YAML 或選擇 .yml 檔案，匯入前先預覽',
            '匯入結果帶往返核對：還原後的積木重新產生的 YAML 會與原文比對',
            '支援把解析出的積木圖紙匯出為 JSON，便於保存與版本管理',
        ],
        修复: ['補齊 CI 日誌相關文案，修復由此引發的型別錯誤', '修復部分語言包缺少欄位導致建置檢查錯誤的問題'],
        改进: ['無法逐一還原的步驟會以文字方塊保留原始指令，不會默默遺失資料'],
    },
    {
        版本: '0.3.1',
        日期: '2026-10-05',
        新增: ['說明選單新增「更新公告」', '快速鍵面板補充 Esc 關閉彈窗的說明'],
        修复: [
            '修復「說明 → 快速鍵」面板空白、清單不顯示的問題',
            '修復子選單沒有對齊到各自選單按鈕的問題',
            '修復子選單與按鈕之間缺少間距的問題',
        ],
        改进: ['左側積木預覽面板不再隨畫布縮放變大變小', '新增繁中、英文、日文對應文案'],
    },
    {
        版本: '0.3.0',
        日期: '2026-09-29',
        新增: ['支援載入外部積木並在沙箱中隔離執行', '新增繁體中文與日文介面', '選單列支援鍵盤快速鍵'],
        修复: [],
        改进: ['二創積木載入面板的互動與提示更清晰'],
    },
    {
        版本: '0.2.0',
        日期: '2026-09-26',
        新增: ['選單列樣式調整，左上角新增組織 logo', '關於畫面新增出品方詳情', '支援從範本新建工作流'],
        修复: [],
        改进: [],
    },
];

const enUS: 本地化更新条目[] = [
    {
        版本: '0.7.2',
        日期: '2026-12-30',
        新增: [
            'New CircleCI platform: generates .circleci/config.yml (jobs / workflows / requires)',
            'New "Deploy to SSH" block: deploy build output to your own server over SSH / rsync',
        ],
        修复: [],
        改进: [
            'Blocks can now be collapsed / expanded: right-click a block to fold it into a one-line summary, right-click again to expand',
            '"View → Collapse All / Expand All" now actually works (previously clicking did nothing)',
        ],
    },
    {
        版本: '0.7.1',
        日期: '2026-12-27',
        新增: [
            'New template "Java SpringBoot project": supports JDK 17 + Maven build + JUnit test + report upload',
            'The "New from template" menu now lists Java SpringBoot and the math-modelling template',
        ],
        修复: [],
        改进: [
            'Time Gate and Count Gate now expose two branches: "On Pass" / "On Fail"',
            'Workflow Condition is now structured as "Judge workflow" + "On Success" / "On Failure"',
            'Placing several blocks of the same kind (e.g. an email in each branch) no longer overwrites each other — duplicate job ids are de-duplicated',
        ],
    },
    {
        版本: '0.7.0',
        日期: '2026-12-24',
        新增: [
            'New "Email Notification" block: send an email after the pipeline finishes; multiple addresses, one per line (commas / semicolons also work)',
            'New "Deploy to GitLab" block: native GitLab Pages or generic Pages (push to target branch)',
            'New "Deploy to Gitee" block: push build output to the Gitee Pages branch',
        ],
        修复: [],
        改进: [
            'Email addresses are de-duplicated and format-checked; invalid addresses are highlighted in red',
            'Deployment blocks support an environment and environment URL, like GitHub Pages',
        ],
    },
    {
        版本: '0.6.0',
        日期: '2026-12-20',
        新增: [
            'Nine new languages: Korean, English (UK), French, German, Italian, Spanish, Portuguese (Portugal / Brazil) and Arabic (Saudi Arabia)',
            'The language dropdown now lists 15 languages, switching applies immediately',
            'Each language has its own default timezone (e.g. Korean UTC+09:00, French UTC+01:00, Arabic UTC+03:00)',
        ],
        修复: [],
        改进: [
            'Blockly built-in UI text follows the selected language too',
            'The 9 new translations mirror the English structure key by key, so nothing is left untranslated',
        ],
    },
    {
        版本: '0.5.4',
        日期: '2026-12-20',
        新增: [
            'GitLab CI support: generates .gitlab-ci.yml with workflow:rules, needs and artifacts.reports.dotenv',
            'Gitee Go support: generates .workflow/*.yml pipelines with built-in checkout / build@nodejs steps',
            'New CI Platform dropdown in the top bar switches the preview between GitHub Actions / GitLab CI / Gitee Go in real time',
            'Gitee Go added to File → Export as; GitLab CI export is wired up too',
        ],
        修复: ['Fixed Google-style "not implemented" alert when exporting GitLab / Gitee'],
        改进: [
            'The platform choice is remembered in local storage',
            'Export file names follow the platform: workflow name for GitHub, .gitlab-ci suffix for GitLab, .workflow suffix for Gitee',
        ],
    },
    {
        版本: '0.5.3',
        日期: '2026-12-11',
        新增: [
            'Appearance settings now let you edit all 37 colour tokens (top bar, canvas, toolbox, code preview, panels, status colours and more)',
            'Every colour has a picker and a text field for exact #rrggbb / rgba() values (grid and overlay support transparency)',
            'Modified tokens are marked, and can be restored individually or all at once',
        ],
        修复: [],
        改进: [
            'Colour overrides survive switching between light and dark themes',
            'The panel groups tokens by top bar / canvas & toolbox / code preview / panels & dialogs / status & accent',
        ],
    },
    {
        版本: '0.5.2',
        日期: '2026-12-10',
        新增: [
            'New Appearance settings (View → Appearance…): light, dark and follow-system themes',
            'Custom accent colour and canvas background, saved automatically',
            'All colours now use theme variables, so the menus, dialogs, code preview and block toolbox switch together',
        ],
        修复: ['Fixed the canvas grid keeping the old colour after switching themes'],
        改进: ['Theme changes fade smoothly instead of flashing', 'Button text colour adapts to the accent colour for readability'],
    },
    {
        版本: '0.5.1',
        日期: '2026-12-09',
        新增: [
            'New "Test Report" block: pick a framework (Vitest / Jest / Mocha / Pytest / JUnit / Go / Rust and more) '
            + 'and it generates the right command, then uploads JUnit / JSON reports and coverage',
            'New one-click launchers in the project root: start.bat on Windows, start.sh on Linux and '
            + 'start.command on macOS (double-clickable). They check the environment, install dependencies, '
            + 'regenerate the block index and start the editor',
        ],
        修复: ['Fixed: block steps had no id, so later steps could not reference their outputs (such as the test exit code)'],
        改进: ['Test results are written to the CI step summary, so the framework and exit code are visible without digging through logs'],
    },
    {
        版本: '0.5.0',
        日期: '2026-12-08',
        新增: [
            'Canvas-level checks: missing dependency jobs, a canvas with no jobs, and blocks that would create the same job are now reported',
            'Warns when a time gate uses a base time that is already in the past',
            'Release notes now follow the interface language (Chinese / English / Japanese)',
        ],
        修复: ['Fixed: an unknown dependency id only produced a console warning and was never shown in the UI'],
        改进: ['Dependency errors now highlight the block and list the available job ids'],
    },
    {
        版本: '0.4.2',
        日期: '2026-12-08',
        新增: [
            'Configuration diagnostics: invalid blocks turn red immediately and the issues are listed above the preview',
            'Test / Contract / Provenance blocks gained an "Install dependencies" option (pnpm / npm / yarn / bun / pip / uv / custom)',
            'Job blocks gained a "Depends on" field; leave it empty to chain jobs in canvas order',
        ],
        修复: [
            'Fixed: Time Gate used as a gate only printed a message and checked nothing',
            'Fixed: "New from template" showed undefined when no templates exist',
        ],
        改进: ['Validation blocks no longer fail when run on their own: dependencies can be installed in the same step'],
    },
    {
        版本: '0.4.1',
        日期: '2026-12-08',
        新增: [],
        修复: [
            'Fixed: jobs ran in parallel instead of honoring their order',
            'Fixed: explicitly declared dependencies were ignored; they are now written to needs',
            'Fixed: invalid YAML was generated when depending on a missing job',
        ],
        改进: ['Jobs can depend on conditional and judged jobs for precise ordering'],
    },
    {
        版本: '0.4.0',
        日期: '2026-12-07',
        新增: [
            'Two-way sync: convert GitHub Actions YAML back into a block drawing',
            'File → Import from YAML… accepts pasted YAML or a .yml file with a preview',
            'Round-trip check compares the regenerated YAML with the original',
            'Export the resulting block drawing as JSON',
        ],
        修复: ['Added missing CI log strings and fixed the related type errors'],
        改进: ['Steps that cannot be mapped are kept as notes so nothing is silently lost'],
    },
    {
        版本: '0.3.1',
        日期: '2026-10-05',
        新增: ['Help → Release Notes', 'Shortcut dialog explains Esc and shows key caps'],
        修复: ['Fixed the blank Shortcuts dialog', 'Fixed submenus that were not aligned with their menu buttons'],
        改进: ['The block preview panel no longer scales with the canvas'],
    },
    {
        版本: '0.3.0',
        日期: '2026-09-29',
        新增: ['Load external blocks and run them in a sandbox', 'Traditional Chinese and Japanese UI', 'Keyboard shortcuts for the menu bar'],
        修复: [],
        改进: ['Clearer feedback in the external-block panel'],
    },
    {
        版本: '0.2.0',
        日期: '2026-09-26',
        新增: ['New menu bar styling with an organisation logo', 'Vendor details in the About dialog', 'Create workflows from templates'],
        修复: [],
        改进: [],
    },
];

const jaJP: 本地化更新条目[] = [
    {
        版本: '0.7.2',
        日期: '2026-12-30',
        新增: [
            'CircleCI プラットフォームを追加：.circleci/config.yml（jobs / workflows / requires）を生成',
            '「SSH にデプロイ」ブロックを追加：SSH / rsync でビルド成果物を自前のサーバーへデプロイ',
        ],
        修复: [],
        改进: [
            'ブロックを折りたたみ / 展開できるようになりました：ブロックを右クリックすると 1 行の要約に折りたためます',
            '「表示 → すべてのブロックを折りたたむ / すべてのブロックを展開」が実際に動作するようになりました（これまではクリックしても反応しませんでした）',
        ],
    },
    {
        版本: '0.7.1',
        日期: '2026-12-27',
        新增: [
            '新テンプレート「Java SpringBoot プロジェクト」：JDK 17 + Maven ビルド + JUnit テスト + テストレポートのアップロードに対応',
            '「テンプレートから新規作成」メニューに Java SpringBoot と数学モデリングのテンプレートが並びました',
        ],
        修复: [],
        改进: [
            'タイムゲートとカウントゲートが「成功時に実行」/「失敗時に実行」の 2 分岐になりました',
            'ワークフロー条件が「ワークフロー判定」+「成功時に実行」/「失敗時に実行」の構成になりました',
            '同じ種類のブロックを複数置いても（成功/失敗分岐にメール通知を 1 つずつなど）上書きされず、ジョブ id が自動で重複排除されます',
        ],
    },
    {
        版本: '0.7.0',
        日期: '2026-12-24',
        新增: [
            '「メール通知」ブロックを追加：パイプライン終了後にメールを送信。複数アドレスを 1 行に 1 つ入力（カンマ・セミコロン区切りも可）',
            '「GitLab にデプロイ」ブロックを追加：GitLab Pages ネイティブ公開と汎用 Pages（対象ブランチへプッシュ）の 2 方式',
            '「Gitee にデプロイ」ブロックを追加：ビルド成果物を Gitee Pages ブランチへプッシュ',
        ],
        修复: [],
        改进: [
            'メールアドレスは自動的に重複除去・形式チェックされ、不正なアドレスは赤く表示されます',
            'デプロイブロックで環境と環境 URL を入力できます（GitHub Pages と同様）',
        ],
    },
    {
        版本: '0.6.0',
        日期: '2026-12-20',
        新增: [
            '9 言語を追加：韓国語、英語（イギリス）、フランス語、ドイツ語、イタリア語、スペイン語、ポルトガル語（ポルトガル / ブラジル）、アラビア語（サウジアラビア）',
            '言語ドロップダウンが 15 言語になり、切り替えは即時反映されます',
            '各言語にデフォルトのタイムゾーンがあります（韓国語 UTC+09:00、フランス語 UTC+01:00、アラビア語 UTC+03:00 など）',
        ],
        修复: [],
        改进: [
            'Blockly 本体の UI テキストも選択言語に追従します',
            '新しい 9 言語の翻訳は英語版とキー単位で一致しており、未翻訳はありません',
        ],
    },
    {
        版本: '0.5.4',
        日期: '2026-12-20',
        新增: [
            'GitLab CI に対応：workflow:rules、needs、artifacts.reports.dotenv を使った .gitlab-ci.yml を生成',
            'Gitee Go に対応：checkout / build@nodejs などの組み込みステップを含む .workflow/*.yml を生成',
            'トップバーに「CI プラットフォーム」ドロップダウンを追加し、プレビューを GitHub Actions / GitLab CI / Gitee Go でリアルタイムに切り替え',
            '「ファイル → 名前を付けてエクスポート」に Gitee Go を追加。GitLab CI のエクスポートも対応',
        ],
        修复: ['GitLab / Gitee のエクスポート時に「未実装」と表示される問題を修正'],
        改进: [
            'プラットフォームの選択はローカルに保存され、次回起動時に復元されます',
            'エクスポート時のファイル名はプラットフォームに応じて変わります',
        ],
    },
    {
        版本: '0.5.3',
        日期: '2026-12-11',
        新增: [
            '外観設定で全 37 個の色パラメーターを変更できるようになりました（トップバー、キャンバス、ツールボックス、コードプレビュー、パネル、状態色など）',
            '各色はカラーピッカーまたはテキスト欄から #rrggbb / rgba() を直接入力できます（グリッドとオーバーレイは透過に対応）',
            '変更した項目には印が付き、個別またはまとめて既定に戻せます',
        ],
        修复: [],
        改进: [
            '色の上書きはライト / ダークテーマそれぞれで有効のまま維持されます',
            '外観パネルはトップバー / キャンバスとツールボックス / コードプレビュー / パネルとダイアログ / 状態とアクセントで分類されます',
        ],
    },
    {
        版本: '0.5.2',
        日期: '2026-12-10',
        新增: [
            '外観設定を追加（表示 → 外観設定…）：ライト / ダーク / システムに合わせる',
            'アクセントカラーとキャンバス背景色をカスタマイズ可能。設定は自動保存されます',
            '全画面の色をテーマ変数に統一し、メニュー・ダイアログ・コードプレビュー・ブロックツールボックスが連動して切り替わります',
        ],
        修复: ['テーマ切り替え後もキャンバスのグリッド色が古いままになる問題を修正'],
        改进: ['テーマ切り替えが滑らかになり、白いちらつきがなくなりました', 'ボタンの文字色はアクセントカラーに応じて自動調整されます'],
    },
    {
        版本: '0.5.1',
        日期: '2026-12-09',
        新增: [
            '「テストレポート」ブロックを追加：フレームワーク（Vitest / Jest / Mocha / Pytest / JUnit / Go / Rust など）を選ぶと'
            + 'コマンドを自動生成し、JUnit / JSON レポートとカバレッジをアップロードします',
            'プロジェクト直下にワンクリック起動スクリプトを追加：Windows は start.bat、Linux は start.sh、'
            + 'macOS は start.command（ダブルクリック可）。環境確認・依存関係のインストール・ブロック索引の生成・エディタ起動を自動で行います',
        ],
        修复: ['ブロックのステップに id が無く、後続ステップから出力（テストの終了コードなど）を参照できない問題を修正'],
        改进: ['テスト結果を CI のステップサマリーに出力し、ログを遡らずにフレームワークと終了コードを確認できます'],
    },
    {
        版本: '0.5.0',
        日期: '2026-12-08',
        新增: [
            'キャンバス全体のチェックを追加：依存先のジョブが無い、ジョブが 1 つも無い、同じジョブを複数のブロックが生成する、をプレビューに表示',
            '時間ゲートの基準時刻が過去の場合に警告します',
            'リリースノートが表示言語に追従します（中国語 / 英語 / 日本語）',
        ],
        修复: ['存在しない依存 id がコンソール出力だけで、画面に表示されない問題を修正'],
        改进: ['依存エラーは該当ブロックを赤枠で示し、利用可能なジョブ id も表示します'],
    },
    {
        版本: '0.4.2',
        日期: '2026-12-08',
        新增: [
            '設定診断：入力ミスのあるブロックが即座に赤枠になり、問題がプレビュー上部に表示されます',
            'テスト / コントラクト / 来歴の各ブロックに「依存関係をインストール」オプションを追加',
            'ジョブブロックに「依存するジョブ」欄を追加。空欄ならキャンバス順に直列実行',
        ],
        修复: ['時間ゲートをゲートとして使うと何も検査しなかった問題を修正'],
        改进: ['検証系ブロックを単体で使っても依存不足で失敗しなくなりました'],
    },
    {
        版本: '0.4.1',
        日期: '2026-12-08',
        新增: [],
        修复: ['ジョブが並列実行されていた問題を修正', '明示的な依存が反映されない問題を修正', '存在しないジョブへの依存で不正な YAML が生成される問題を修正'],
        改进: ['条件ジョブや判定ジョブにも依存できるようになりました'],
    },
    {
        版本: '0.4.0',
        日期: '2026-12-07',
        新增: ['双方向同期：GitHub Actions YAML をブロック図に逆変換', '「ファイル → YAML からインポート」でプレビュー付き取り込み', '往復チェックで再生成した YAML を原文と比較', 'ブロック図の JSON 書き出し'],
        修复: ['CI ログ関連の文言不足と型エラーを修正'],
        改进: ['再現できない手順はテキストとして保持し、黙って失われないようにしました'],
    },
    {
        版本: '0.3.1',
        日期: '2026-10-05',
        新增: ['ヘルプ → リリースノートの追加', 'ショートカット画面に Esc の説明を追加'],
        修复: ['ショートカット画面が真っ白になる問題を修正', 'サブメニューが親ボタンに揃わない問題を修正'],
        改进: ['左側のブロックプレビューがキャンバスのズームに影響されなくなりました'],
    },
    {
        版本: '0.3.0',
        日期: '2026-09-29',
        新增: ['外部ブロックの読み込みとサンドボックス実行', '繁体字中国語と日本語の UI', 'メニューのキーボードショートカット'],
        修复: [],
        改进: ['外部ブロックパネルのフィードバックを改善'],
    },
    {
        版本: '0.2.0',
        日期: '2026-09-26',
        新增: ['メニューバーのデザイン調整と組織ロゴ', 'バージョン情報に提供元を追加', 'テンプレートからのワークフロー作成'],
        修复: [],
        改进: [],
    },
];

const 表: Record<语言, 本地化更新条目[]> = {
    'zh-CN': zhCN,
    'zh-HK': zhHant,
    'zh-MO': zhHant,
    'zh-TW': zhHant,
    'en-US': enUS,
    'en-GB': enUS,
    'ja-JP': jaJP,
    // 新增语言暂时复用英文公告（后续可各自翻译）
    'ko-KR': enUS,
    'fr-FR': enUS,
    'de-DE': enUS,
    'it-IT': enUS,
    'es-ES': enUS,
    'pt-PT': enUS,
    'pt-BR': enUS,
    'ar-SA': enUS,
};

/** 取当前语言的更新公告；找不到时回退到简体中文 */
export function 取更新公告(语言: string): 本地化更新条目[] {
    return 表[语言 as 语言] ?? zhCN;
}
