import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(new URL('../desktop-client/package.json', import.meta.url));
const { chromium } = require(process.env.MEDILINK_PLAYWRIGHT_PATH || 'playwright');
const site = 'http://localhost:3000';

test('我的任职和变更记录分开显示，复制仅包含身份树的属性', async t => {
    const browser = await chromium.launch({ executablePath: process.env.MEDILINK_CHROME_PATH });
    t.after(() => browser.close());
    const page = await browser.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.context().addCookies([{ name: 'login_token', value: 'security-test', url: site }]);
    // 隔离桌面私钥和系统剪贴板，测试只使用虚构数据。
    await page.addInitScript(() => {
        window.CPABEAPI = { storeSchemeOneKey: async () => 'demo.s1.sk' };
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.copied = text; } } });
    });
    const attributes = [['姓名', '陈医生'], ['医院', '发起方医院'], ['科室', '心内科'], ['职称', '主治医师']]
        .map(([attributeName, attributeValue], attributeId) => ({ attributeId, attributeName, attributeValue }));
    let role = 'user', version = { status: 'NONE', keyNo: 0 }, appointments = [], history = [];
    const historyPages = [];
    await page.route('http://127.0.0.1:8082/**', route => {
        const request = route.request(), path = new URL(request.url()).pathname, body = request.postDataJSON() || {};
        let data = [];
        if (path === '/user/') data = { username: 'doctor', role, attributes, rootFileId: 'root' };
        if (path === '/user/attribute/list') data = attributes;
        if (path === '/privacy/keys') data = version.ready ? { ...version, bundle: { appointments } } : version;
        if (path === '/privacy/appointment-requests') {
            if (body.op === 'CONTEXT') data = { version, appointments, hospitals: [], departments: ['全科', '急诊科'], titles: ['主治医师'] };
            if (body.op === 'LIST') {
                historyPages.push(body.page);
                data = history.slice((body.page - 1) * 20, body.page * 20 + 1);
            }
            if (body.op === 'SUBMIT') {
                data = { requestId: '1', kind: body.kind, status: 'PENDING', hospital: body.fromJob[0],
                    fromDepartment: body.fromJob[1], toDepartment: body.toJob[1], fromTitle: body.fromJob[2], toTitle: body.toJob[2] };
                history.unshift(data);
            }
            if (body.op === 'INBOX') data = { pending: 0, handled: 0, rows: [] };
        }
        if (path === '/privacy/grants') data = body.shareCode
            ? { policyTree: { name: '科室', value: '心内科' } }
            : [{ id: '1', shareCode: 'EMR-DEMO', status: 'PUBLISHED', versionNo: 1 }];
        return route.fulfill({ json: { code: 0, data } });
    });
    await page.goto(site + '/security');
    const badges = page.locator('.staff-badge');
    const refresh = page.getByRole('button', { name: '刷新当前任职' });
    const currentTab = page.getByText('我的任职', { exact: true });
    const historyTab = page.getByText('变更记录', { exact: true });
    await badges.getByText('未登记').waitFor();
    assert.match(await badges.innerText(), /心内科/);
    assert.ok(await page.getByRole('radio', { name: '我的任职' }).isChecked());
    assert.deepEqual(historyPages, []);
    await historyTab.click();
    await page.getByText('暂无变更记录').waitFor();
    await page.locator('.appointment-history button.friendly-state__art').click();
    await page.locator('.appointment-history svg.is-greeted').waitFor();
    assert.equal(await badges.count(), 0);
    assert.equal(await page.locator('.appointment-history .collection-footer').count(), 0);
    version = { keyNo: 1, status: 'VALID', ready: true };
    appointments = [['发起方医院', '全科', '主治医师'], ['接收方医院', '眼科', '主任医师']];
    await currentTab.click();
    await badges.nth(1).getByText('眼科').waitFor();
    await page.getByRole('button', { name: '申请任职变更' }).click();
    const form = page.getByRole('dialog', { name: '申请任职变更' });
    await form.locator('.el-select').filter({ has: page.getByRole('combobox', { name: '新科室' }) }).click();
    await page.getByRole('option', { name: '急诊科' }).click();
    await form.getByRole('button', { name: '提交申请' }).click();
    const pending = page.getByRole('row').filter({ hasText: '急诊科' }).filter({ hasText: '待审批' });
    await pending.waitFor();
    assert.ok(await page.getByRole('radio', { name: '变更记录' }).isChecked());
    assert.equal(await badges.count(), 0);
    assert.deepEqual(historyPages, [1, 1]);
    await currentTab.click();
    await pending.waitFor({ state: 'detached' });
    assert.match(await badges.first().innerText(), /全科/);
    assert.equal(await badges.getByText('急诊科').count(), 0);
    await page.getByRole('button', { name: '同步任职私钥' }).click();
    await page.getByText('当前版本 K1 已同步').waitFor();
    version = { keyNo: 2, status: 'VALID', ready: false };
    appointments = [['接收方医院', '急诊科', '主治医师']];
    history[0] = { ...history[0], status: 'APPROVED', issuance: 'WAITING', resultKeyNo: 2 };
    await page.getByRole('button', { name: '同步任职私钥' }).click();
    await page.getByText('待签发', { exact: true }).waitFor();
    await badges.getByText('急诊科').waitFor();
    assert.equal(await badges.count(), 1);
    assert.equal(await page.getByText('暂无登记任职').count(), 0);
    const extra = i => ({ requestId: String(i), kind: 'ENTRY', hospital: '医院' + i, status: 'APPROVED', issuance: 'ISSUED' });
    history.push(...Array.from({ length: 19 }, (_, i) => extra(i + 2)));
    await historyTab.click();
    await page.getByText('已通过 · 待签发', { exact: true }).waitFor();
    const next = page.locator('.appointment-history .btn-next');
    assert.ok(await next.isDisabled());
    assert.deepEqual(historyPages, [1, 1, 1]);
    history.push(extra(21));
    await page.getByRole('button', { name: '刷新任职记录' }).click();
    await page.locator('.appointment-history .btn-next:enabled').waitFor();
    assert.deepEqual(historyPages, [1, 1, 1, 1]);
    assert.equal(await page.getByText('医院21', { exact: true }).count(), 0);
    await next.click();
    await page.getByText('医院21', { exact: true }).waitFor();
    assert.deepEqual(historyPages, [1, 1, 1, 1, 2]);
    await page.locator('.appointment-history .btn-prev').click();
    await page.getByText('已通过 · 待签发', { exact: true }).waitFor();
    await currentTab.click();
    await page.getByRole('button', { name: '复制身份属性' }).click();
    assert.equal(await page.evaluate(() => window.copied), '姓名：陈医生\n医院：发起方医院\n科室：心内科\n职称：主治医师');
    assert.equal(await page.getByRole('button', { name: '重置视图' }).count(), 0);
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await badges.evaluateAll(items => items.every(item => item.getBoundingClientRect().right <= innerWidth)));
    await historyTab.click();
    await page.getByText('已通过 · 待签发', { exact: true }).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await currentTab.click();
    version = { keyNo: 1, status: 'REVOKED' };
    appointments = [];
    await refresh.click();
    await page.getByText('已离岗', { exact: true }).waitFor();
    assert.equal(await badges.count(), 0);

    // 旧身份属性仍带有医院，不能用它绕过已停用的方案一任职。
    await page.goto(site + '/files');
    await page.getByRole('button', { name: '共享转诊病历' }).click();
    const publish = page.getByRole('dialog', { name: '共享转诊病历' });
    await publish.getByText(/当前无有效任职/).waitFor();
    assert.ok(await publish.getByRole('button', { name: '确认共享' }).isDisabled());

    await page.goto(site + '/shares');
    await page.getByRole('button', { name: '查看策略' }).click();
    await page.getByRole('button', { name: '重置视图' }).click();
    assert.equal(await page.getByRole('button', { name: '复制身份属性' }).count(), 0);
    role = 'hospital_admin';
    await page.goto(site + '/admin/home');
    await page.getByText('暂无待处理申请').waitFor();
    assert.equal(await historyTab.count(), 0);
    assert.equal(await page.getByRole('button', { name: '申请任职变更' }).count(), 0);
    assert.equal(await badges.count(), 0);
    assert.deepEqual(errors, []);
});
