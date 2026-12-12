import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(new URL('../desktop-client/package.json', import.meta.url));
const { chromium } = require(process.env.MEDILINK_PLAYWRIGHT_PATH || 'playwright');
const site = 'http://localhost:3000';

test('我的任职和变更记录分开显示，复制仅包含身份树的属性', async t => {
    const browser = await chromium.launch({ executablePath: process.env.MEDILINK_CHROME_PATH });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    async function capture(name) {
        if (!process.env.MEDILINK_UI_SAMPLE_DIR) return;
        await page.locator('.el-message').first().waitFor({ state: 'hidden' });
        await page.locator('.workspace-header').evaluate(el => el.scrollIntoView({ block: 'start' }));
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(350);
        const file = name + '-' + page.viewportSize().width + '.png';
        await page.screenshot({ path: process.env.MEDILINK_UI_SAMPLE_DIR + '/' + file });
    }
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.context().addCookies([{ name: 'login_token', value: 'security-test', url: site }]);
    // 隔离桌面私钥和系统剪贴板，测试只使用虚构数据。
    await page.addInitScript(() => {
        window.CPABEAPI = { storeSchemeOneKey: async () => 'demo.s1.sk' };
        window.configAPI = {};
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.copied = text; } } });
    });
    const attributes = [['姓名', '陈医生'], ['医院', '发起方医院'], ['科室', '心内科'], ['职称', '主治医师']]
        .map(([attributeName, attributeValue], attributeId) => ({ attributeId, attributeName, attributeValue }));
    let role = 'user', version = { status: 'NONE', keyNo: 0 }, appointments = [], history = [];
    const historyPages = [];
    const inbox = { pending: 0, handled: 0, rows: [] };
    // 手动放行下一次请求，验证弹窗可先出现，避免依赖机器快慢。
    async function pauseNext(pattern) {
        const gate = Promise.withResolvers();
        await page.route(pattern, async route => { await gate.promise; await route.fallback(); }, { times: 1 });
        return gate.resolve;
    }
    const waitForLoading = dialog => dialog.getByRole('status', { name: '正在加载' }).waitFor();
    await page.route('http://127.0.0.1:8082/**', route => {
        const request = route.request(), path = new URL(request.url()).pathname, body = request.postDataJSON() || {};
        let data = [];
        if (path === '/user/') data = { role, rootFileId: 'root',
            username: role === 'user' ? 'doctor' : role === 'admin' ? 'admin' : 'hospital',
            attributes: role === 'user' ? attributes : role === 'admin' ? [] : [attributes[1]] };
        if (path === '/user/attribute/list' || path === '/admin/attribute/list') data = attributes;
        if (path === '/admin/user/list') data = [
            { username: 'admin', userId: '8', role: 'admin', currentUser: true },
            { username: 'doctor', userId: '7', role: 'user', attributes: [...attributes, { attributeName: '授权状态', attributeValue: '有效授权' }] },
            { username: 'hospital', userId: '6', role: 'hospital_admin', attributes: [attributes[1]] }
        ];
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
            if (body.op === 'MEMBERS') data = [{ userId: '7', username: 'doctor' }];
            if (body.op === 'INBOX') data = inbox;
        }
        if (path === '/shares') data = [{ shareId: '123', fileName: '演示文件', shareStatus: 0 }];
        if (path === '/treemap') data = { pointsInfo: [{ name: '0', info: '心内科', x: 0, y: 0 }], linksInfo: [] };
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
    const flip = badges.getByRole('button', { name: /翻转任职工牌/ });
    const currentText = page.locator('.appointment-history .is-active .el-radio-button__inner');
    assert.equal(await currentText.evaluate(el => getComputedStyle(el).color), 'rgb(23, 101, 79)');
    const initial = await badges.boundingBox();
    await flip.click();
    await badges.locator('.badge-back[aria-hidden=false] .medilink-brand').waitFor();
    await page.waitForFunction(() => new DOMMatrix(getComputedStyle(document.querySelector('.badge-rotor')).transform).m11 === -1);
    assert.deepEqual(await badges.boundingBox(), initial);
    await flip.click();
    assert.equal(await flip.getAttribute('aria-pressed'), 'false');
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
    await flip.nth(1).press('Enter');
    assert.equal(await flip.first().getAttribute('aria-pressed'), 'false');
    assert.equal(await flip.nth(1).getAttribute('aria-pressed'), 'true');
    await flip.nth(1).press('Space');
    assert.equal(await flip.nth(1).getAttribute('aria-pressed'), 'false');
    const showJobs = await pauseNext('**/privacy/appointment-requests');
    await page.getByRole('button', { name: '申请任职变更' }).click();
    const form = page.getByRole('dialog', { name: '申请任职变更' });
    await waitForLoading(form);
    assert.ok(await form.getByRole('button', { name: '提交申请' }).isDisabled());
    showJobs();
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
    await capture('appointments');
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
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await flip.click();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.ok(await badges.locator('.badge-rotor').evaluate(el => new DOMMatrix(getComputedStyle(el).transform).m11 === -1));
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
    for (const [tab, pattern] of [['转诊病历', '**/privacy/grants'], ['文件共享', '**/treemap?*']]) {
        await page.getByText(tab, { exact: true }).click();
        const view = page.getByRole('row').filter({ hasText: tab === '文件共享' ? '演示文件' : 'EMR-DEMO' })
            .getByRole('button', { name: '查看策略' });
        await view.waitFor();
        const showTree = await pauseNext(pattern);
        await view.click();
        await waitForLoading(page.getByRole('dialog', { name: '查看访问策略' }));
        showTree();
        await page.getByRole('button', { name: '重置视图' }).click();
        await page.keyboard.press('Escape');
        await page.getByRole('dialog').waitFor({ state: 'hidden' });
    }
    assert.equal(await page.getByRole('button', { name: '复制身份属性' }).count(), 0);
    await page.setViewportSize({ width: 1366, height: 768 });
    role = 'hospital_admin';
    await page.goto(site + '/admin/home');
    await page.getByText('暂无待处理申请').waitFor();
    assert.equal(await historyTab.count(), 0);
    inbox.rows = ['陈明', '王静', '李欣'].map((doctorName, i) => ({
        requestId: String(i + 1), doctorName, kind: 'TRANSFER', status: 'PENDING',
        hospital: '发起方医院', fromDepartment: ['全科', '心内科', '急诊科'][i],
        toDepartment: ['急诊科', '全科', '心内科'][i], fromTitle: '主治医师', toTitle: '主治医师',
        createdAt: Date.UTC(2026, 11, 12, 6) - i * 3600000
    }));
    inbox.pending = inbox.rows.length;
    await page.getByRole('button', { name: '刷新任职记录' }).click();
    const approve = page.getByRole('button', { name: '批准', exact: true });
    await approve.first().waitFor();
    assert.equal(await approve.count(), 3);
    await capture('hospital-queue');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByText('申请于', { exact: true }).first().waitFor();
    assert.ok(await approve.first().evaluate(el => el.getBoundingClientRect().right <= innerWidth));
    await capture('hospital-queue');
    await page.setViewportSize({ width: 1366, height: 768 });
    assert.equal(await page.getByRole('button', { name: '下载设置' }).count(), 0);
    await page.getByRole('button', { name: '本院任职变更公告' }).click();
    await page.getByText('暂无本院任职变更公告').waitFor();
    await page.keyboard.press('Escape');
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    await page.locator('.pan-user-info').click();
    await page.getByRole('menuitem', { name: '系统设置' }).click();
    await page.getByRole('dialog', { name: '系统设置' }).waitFor();
    assert.equal(await page.getByRole('radio', { name: '下载' }).count(), 0);
    await page.keyboard.press('Escape');
    assert.equal(await page.getByRole('button', { name: '申请任职变更' }).count(), 0);
    assert.equal(await badges.count(), 0);
    await page.goto(site + '/admin/user');
    const manage = page.getByRole('button', { name: '办理任职 doctor' });
    await manage.waitFor();
    const showMember = await pauseNext('**/privacy/appointment-requests');
    await manage.click();
    const member = page.getByRole('dialog', { name: '办理任职' });
    await waitForLoading(member);
    assert.ok(await member.getByRole('button', { name: '确认办理' }).isDisabled());
    showMember();
    await member.getByText('入岗', { exact: true }).waitFor();
    await member.getByRole('button', { name: '取消' }).click();
    await member.waitFor({ state: 'hidden' });
    role = 'admin';
    await page.goto(site + '/admin/home');
    await page.getByRole('heading', { name: '协作成员' }).waitFor();
    assert.equal(new URL(page.url()).pathname, '/admin/user');
    assert.equal(await page.getByRole('link', { name: '管理概览' }).count(), 0);
    assert.equal(await page.getByRole('button', { name: '本院任职变更公告' }).count(), 0);
    const rows = page.locator('.collection-table tbody tr');
    async function checkSelection(row, name) {
        const checkbox = row.getByRole('checkbox');
        await checkbox.press('Space');
        const button = page.getByRole('group', { name: '批量操作' }).getByRole('button', { name });
        await button.waitFor();
        await page.keyboard.press('Tab');
        assert.ok(await button.evaluate(el => document.activeElement === el));
        await page.keyboard.press('Escape');
        await button.waitFor({ state: 'detached' });
        assert.ok(await checkbox.evaluate(el => document.activeElement === el));
    }
    await rows.filter({ hasText: 'doctor' }).waitFor();
    assert.ok(await rows.filter({ hasText: 'admin' }).getByRole('checkbox').isDisabled());
    assert.ok(await page.locator('.collection-table .el-scrollbar__wrap').first().evaluate(el => el.scrollWidth <= el.clientWidth));
    await capture('ta-members');
    await checkSelection(rows.filter({ hasText: 'doctor' }), '删除所选成员');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: '添加成员' }).click();
    const addMember = page.getByRole('dialog', { name: '添加协作成员' });
    await addMember.getByRole('button', { name: '添加一项属性' }).click();
    await capture('ta-enroll');
    await addMember.getByRole('button', { name: '移除此项属性' }).last().click();
    await addMember.getByText('医院管理员', { exact: true }).click();
    await addMember.getByText('选择一家医院').waitFor();
    assert.ok(await addMember.evaluate(el => el.scrollWidth <= el.clientWidth));
    assert.ok(await addMember.getByRole('button', { name: '提交' }).evaluate(el => el.getBoundingClientRect().bottom <= innerHeight));
    await page.keyboard.press('Escape');
    await addMember.waitFor({ state: 'hidden' });
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.getByRole('link', { name: '属性字典' }).click();
    await page.getByRole('heading', { name: '属性字典' }).waitFor();
    assert.equal(await page.getByRole('button', { name: '下载设置' }).count(), 0);
    assert.equal(await page.getByRole('link', { name: '任职审批' }).count(), 0);
    await rows.first().waitFor();
    await checkSelection(rows.first(), '删除所选属性');
    await capture('ta-dictionary');
    await page.getByRole('button', { name: '医院', exact: true }).click();
    const values = page.getByRole('dialog');
    await values.getByText('发起方医院', { exact: true }).waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await values.evaluate(el => el.getBoundingClientRect().right <= innerWidth));
    await page.keyboard.press('Escape');
    assert.deepEqual(errors, []);
});
