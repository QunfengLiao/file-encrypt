import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(new URL('../desktop-client/package.json', import.meta.url));
const { chromium } = require(process.env.MEDILINK_PLAYWRIGHT_PATH || 'playwright');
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
        if (url.pathname === '/file/breadcrumbs') data = [{ id: 'root', name: '会诊资料库' }, { id: '1', name: '空文件夹' }];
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
