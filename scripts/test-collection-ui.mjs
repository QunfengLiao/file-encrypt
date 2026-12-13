import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const require = createRequire(new URL('../desktop-client/package.json', import.meta.url));
const { chromium, _electron } = require(process.env.MEDILINK_PLAYWRIGHT_PATH || 'playwright');
const site = 'http://localhost:3000';

// 在实际页面上验证分页。用确定的行数覆盖整页边界，不依赖或修改演示库。
test('资料与共享列表分页', async t => {
    const browser = await chromium.launch({ executablePath: process.env.MEDILINK_CHROME_PATH });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, reducedMotion: 'no-preference' });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.context().addCookies([{ name: 'login_token', value: 'collection-test', url: site }]);
    const files = Array.from({ length: 41 }, (_, i) => ({
        fileId: String(i + 1), filename: '资料' + (i + 1) + '.txt', fileType: 11,
        fileSizeDesc: i === 32 ? '1 MB' : (i + 1) + ' KB'
    }));
    const requests = [];
    await page.route('http://127.0.0.1:8082/**', route => {
        const req = route.request(), url = new URL(req.url());
        let data = [];
        if (url.pathname === '/user/') data = { username: 'doctor', role: 'user', rootFileId: 'root', attributes: [] };
        if (url.pathname === '/files' && url.searchParams.get('parentId') === 'root'
            && url.searchParams.get('fileTypes') === '-1') data = files;
        if (url.pathname === '/file/breadcrumbs') data = [{ id: 'root', name: '病例资料库' }, { id: '1', name: '空文件夹' }];
        if (url.pathname === '/file/search') data = files.filter(row => row.filename.includes(url.searchParams.get('keyword')));
        if (url.pathname === '/privacy/grants') {
            const input = req.postDataJSON();
            requests.push(input);
            const start = Number(input.beforeId || 0);
            data = files.slice(0, 40).map(file => ({ id: file.fileId, shareCode: 'EMR-' + file.fileId, versionNo: 1 }))
                .filter(row => row.shareCode.includes(input.query)).slice(start, start + input.pageSize);
        }
        return route.fulfill({ json: { code: 0, data } });
    });
    const table = page.locator('.collection-table');
    const rows = table.locator('tbody tr');
    const next = table.getByRole('button', { name: '下一页' });
    const previous = table.getByRole('button', { name: '上一页' });
    const checkEmpty = async variant => {
        const state = page.locator('main .friendly-state[data-state="' + variant + '"]');
        const art = state.getByRole('button', { name: '播放插画动画' });
        await art.click();
        await art.locator('svg.is-greeted').waitFor();
        assert.ok(await art.evaluate(el => el.getAnimations({ subtree: true }).some(a => a.animationName && a.playState === 'running')));
        assert.equal(await page.locator('main .collection-footer, main .el-table').count(), 0);
    };
    const fitsWindow = () => page.waitForFunction(() => {
        const panel = document.querySelector('.legacy-panel');
        const wrap = panel?.querySelector('.el-table__body-wrapper .el-scrollbar__wrap');
        if (!wrap || !panel.querySelector('.collection-footer')) return false;
        const gap = innerHeight - panel.getBoundingClientRect().bottom;
        return gap >= 0 && gap < 60 && wrap.scrollHeight <= wrap.clientHeight + 1;
    });

    await page.goto(site + '/files');
    await fitsWindow();
    const small = await rows.count();
    await page.setViewportSize({ width: 1920, height: 1080 });
    await fitsWindow();
    assert.ok(await rows.count() > small);
    await table.locator('.el-select').click();
    await page.getByRole('option', { name: '10 条/页', exact: true }).click();
    await rows.first().locator('.el-checkbox').click();
    await page.locator('.selection-actions').waitFor();
    await next.click();
    await page.locator('.selection-actions').waitFor({ state: 'detached' });
    assert.match(await rows.first().innerText(), /资料11\.txt/);
    const name = table.getByText('文件名', { exact: true });
    await name.click();
    await name.click();
    assert.match(await rows.first().innerText(), /资料41\.txt/);
    assert.ok(await previous.isDisabled());
    const size = table.getByText('大小', { exact: true });
    await size.click();
    await size.click();
    assert.match(await rows.first().innerText(), /资料33\.txt/);
    await next.click();
    const search = page.getByRole('textbox', { name: '搜索会诊资料' });
    await search.fill('资料35');
    await search.press('Enter');
    await table.getByText('共 1 条').waitFor();
    assert.ok(await previous.isDisabled() && await next.isDisabled());

    await page.goto(site + '/shares');
    await next.click();
    await rows.first().getByText('EMR-21', { exact: true }).waitFor();
    assert.equal(requests.at(-1).beforeId, '20');
    assert.ok(await next.isDisabled(), '恰好两页时不应出现空白第三页');
    await previous.click();
    await rows.first().getByText('EMR-1', { exact: true }).waitFor();
    assert.ok(await previous.isDisabled());

    // 只检查条数会漏掉行仍在 DOM 中、表头和单元格却都塌陷的情况。
    files.length = 20;
    Object.assign(files[0], { filename: '空文件夹', fileType: 0 });
    await page.goto(site + '/files');
    await fitsWindow();
    assert.equal(await rows.count(), 12);
    await next.click();
    const checkLastPage = async () => {
        await rows.first().getByText('资料13.txt').waitFor();
        await rows.last().getByText('资料20.txt').waitFor();
        assert.equal(await rows.count(), 8);
        assert.ok(await name.isVisible());
        assert.ok(await rows.evaluateAll(list => list.every(row => row.getBoundingClientRect().height > 0)));
        assert.ok(await next.isDisabled());
    };
    await checkLastPage();
    // 在 Vite 测试页模拟一次列注册丢失，验证分页组件会恢复当前页。
    await table.locator('.el-table').evaluate(el => {
        const store = el.__vueParentComponent.setupState.store;
        store.states._columns.value = [];
        store.updateColumns();
    });
    await checkLastPage();
    await search.fill('无此资料');
    await search.press('Enter');
    await checkEmpty('search');
    await page.getByRole('button', { name: '清空搜索' }).click();
    await rows.first().getByText('空文件夹').click();
    await checkEmpty('folder');
    files.length = 0;
    for (const [path, variant] of [['/files', 'files'], ['/docs', 'documents'], ['/imgs', 'images'],
        ['/videos', 'video'], ['/musics', 'audio'], ['/recycles', 'recycle'], ['/shares', 'outgoing'],
        ['/shares?tab=file', 'outgoing'], ['/sharesToMe?tab=file', 'incoming']]) {
        await page.goto(site + path);
        await checkEmpty(variant);
    }
    assert.deepEqual(errors, []);
});

const screenshotDir = process.env.MEDILINK_UI_SAMPLE_DIR;
async function capture(page, state) {
    if (!screenshotDir) return;
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    await page.screenshot({ path: screenshotDir + '/' + state + '-' + page.viewportSize().width + '.png', timeout: 20000 });
}

// 样板可切换到真实桌面壳。每次都隔离账号缓存、配置和密钥目录。
const releasesURL = 'https://api.github.com/repos/QunfengLiao/file-encrypt/releases/latest';
async function samplePage(t, { checkUpdate = false } = {}) {
    let page;
    if (process.env.MEDILINK_UI_ELECTRON === '1') {
        const client = fileURLToPath(new URL('../desktop-client', import.meta.url));
        const home = await mkdtemp(path.join(tmpdir(), 'medilink-ui-sample-'));
        const env = { ...process.env, MEDILINK_CLIENT_HOME: home, MEDILINK_CLIENT_DATA: path.join(home, 'profile'),
            MEDILINK_DOWNLOADS: path.join(home, 'sample-downloads'), MEDILINK_DEVTOOLS: '0' };
        delete env.ELECTRON_RUN_AS_NODE;
        let app;
        t.after(async () => {
            await app?.close();
            if (path.dirname(home) === path.resolve(tmpdir())) await rm(home, { recursive: true, force: true, maxRetries: 4 });
        });
        // 固定测试窗口的像素比例，避免 Windows 125% 缩放把 901 CSS px 取整成 902。
        app = await _electron.launch({ executablePath: require('electron'), args: ['--force-device-scale-factor=1', client], cwd: client, env });
        // 仅替换隔离实例的目录选择器，下载配置仍走实际 IPC 和临时配置目录。
        await app.evaluate(({ dialog }, folder) => {
            dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [folder] });
        }, path.join(home, 'sample-exports'));
        page = await app.firstWindow();
        await page.waitForURL(url => url.origin === site && url.pathname === '/login');
        assert.ok(await page.evaluate(() => Boolean(window.CPABEAPI)));
    } else {
        const browser = await chromium.launch({ executablePath: process.env.MEDILINK_CHROME_PATH });
        t.after(() => browser.close());
        page = await browser.newPage({ reducedMotion: 'no-preference' });
        await page.addInitScript(() => {
            window.CPABEAPI = { schemeOneHistory: async () => [] };
            let folder = 'sample-downloads';
            window.configAPI = { getConfig: async () => folder, updateConfig: async (_, value) => { folder = value; } };
            window.fileAPI = { selectFolder: async () => 'sample-exports' };
        });
    }
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => {
        const url = new URL(request.url());
        if (checkUpdate && url.href === releasesURL) return;
        if (/^https?:/.test(url.protocol) && !['localhost', '127.0.0.1'].includes(url.hostname)) errors.push(url.origin);
    });
    t.after(() => assert.deepEqual(errors, []));
    await page.context().addCookies([{ name: 'login_token', value: 'sample-test', url: site }]);
    const attributes = [['姓名', '陈明'], ['医院', '云州市中心医院'], ['科室', '心血管内科'], ['职称', '主治医师'],
        ['职称', '副主任医师'], ['职称', '主任医师'], ['职称', '住院医师'], ['医院', '海川大学附属第一医院']]
        .map(([attributeName, attributeValue], i) => ({ attributeId: String(i + 1), attributeName, attributeValue }));
    const examples = [
        ['联合会诊 · 随访资料', 0, '—'], ['转诊病历摘要.pdf', 5, '1.8 MB'], ['十二导联心电图.png', 7, '860 KB'],
        ['心脏超声检查报告.docx', 4, '376 KB'], ['门诊随访记录.xlsx', 3, '95 KB'], ['多学科会诊纪要.txt', 6, '28 KB'],
        ['超声影像片段.mp4', 9, '16.4 MB'], ['影像检查资料.zip', 2, '12 MB'], ['远程会诊录音.wav', 8, '6.1 MB']
    ];
    const files = Array.from({ length: 35 }, (_, i) => {
        const [filename, fileType, fileSizeDesc] = examples[i] || ['会诊记录 ' + (i + 1) + '.pdf', 5, '136 KB'];
        return { filename, fileType, fileSizeDesc, folderFlag: fileType === 0 ? 1 : 0, fileId: String(i + 1), updateTime: Date.UTC(2026, 11, 12, 7, 28) - i * 7242000 };
    });
    const context = { version: { status: 'VALID' }, appointments: [['云州市中心医院', '心血管内科', '主治医师']] };
    const responses = { '/user/': { username: 'doctor', role: 'user', rootFileId: 'root', attributes: attributes.slice(0, 4) },
        '/privacy/archive': { records: [], grants: [], dictionary: [], hospitals: [] },
        '/files': files, '/user/attribute/list': attributes, '/privacy/appointment-requests': context,
        '/privacy/keys': context.version, '/privacy/grants?reader': { empty: true } };
    await page.route('http://127.0.0.1:8082/**', route => {
        const url = new URL(route.request().url());
        return route.fulfill({ json: { code: 0, data: responses[url.pathname + url.search] || responses[url.pathname] || [] } });
    });
    return page;
}

const sizes = [[1366, 768], [1920, 1080], [1024, 768], [900, 768], [901, 768], [1150, 768], [390, 844]];
const frame = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
async function openLibrary(page, width, height) {
    await page.setViewportSize({ width, height });
    await page.goto(site + '/files');
    await page.locator('tbody tr').first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    await frame(page);
    assert.deepEqual(await page.evaluate(() => [innerWidth, innerHeight]), [width, height]);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}

test('资料库勾选、取消和翻页全程表头零位移，纯键盘可用批量栏', async t => {
    const page = await samplePage(t);
    const rows = page.locator('.collection-table tbody tr');
    const bar = page.getByRole('group', { name: '批量操作' });
    const first = rows.first().getByRole('checkbox');
    const next = page.getByRole('button', { name: '下一页' });
    const active = locator => locator.evaluate(el => el === document.activeElement);
    const action = name => bar.getByRole('button', { name, exact: true });
    const waitClosed = () => bar.waitFor({ state: 'detached' });
    for (const [width, height] of sizes) {
        await openLibrary(page, width, height);
        if ([1366, 390, 1920, 1024].includes(width)) await capture(page, 'library');
        const initial = await page.evaluate(() => {
            const table = document.querySelector('.collection-table .el-table');
            const origin = table.getBoundingClientRect().top;
            window.displacement = 0;
            const sample = () => {
                const delta = Math.abs(table.getBoundingClientRect().top - origin);
                window.displacement = Math.max(window.displacement, delta);
                window.frame = requestAnimationFrame(sample);
            };
            sample();
            return origin;
        });
        await rows.first().locator('.el-checkbox').click();
        await bar.waitFor();
        await frame(page);
        assert.equal(await bar.locator('.rename-button-content').count(), 1);
        await page.waitForFunction(() => document.querySelector('.selection-actions')?.getBoundingClientRect().bottom <= document.querySelector('.collection-footer')?.getBoundingClientRect().top);
        if ([1366, 390, 1920, 1024].includes(width)) await capture(page, 'selection');
        assert.ok(await bar.evaluate(el => {
            const rect = el.getBoundingClientRect();
            const table = document.querySelector('.collection-table .el-table').getBoundingClientRect();
            const footer = document.querySelector('.collection-footer').getBoundingClientRect();
            return rect.left >= 0 && rect.right <= innerWidth && rect.top >= table.bottom - 1 && rect.bottom <= footer.top + 2;
        }), width + ' 胶囊应居于表体与分页之间');
        await rows.nth(1).locator('.el-checkbox').click();
        await bar.getByText('已选 2 项').waitFor();
        assert.equal(await bar.locator('.rename-button-content').count(), 0);
        await action('取消选择').click();
        await waitClosed();
        assert.ok(await active(first));

        // 从行复选框依次用空格、Tab、Enter 和 Esc，不调用任何批量业务接口。
        await page.keyboard.press('Space');
        await bar.waitFor();
        await page.keyboard.press('Tab');
        assert.ok(await active(action('安全共享')));
        await page.keyboard.press('Tab');
        assert.ok(await active(action('下载')));
        await page.keyboard.press('Tab');
        if (await action('更多操作').isVisible()) {
            assert.ok(await active(action('更多操作')));
            await page.keyboard.press('Enter');
            await page.keyboard.press('Tab');
            if (width === 390) await capture(page, 'more');
        }
        for (const label of ['重命名', '复制到', '移动到', '删除', '取消选择']) {
            assert.ok(await active(action(label)), '键盘焦点应到达' + label);
            if (label !== '取消选择') await page.keyboard.press('Tab');
        }
        await page.keyboard.press('Enter');
        await waitClosed();
        assert.ok(await active(first));
        await page.keyboard.press('Space');
        await bar.waitFor();
        await page.keyboard.press('Tab');
        await page.keyboard.press('Escape');
        await waitClosed();
        assert.ok(await active(first));
        await page.keyboard.press('Space');
        await bar.waitFor();
        await next.click();
        await waitClosed();
        await page.getByText('第 2 页', { exact: true }).waitFor({ state: 'attached' });
        assert.ok(!await first.isChecked());
        await frame(page);
        const delta = await page.evaluate(() => {
            cancelAnimationFrame(window.frame);
            return window.displacement;
        });
        t.diagnostic(width + '×' + height + ' 表头 y=' + initial + ' px，最大位移 ' + delta + ' px');
        assert.equal(delta, 0);
    }
});

test('批量操作统一使用悬浮栏，文件收发及回收站可键盘取消、翻页清空', async t => {
    const page = await samplePage(t);
    const data = Array.from({ length: 26 }, (_, i) => ({
        fileId: String(i + 1), shareId: String(i + 1), fileType: 5, shareStatus: 0,
        fileName: '会诊记录 ' + (i + 1) + '.pdf', filename: '会诊记录 ' + (i + 1) + '.pdf',
        createUser: '陈医生', createTime: Date.UTC(2026, 11, 12, 6) - i * 3600000
    }));
    for (const api of ['/shares', '/share/toMe', '/recycles']) {
        await page.route('http://127.0.0.1:8082' + api + '*', route => route.fulfill({ json: { code: 0, data } }));
    }
    const bar = page.getByRole('group', { name: '批量操作' });
    const table = page.locator('.collection-table .el-table');
    const first = table.locator('tbody tr').first().getByRole('checkbox');
    const top = () => table.evaluate(el => el.getBoundingClientRect().top);
    for (const [width, height] of [[1366, 768], [390, 844]]) {
        await page.setViewportSize({ width, height });
        for (const [path, label, search] of [
            ['/shares?tab=file', '撤销所选共享', '搜索发起的资料'],
            ['/sharesToMe?tab=file', '解密下载所选资料', '搜索收到的资料'],
            ['/recycles', '还原所选']
        ]) {
            await page.goto(site + path);
            await first.waitFor({ state: 'attached' });
            await page.evaluate(() => document.fonts.ready);
            await frame(page);
            const origin = await top();
            await first.press('Space');
            await bar.waitFor();
            const action = bar.getByRole('button', { name: label });
            await page.keyboard.press('Tab');
            assert.ok(await action.evaluate(el => el === document.activeElement), label);
            await frame(page);
            assert.equal(await top(), origin, path);
            if (search) assert.ok(await page.getByLabel(search).isVisible());
            if (label === '撤销所选共享') await capture(page, 'sent-selection');
            await page.keyboard.press('Escape');
            await bar.waitFor({ state: 'detached' });
            assert.ok(await first.evaluate(el => el === document.activeElement));
            await first.press('Space');
            await bar.waitFor();
            await page.getByRole('button', { name: '下一页' }).click();
            await bar.waitFor({ state: 'detached' });
            assert.equal(await first.isChecked(), false);
            assert.equal(await top(), origin, path);
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
            if (search) {
                await page.getByLabel(search).fill('记录 16.');
                await table.getByText('会诊记录 16.pdf', { exact: true }).waitFor();
                assert.equal(await table.locator('tbody tr').count(), 1);
            }
        }
    }
});

test('资料传输能查看进度、暂停、续传、重试和取消，预览保留公共页头', async t => {
    const page = await samplePage(t);
    await openLibrary(page, 1366, 768);
    await page.getByRole('button', { name: '查看资料传输任务' }).click();
    const panel = page.locator('.transfer-popover');
    await panel.locator('.friendly-state').waitFor();
    // 复用真实任务状态与操作，只替换上传器，避免实际读写文件。
    await page.evaluate(async () => {
        const { useTaskStore } = await import('/src/stores/task/index.js');
        const { default: { fileStatus } } = await import('/src/utils/common/index.js');
        window.taskCalls = [];
        const target = {};
        for (const op of ['pause', 'resume', 'bootstrap', 'cancel']) target[op] = () => window.taskCalls.push(op);
        for (const [filename, state, percentage] of [
            ['转诊报告.pdf', fileStatus.UPLOADING, 55], ['会诊影像.zip', fileStatus.FAIL, 0],
            ['门诊记录.txt', fileStatus.SUCCESS, 100]
        ]) {
            useTaskStore().add({ filename, status: state.code, statusText: state.text, percentage, target,
                uploadedSize: percentage + ' MB', fileSize: '100 MB', speed: state === fileStatus.UPLOADING ? '5 MB/s' : '—', timeRemaining: '9 秒' });
        }
    });
    const action = name => panel.getByRole('button', { name, exact: true });
    await action('暂停上传').waitFor();
    await capture(page, 'transfers');
    await page.mouse.move(0, 0);
    await panel.locator('.el-progress').first().focus();
    await page.getByText(/上传速度.*5 MB/).waitFor();
    await action('暂停上传').click();
    await action('继续上传').click();
    await action('重新上传').click();
    await action('取消上传').first().click();
    assert.deepEqual(await page.evaluate(() => window.taskCalls), ['pause', 'resume', 'bootstrap', 'resume', 'cancel']);
    assert.equal(await panel.getByText('转诊报告.pdf').count(), 0);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() => {
        const rect = document.querySelector('.transfer-popover').getBoundingClientRect();
        return rect.left >= 0 && rect.right <= innerWidth;
    });
    await capture(page, 'transfers');
    await page.goto(site + '/preview/iframe/example');
    await page.getByRole('link', { name: '医联 MediLink 首页' }).waitFor();
    assert.ok(await page.locator('.preview-header .pan-user-info').isVisible());
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

test('登录和异常页在日夜模式下保留品牌、键盘操作与返回入口', async t => {
    const page = await samplePage(t);
    await page.context().clearCookies();
    for (const [width, height, mode] of [[1366, 768, 'light'], [390, 844, 'dark']]) {
        await page.setViewportSize({ width, height });
        await page.goto(site + '/login');
        await page.evaluate(value => localStorage.setItem('medilink.ui.mode', value), mode);
        await page.reload();
        const login = page.getByRole('button', { name: '登录协作空间' });
        await login.waitFor();
        await page.evaluate(() => document.fonts.ready);
        assert.equal(await page.evaluate(() => document.documentElement.classList.contains('dark')), mode === 'dark');
        assert.ok(await page.locator('.login-identity').isVisible());
        assert.ok(await login.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight));
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await capture(page, 'login');
        for (const code of ['404', '500']) {
            await page.goto(site + '/' + code);
            const back = page.getByRole('button', { name: '返回协作空间' });
            await back.waitFor();
            await back.focus();
            if (code === '404') await capture(page, 'error');
            await page.keyboard.press('Enter');
            await login.waitFor();
        }
    }
});

test('共享弹窗先出现、加载禁用提交，重开忽略旧响应，失败可以重试', async t => {
    const page = await samplePage(t);
    const publish = page.getByRole('button', { name: '共享转诊病历' });
    const dialog = page.getByRole('dialog', { name: '共享转诊病历' });
    const loading = dialog.getByRole('status', { name: '正在加载' });
    const submit = dialog.getByRole('button', { name: '确认共享' });
    const patient = dialog.getByPlaceholder('输入院内患者号');
    const contextURL = '**/privacy/appointment-requests';
    const slow = async route => {
        await new Promise(resolve => setTimeout(resolve, 1000));
        await route.fallback();
    };
    for (const [width, height] of [[1366, 768], [390, 844]]) {
        await openLibrary(page, width, height);
        await page.route('**/user/attribute/list', slow, { times: 1 });
        await page.route(contextURL, slow, { times: 1 });
        await publish.evaluate(button => {
            button.addEventListener('click', () => {
                const start = performance.now();
                const observer = new MutationObserver(() => {
                    if (!document.querySelector('.referral-publish .dialog-loading')) return;
                    window.openTime = performance.now() - start;
                    observer.disconnect();
                });
                observer.observe(document.body, { childList: true, subtree: true });
            }, { capture: true, once: true });
        });
        await publish.click();
        await loading.waitFor();
        assert.ok(await submit.isDisabled());
        assert.equal(await dialog.getByText(/无有效任职/).count(), 0);
        const elapsed = await page.evaluate(() => window.openTime);
        t.diagnostic(width + ' px，点击至骨架挂载 ' + elapsed.toFixed(1) + ' ms，接口模拟延迟 1000 ms');
        assert.ok(elapsed < 1000);
        await capture(page, 'loading');
        await patient.waitFor();
        assert.ok(await submit.isEnabled());
        assert.ok(await submit.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight));
        await capture(page, 'form');
        await patient.fill('SAMPLE');
        await dialog.getByRole('button', { name: '关闭', exact: true }).last().click();
        await dialog.waitFor({ state: 'hidden' });
    }
    const old = Promise.withResolvers();
    await page.route(contextURL, async route => {
        await old.promise;
        await route.fulfill({ json: { code: 0, data: { version: { status: 'REVOKED' }, appointments: [] } } });
    }, { times: 1 });
    await publish.click();
    await loading.waitFor();
    await dialog.getByRole('button', { name: '关闭', exact: true }).last().click();
    await dialog.waitFor({ state: 'hidden' });
    await publish.click();
    await patient.waitFor();
    assert.equal(await patient.inputValue(), '');
    const late = page.waitForResponse(response => response.url().endsWith('/privacy/appointment-requests'));
    old.resolve();
    await (await late).finished();
    await frame(page);
    assert.ok(await submit.isEnabled() && await patient.isVisible());
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    await page.route(contextURL, route => route.fulfill({ json: { code: 1, message: '模拟加载失败' } }), { times: 1 });
    await publish.click();
    await dialog.getByText('模拟加载失败').waitFor();
    assert.ok(await submit.isDisabled());
    await dialog.getByRole('button', { name: '重新加载' }).click();
    await patient.waitFor();
    assert.ok(await submit.isEnabled());
});

test('导航与分段切换、改密和删除确认，减少动态效果时不弹跳', async t => {
    const page = await samplePage(t);
    await openLibrary(page, 390, 844);
    await page.getByRole('button', { name: '展开导航' }).click();
    await capture(page, 'sidebar');
    await page.getByRole('button', { name: '关闭导航' }).click({ position: { x: 335, y: 180 } });
    await page.locator('.collection-categories').getByText('医学图片').click();
    await page.waitForURL('**/imgs');
    await page.locator('.collection-categories .selected .tab-indicator').waitFor();
    await openLibrary(page, 1366, 768);
    await page.locator('.pan-user-info').click();
    await page.getByRole('menuitem', { name: '修改密码' }).click();
    const password = page.getByRole('dialog', { name: '修改密码' });
    await password.waitFor();
    await page.waitForFunction(() => document.activeElement === document.querySelector('.el-dialog input[autocomplete="current-password"]'));
    await capture(page, 'password');
    await page.keyboard.press('Escape');
    await password.waitFor({ state: 'hidden' });
    await page.locator('tbody tr').first().getByRole('button', { name: '删除' }).click();
    const message = page.locator('.el-message-box');
    await message.waitFor();
    await capture(page, 'confirm');
    await message.getByRole('button', { name: '取消' }).click();
    await message.waitFor({ state: 'hidden' });
    await page.getByRole('link', { name: '发起的共享' }).click();
    await page.locator('.nav-item.active .nav-indicator').waitFor();
    await page.getByText('文件共享', { exact: true }).click();
    await page.waitForURL('**/shares?tab=file');
    await page.locator('.share-tabs .is-active .tab-indicator').waitFor();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByRole('link', { name: '病例资料库' }).click();
    await page.getByRole('button', { name: '上传病历' }).waitFor();
    await page.getByText('普通文件', { exact: true }).click();
    await page.locator('tbody tr').first().locator('.el-checkbox').click();
    await frame(page);
    const batch = page.locator('.selection-actions');
    assert.ok(await batch.evaluate(el => {
        const style = getComputedStyle(el);
        return style.opacity === '1' && (style.transform === 'none' || new DOMMatrix(style.transform).isIdentity);
    }));
});

test('系统设置与底栏、共享选中态和工牌翻面', { timeout: 90000 }, async t => {
    const page = await samplePage(t);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const tools = page.locator('.sidebar-tools');
    const settings = page.getByRole('dialog', { name: '系统设置' });
    const close = async () => {
        await page.keyboard.press('Escape');
        await settings.waitFor({ state: 'hidden' });
    };
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto(site + '/sharesToMe');
    await page.getByText('还没有成功调阅的病历').waitFor();
    await capture(page, 'incoming');
    for (const name of ['接收的共享', '发起的共享']) {
        await page.getByRole('link', { name, exact: true }).click();
        for (const label of ['转诊病历', '文件共享']) {
            await page.locator('.share-tabs').getByText(label).click();
            const selected = page.locator('.share-tabs .is-active .el-radio-button__inner').filter({ hasText: label });
            await selected.locator('.tab-indicator').waitFor();
            await selected.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
            // 不能只检查 is-active。白色滑块需在整组文字下方，经过旁边的标签时也不能挡字。
            assert.deepEqual(await selected.evaluate(el => [
                getComputedStyle(el).color, getComputedStyle(el).isolation,
                getComputedStyle(el.closest('.share-tabs')).isolation
            ]), ['rgb(23, 101, 79)', 'auto', 'isolate']);
        }
    }
    await page.getByRole('link', { name: '我的任职与权限' }).click();
    const flip = page.getByRole('button', { name: /翻转任职工牌/ });
    await flip.waitFor();
    await capture(page, 'badge-front');
    assert.equal(await page.locator('.badge-rotor').evaluate(el => getComputedStyle(el).transitionDuration), '0.48s');
    await flip.click();
    await page.waitForFunction(() => new DOMMatrix(getComputedStyle(document.querySelector('.badge-rotor')).transform).m11 === -1);
    await capture(page, 'badge-back');
    await flip.click();
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.badge-rotor')).transform === 'none');

    for (const [name, duration] of [['检查更新', '1.8s'], ['本院任职变更公告', '1.8s'], ['切换到深色模式', '8s']]) {
        const button = tools.getByRole('button', { name });
        // 在指针进入的同一帧读取样式，避免桌面上的真实鼠标移动打断采样。
        const hovered = button.evaluate(el => new Promise(resolve => {
            const read = () => resolve(getComputedStyle(el.querySelector('svg')).animationDuration);
            if (el.matches(':hover')) read();
            else el.addEventListener('pointerenter', read, { once: true });
        }));
        await button.hover();
        assert.equal(await hovered, duration, name);
    }
    const openSettings = async () => {
        await page.locator('.pan-user-info').click();
        assert.equal(await page.getByRole('menuitem', { name: '身份属性' }).count(), 0);
        await page.getByRole('menuitem', { name: '系统设置' }).click();
    };
    await openSettings();
    await settings.getByText('下载', { exact: true }).click();
    const folder = settings.locator('.download-location');
    await folder.filter({ hasText: 'sample-downloads' }).waitFor();
    await settings.getByRole('button', { name: '选择目录' }).click();
    await folder.filter({ hasText: 'sample-exports' }).waitFor();
    await close();
    await openSettings();
    await settings.getByText('关于医联', { exact: true }).click();
    await settings.getByRole('heading', { name: '本次更新' }).waitFor();
    await capture(page, 'about');
    await settings.getByText('下载', { exact: true }).click();
    await folder.filter({ hasText: 'sample-exports' }).waitFor();
    await close();
    await openSettings();
    for (const [value, name] of [['ocean', '湖水蓝'], ['amber', '琥珀棕'], ['jade', '医联青'], ['iris', '鸢尾紫']]) {
        await settings.getByRole('radio', { name }).check();
        assert.equal(await page.evaluate(() => document.documentElement.dataset.accent), value);
    }
    await capture(page, 'appearance');
    await close();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(site + '/sharesToMe');
    await page.getByText('还没有成功调阅的病历').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.accent), 'iris');
    const input = await page.getByRole('textbox', { name: '病历编号或调阅链接' }).boundingBox();
    const submit = await page.getByRole('button', { name: '调阅病历' }).boundingBox();
    assert.ok(input.y >= submit.y && input.y < submit.y + submit.height);
    await capture(page, 'incoming');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByRole('button', { name: '展开导航' }).click();
    await capture(page, 'tools');
    const sun = tools.locator('.appearance');
    await sun.hover();
    assert.equal(await sun.locator('svg').evaluate(icon => getComputedStyle(icon).animationName), 'none');
    await sun.click();
    await page.locator('html.dark').waitFor();
    assert.equal(await page.evaluate(() => document.getAnimations().some(a => a.animationName === 'reveal-mode')), false);
    await capture(page, 'dark-tools');
    await page.getByRole('button', { name: '关闭导航' }).click({ position: { x: 360, y: 320 } });
    await tools.waitFor({ state: 'hidden' });
    await openSettings();
    assert.ok(await settings.getByRole('radio', { name: '鸢尾紫' }).isChecked());
    await capture(page, 'appearance');
    await settings.getByRole('radio', { name: '医联青' }).check();
    await close();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

test('管理工作台按角色切换统计，保留审批和成员入口，不加载个人资料', async t => {
    const page = await samplePage(t);
    const calls = [];
    page.on('request', request => {
        const path = new URL(request.url()).pathname;
        if (['/files', '/share/list', '/share/toMe', '/workspace/overview'].includes(path)) calls.push(path);
    });
    const trend = Array.from({ length: 30 }, (_, i) => ({
        date: '2026-11-' + String(i + 1).padStart(2, '0'), files: i % 9, shares: i % 5, submitted: i % 3, handled: i % 2
    }));
    const hospital = {
        scope: 'hospital', asOf: '2026-11-30 17:30:00', trend,
        totals: { doctors: 24, onDuty: 20, pending: 3, handled: 32, approved: 27, rejected: 5, entry: 19, transfer: 4, leave: 3, renew: 1 },
        departments: ['心血管内科', '神经内科', '儿科', '医学影像科'].map((name, i) => ({ name, members: 8 - i * 2 }))
    };
    const platform = {
        scope: 'platform', asOf: hospital.asOf, trend,
        totals: { hospitals: 3, departments: 4, members: 36, activeShares: 59, files: 132 },
        hospitals: ['云州市中心医院', '海川大学附属第一医院', '松溪县人民医院']
            .map((name, i) => ({ name, files: 68 - 24 * i, members: 16 - i * 4, shares: [33, 19, 7][i] })),
        departments: hospital.departments.map(({ name }, i) => ({ name, files: 48 - 10 * i })),
        documentTypes: [{ type: 5, value: 83 }, { type: 6, value: 49 }],
        shareStatus: { active: 59, expired: 2, unavailable: 0, revoked: 1 }
    };
    let role = 'hospital_admin', data = hospital;
    await page.route('**/user/', route => route.fulfill({ json: { code: 0, data: {
        username: 'manager', role, attributes: role === 'admin' ? [] : [{ attributeName: '医院', attributeValue: '云州市中心医院' }]
    } } }));
    await page.route('**/workspace/overview', route => route.fulfill({ json: { code: 0, data } }));
    for (const type of ['hospital', 'platform']) {
        if (type === 'platform') { role = 'admin'; data = platform; }
        await page.setViewportSize({ width: 1366, height: 850 });
        await page.goto(site + '/');
        await page.waitForURL(site + '/admin/dashboard');
        await page.getByRole('heading', { name: type === 'hospital' ? '医院工作台' : '平台工作台' }).waitFor();
        await page.locator('.dashboard-chart svg').first().waitFor();
        assert.equal(await page.locator('.personal-stats,.console-recent,.workspace-film').count(), 0);
        const main = page.locator('main');
        if (type === 'hospital') {
            assert.equal(await main.getByText('医院协作分布').count(), 0);
            assert.equal(await main.getByText('已生效的任职变更').count(), 1);
            assert.equal(await main.getByRole('link', { name: '查看审批' }).getAttribute('href'), '/admin/home');
            assert.equal(await main.getByRole('link', { name: '本院成员' }).getAttribute('href'), '/admin/user');
            assert.equal(await main.locator('.donut-caption strong').textContent(), '35');
        } else {
            assert.equal(await page.getByText('任职审批').count(), 0);
            assert.equal(await main.getByText('协作网络概览').count(), 1);
            assert.equal(await main.locator('.metric-ranking strong').first().textContent(), '16人');
            await main.getByText('共享', { exact: true }).click();
            assert.equal(await main.locator('.metric-ranking strong').first().textContent(), '33项');
        }
        await main.getByText('30 天', { exact: true }).click();
        assert.equal(await main.locator('.trend-totals dd').first().textContent(), type === 'hospital' ? '30项' : '111份');
        if (screenshotDir) await page.waitForTimeout(350);
        await capture(page, 'dashboard-' + type);
        await page.setViewportSize({ width: 390, height: 844 });
        await frame(page);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await capture(page, 'dashboard-' + type);
    }
    assert.deepEqual(calls, ['/workspace/overview', '/workspace/overview']);
    data = hospital;
    await page.getByRole('button', { name: '刷新数据' }).click();
    await page.getByRole('button', { name: '重新加载' }).waitFor();
    assert.equal(await page.locator('.intelligence-grid').count(), 0);
    data = platform;
    await page.getByRole('button', { name: '重新加载' }).click();
    await page.getByText('协作网络概览').waitFor();
});

test('系统设置切换工作台全局配色、日夜扩散、公告与手动更新', async t => {
    const page = await samplePage(t, { checkUpdate: true });
    const { version } = require('./package.json');
    const futureTag = 'v' + (Number(version.split('.')[0]) + 1) + '.0.0';
    const updates = [], queries = [];
    await page.route(releasesURL, route => {
        updates.push(route.request().headers());
        return route.fulfill(updates.length === 1 ? { json: { tag_name: futureTag } } : { status: 404, json: {} });
    });
    const records = Array.from({ length: 21 }, (_, i) => ({
        doctorName: ['王静', '李晨', '张宁', '陈明'][i % 4], hospital: '云州市中心医院',
        kind: ['TRANSFER', 'ENTRY', 'LEAVE'][i % 3],
        fromDepartment: i % 3 === 1 ? null : '心血管内科', fromTitle: i % 3 === 1 ? null : '主治医师',
        toDepartment: i % 3 === 2 ? null : '心脏康复科', toTitle: i % 3 === 2 ? null : '主任医师',
        decidedAt: Date.UTC(2026, 11, 12, 7, 20) - i * 14400000,
        reason: '不应渲染的原因', resultKeyNo: 108
    }));
    await page.route('**/privacy/appointment-notices?*', route => {
        const n = Number(new URL(route.request().url()).searchParams.get('page'));
        queries.push(n);
        return route.fulfill({ json: { code: 0, data: records.slice((n - 1) * 20, n * 20 + 1) } });
    });
    const data = {
        scope: 'personal', asOf: '2026-12-12 19:30:00',
        totals: { received: 3, fileShares: 6, reportShares: 2, opened: 5, files: 132 },
        trend: [2, 6, 11, 4, 9, 13, 8].map((files, i) => ({ files, shares: i + 1, date: '2026-12-' + String(i + 6).padStart(2, '0') })),
        documentTypes: [{ type: 5, value: 83 }, { type: 6, value: 49 }],
        shareStatus: { active: 6, expired: 2, unavailable: 0, revoked: 0 }
    };
    await page.route('**/workspace/overview', route => route.fulfill({ json: { code: 0, data } }));
    await page.setViewportSize({ width: 1366, height: 880 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto(site + '/dashboard');
    const tools = page.locator('.sidebar-tools');
    const chart = page.locator('.dashboard-chart svg').first();
    await chart.waitFor();
    await page.locator('.workspace-brand__seal').waitFor();
    assert.equal(await page.locator('.workspace-brand__type').count(), 0);
    assert.equal(await page.getByText('资料管理', { exact: true }).count(), 1);
    assert.equal(await page.getByText('医院协作分布').count(), 0);
    assert.equal(await page.getByText('协作网络概览').count(), 0);
    assert.equal(await page.getByRole('link', { name: /已调阅病历/ }).locator('strong').textContent(), '5份');
    assert.equal(await page.locator('.console-recent li strong').first().textContent(), '转诊病历摘要.pdf');
    const colors = () => page.evaluate(() => ['html', '.stat-icon', '.document-legend i']
        .map(selector => getComputedStyle(document.querySelector(selector)).backgroundColor));
    const initial = await colors();
    await page.locator('.pan-user-info').click();
    await page.getByRole('menuitem', { name: '系统设置' }).click();
    await page.getByRole('radio', { name: '鸢尾紫' }).check();
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    const themed = await colors();
    themed.forEach((color, i) => assert.notEqual(color, initial[i], '主题应覆盖工作台背景、个人指标和图表'));
    await page.locator('.dashboard-chart [stroke="#7053ab" i]').first().waitFor({ state: 'attached' });
    await page.locator('.personal-stats').evaluate(el => el.scrollIntoView({ block: 'start' }));
    await capture(page, 'iris-dashboard');
    assert.equal(updates.length, 0);
    assert.equal(queries.length, 0);
    await tools.getByRole('button', { name: '切换到深色模式' }).click();
    await page.waitForFunction(() => document.getAnimations().some(a => a.animationName === 'reveal-mode'));
    await page.waitForFunction(() => !document.getAnimations().some(a => a.animationName === 'reveal-mode'));
    await page.locator('html.dark .dashboard-chart [stroke="#c5a9ff" i]').first().waitFor({ state: 'attached' });
    assert.notEqual((await colors())[0], themed[0]);
    await capture(page, 'night-dashboard');
    await page.reload();
    await chart.waitFor();
    await page.locator('html.dark[data-accent="iris"]').waitFor();
    const announce = tools.getByRole('button', { name: '本院任职变更公告' });
    await announce.focus();
    await announce.press('Enter');
    const notices = page.getByRole('dialog', { name: '本院任职变更公告' });
    await notices.getByText('王静').first().waitFor();
    assert.equal(await notices.locator('tbody tr').count(), 20);
    assert.doesNotMatch(await notices.innerText(), /不应渲染的原因|108|密钥/);
    await capture(page, 'notices');
    await notices.getByText('下一页').click();
    await notices.getByText('第 2 页').waitFor();
    assert.deepEqual(queries, [1, 2]);
    assert.equal(await notices.locator('tbody tr').count(), 1);
    await page.keyboard.press('Escape');
    await notices.waitFor({ state: 'hidden' });
    await tools.getByRole('button', { name: '切换到浅色模式' }).click();
    await page.locator('html:not(.dark)').waitFor();
    await page.waitForFunction(() => !document.getAnimations().some(a => a.animationName === 'reveal-mode'));
    assert.deepEqual(await colors(), themed);
    assert.equal(updates.length, 0);
    const update = tools.getByRole('button', { name: '检查更新' });
    await update.click();
    await page.getByText((version === '0.0.0' ? '最新发布版本为 ' : '发现新版本 ') + futureTag).waitFor();
    assert.equal(updates.length, 1);
    assert.ok(!updates[0].authorization && !updates[0].cookie && !updates[0].referer);
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    await update.click();
    await page.getByText('未找到可公开访问的正式版本').waitFor();
    assert.equal(updates.length, 2);
    await capture(page, 'release-check');
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('.personal-stats').evaluate(el => el.scrollIntoView({ block: 'start' }));
    await frame(page);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.equal(await page.locator('.personal-stat').count(), 5);
    await capture(page, 'dashboard-personal');
});
