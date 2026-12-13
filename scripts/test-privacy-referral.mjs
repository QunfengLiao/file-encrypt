import assert from 'node:assert/strict';
import { createHospitalApprover } from './medical-demo/hospital-approver.mjs';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('..', import.meta.url));
const local = path.join(repo, '.local'), client = path.join(repo, 'desktop-client');
const require = createRequire(path.join(client, 'package.json'));
const trust = 'http://127.0.0.1:8082', cloud = 'http://127.0.0.1:8083', site = 'http://localhost:3000';
const hospital = '云州市中心医院', sourceHospital = '海川大学附属第一医院', department = '心血管内科';
const selected = ['主治医师', '主任医师'];
const codePattern = /^EMR-(?:[A-HJ-NP-Z2-9]{5}-){4}[A-HJ-NP-Z2-9]{6}$/;

async function api(route, token, body) {
    const result = await fetch(trust + route, { method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: token } : {}) },
        body: body ? JSON.stringify(body) : undefined });
    assert.equal(result.status, 200, route);
    const reply = await result.json();
    assert.equal(reply.code, 0, reply.message);
    return reply.data;
}

// 仅转发本轮桌面测试流量，观察候选数、云端字段和交付时序。凭据只在进程内使用。
async function observeCloud(markers) {
    const seen = { pre: 0, transforms: 0, ack: null, timings: [], beforeDelivery: null,
        damagedTransfer: false, interruptedReceipt: false, error: null };
    const server = http.createServer(async (req, res) => {
        try {
            const chunks = [];
            for await (const chunk of req) chunks.push(chunk);
            const body = Buffer.concat(chunks), route = req.url;
            assert.ok(!req.headers.authorization, '医生的登录凭据应留在院端');
            for (const value of markers) assert.ok(!body.includes(Buffer.from(value)), '云端请求应隐藏临床值和原文件名');
            if (route === '/privacy/precheck' || route === '/privacy/transform') {
                const { token } = JSON.parse(body);
                assert.deepEqual(Object.keys(token).sort(), ['paramsId', 'points', 'suite']);
                if (route.endsWith('/precheck')) seen.pre++;
                else {
                    seen.transforms++;
                    if (seen.beforeDelivery) {
                        const change = seen.beforeDelivery;
                        seen.beforeDelivery = null;
                        await change();
                    }
                }
            }
            const headers = { ...req.headers };
            delete headers.host;
            delete headers.connection;
            delete headers['transfer-encoding'];
            headers['content-length'] = String(body.length);
            const sent = performance.now();
            const upstream = await fetch(cloud + route, { method: 'POST', headers, body });
            const firstByte = performance.now();
            const bytes = Buffer.from(await upstream.arrayBuffer());
            seen.timings.push({ route, headersMs: firstByte - sent, bodyMs: performance.now() - firstByte, bytes: bytes.length });
            if (route === '/privacy/transform' && seen.damagedTransfer && upstream.headers.has('x-medilink-partial')) {
                seen.damagedTransfer = false;
                bytes[bytes.length - 1] ^= 1;
            }
            if (route === '/privacy/opens' && JSON.parse(body).op === 'ACK' && JSON.parse(bytes).code === 0) {
                seen.ack = { ticket: req.headers['x-medilink-reader'], body };
                if (seen.interruptedReceipt) {
                    seen.interruptedReceipt = false;
                    res.writeHead(503).end();
                    return;
                }
            }
            res.statusCode = upstream.status;
            for (const key of ['content-type', 'x-medilink-partial', 'cache-control']) {
                if (upstream.headers.has(key)) res.setHeader(key, upstream.headers.get(key));
            }
            res.end(bytes);
        } catch (e) {
            seen.error = e;
            res.writeHead(502).end();
        }
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return { seen, url: 'http://127.0.0.1:' + server.address().port,
        close: () => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }) };
}

async function desktop(home, observer, username, password, firstLink) {
    const { _electron } = require(process.env.MEDILINK_PLAYWRIGHT_PATH || 'playwright');
    const env = { ...process.env, MEDILINK_CLIENT_HOME: home, MEDILINK_CLIENT_DATA: path.join(home, 'config'),
        MEDILINK_S1_CLOUD_URL: observer.url };
    delete env.ELECTRON_RUN_AS_NODE;
    const app = await _electron.launch({ executablePath: require('electron'), args: [client], cwd: client, env });
    try {
        const page = await app.firstWindow();
        page.setDefaultTimeout(30000);
        await page.waitForURL(u => u.origin === site);
        if (firstLink) await page.goto(firstLink);
        await page.locator('#login-username').fill(username);
        await page.locator('#login-password').fill(password);
        await page.getByRole('button', { name: '登录协作空间' }).click();
        await page.waitForURL(u => u.pathname === (firstLink ? '/sharesToMe' : '/dashboard'), { timeout: 60000 });
        return { app, page, timings: observer.seen.timings };
    } catch (e) { await app.close(); throw e; }
}

async function capture(page, name) {
    if (!process.env.MEDILINK_REFERRAL_SCREENSHOTS) return;
    const directory = path.join(local, 'ui-preview', 'referral-reuse');
    await mkdir(directory, { recursive: true });
    await page.screenshot({ path: path.join(directory, name + '.png'), animations: 'disabled' });
}

async function checkEmpty(page, variant) {
    const empty = page.locator('.friendly-state[data-state="' + variant + '"]');
    await empty.locator('button.friendly-state__art').click();
    await empty.locator('svg.is-greeted').waitFor();
    await capture(page, variant);
}

async function requestTransfer(page) {
    await page.getByRole('link', { name: '我的任职与权限', exact: true }).click();
    await page.getByRole('button', { name: '申请任职变更' }).click();
    const form = page.getByRole('dialog', { name: '申请任职变更' });
    await form.locator('.el-select').filter({ has: page.getByRole('combobox', { name: '新科室' }) }).click();
    await page.getByRole('option', { name: '神经内科', exact: true }).click();
    await form.getByRole('button', { name: '提交申请' }).click();
    await form.waitFor({ state: 'hidden' });
    await page.getByRole('row').filter({ hasText: '待审批' }).filter({ hasText: '神经内科' }).waitFor();
}

async function publish(page, fixture, { reissue = false, inspectForm = false } = {}) {
    await page.getByRole('link', { name: '病例资料库', exact: true }).click();
    await page.getByRole('button', { name: '共享转诊病历' }).click();
    const dialog = page.getByRole('dialog', { name: '共享转诊病历' });
    if (inspectForm) {
        await dialog.getByText('选择附件', { exact: true }).waitFor();
        await capture(page, 'publish-desktop');
        const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
        await page.setViewportSize({ width: 390, height: 844 });
        assert.ok(await dialog.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
        const footer = await dialog.getByRole('button', { name: '确认共享' }).boundingBox();
        assert.ok(footer && footer.y + footer.height <= 844);
        await capture(page, 'publish-narrow');
        await page.setViewportSize(viewport);
        await dialog.locator('input[type=file]').setInputFiles(fixture.files[0]);
        const item = dialog.locator('.el-upload-list__item').first();
        await item.focus();
        await item.press('Delete');
        await item.waitFor({ state: 'detached' });
    }
    await dialog.getByLabel('患者号', { exact: true }).fill(fixture.patient);
    await dialog.getByLabel('来源报告号', { exact: true }).fill(fixture.report);
    await dialog.locator('input[type=file]').setInputFiles(fixture.files);
    for (const [label, value] of [['接诊医院', hospital], ['接诊科室', department]]) {
        await dialog.locator('.el-form-item').filter({ has: page.getByText(label, { exact: true }) }).locator('.el-select').click();
        await page.getByRole('option', { name: value, exact: true }).click();
    }
    for (const title of selected) await dialog.getByText(title, { exact: true }).click();
    assert.equal(await dialog.locator('.el-upload-list__item').count(), fixture.files.length);
    if (inspectForm) await capture(page, 'publish-ready');
    const start = performance.now();
    await dialog.getByRole('button', { name: '确认共享' }).click();
    if (reissue) await page.getByRole('button', { name: '重新共享', exact: true }).click();
    await dialog.locator('.share-code, .el-alert--error').first().waitFor({ timeout: 90000 });
    if (await dialog.locator('.el-alert--error').count()) throw new Error('发布失败：' + await dialog.locator('.el-alert--error').innerText());
    const code = (await dialog.locator('.share-code').innerText()).trim();
    assert.match(code, codePattern);
    const ms = Math.round(performance.now() - start);
    const reused = (await dialog.innerText()).includes('已按相同条件共享过');
    await dialog.getByRole('button', { name: '完成' }).click();
    return { code, reused, ms };
}

async function checkSearchOrder(page, code) {
    const input = page.getByPlaceholder('搜索病历编号');
    const row = page.getByRole('row').filter({ hasText: code });
    const grantList = '**/privacy/grants';
    const older = request => request.url().endsWith('/privacy/grants') && request.postDataJSON()?.query === 'late-empty';
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await page.route(grantList, async route => {
        if (older(route.request())) await gate;
        await route.continue();
    });
    try {
        await input.fill('late-empty');
        await Promise.all([page.waitForRequest(older), input.press('Enter')]);
        await input.fill(code.slice(-6));
        await Promise.all([page.waitForResponse(r => r.url().endsWith('/privacy/grants') &&
            r.request().postDataJSON()?.query === code.slice(-6)), input.press('Enter')]);
        const late = page.waitForResponse(r => older(r.request()));
        release();
        await (await late).finished();
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        assert.ok(await row.isVisible());
    } finally {
        release();
        await page.unroute(grantList);
    }
}

async function startRead(page, input) {
    const field = page.getByRole('textbox', { name: '病历编号或调阅链接' });
    if (input) await field.fill(input);
    await page.getByRole('button', { name: '调阅病历', exact: true }).click();
}

async function refused(page, input, expected) {
    await startRead(page, input);
    const box = page.getByRole('dialog', { name: '无法调阅病历' });
    await box.waitFor({ timeout: 90000 });
    assert.match(await box.innerText(), expected);
    assert.equal(await page.locator('.text-preview').count(), 0);
    await box.getByRole('button', { name: '知道了' }).click();
    await box.waitFor({ state: 'hidden' });
}

async function accept(doctor, input, fixture, fromHistory = false, retryReceipt = false) {
    const { page, app } = doctor;
    const offset = doctor.timings.length;
    const start = performance.now();
    if (fromHistory) await page.getByRole('row').filter({ hasText: input }).getByRole('button', { name: '查看病历' }).click();
    else await startRead(page, input);
    await page.locator('.text-preview, .el-message-box__message').first().waitFor({ timeout: 90000 });
    if (await page.locator('.el-message-box:visible').count()) throw new Error(await page.locator('.el-message-box:visible').innerText());
    const box = page.getByRole('dialog', { name: '查看病历' });
    assert.equal(await box.locator('.text-preview').textContent(), fixture.originals[0].toString());
    const ms = Math.round(performance.now() - start);
    const calls = doctor.timings.slice(offset);
    const pre = calls.filter(r => r.route === '/privacy/precheck');
    const transform = calls.find(r => r.route === '/privacy/transform');
    const resolve = calls.find(r => r.route === '/privacy/resolve');
    assert.ok(transform && resolve && pre.length);
    console.info('调阅采样', JSON.stringify({ totalMs: ms, candidates: pre.length,
        resolveMs: Math.round(resolve.headersMs), precheckMs: Math.round(pre.reduce((n, r) => n + r.headersMs, 0)),
        transformHeadersMs: Math.round(transform.headersMs), cipherBodyMs: +transform.bodyMs.toFixed(2), cipherBytes: transform.bytes }));
    if (retryReceipt) {
        await box.getByRole('button', { name: '重试记录' }).click();
        await box.getByRole('button', { name: '重试记录' }).waitFor({ state: 'hidden' });
    }
    for (const [i, bytes] of fixture.originals.entries()) {
        if (i) {
            await box.locator('.el-select').click();
            await page.getByRole('option', { name: path.basename(fixture.files[i]), exact: true }).click();
        }
        const target = path.join(fixture.home, randomBytes(8).toString('hex') + '.saved');
        await app.evaluate(({ dialog }, output) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: output }); }, target);
        await box.getByRole('button', { name: '下载附件' }).click();
        for (let attempt = 0; attempt < 100; attempt++) {
            try { if ((await readFile(target)).equals(bytes)) break; } catch (e) { if (e.code !== 'ENOENT') throw e; }
            await delay(60);
        }
        assert.deepEqual(await readFile(target), bytes);
    }
    await box.getByRole('button', { name: '完成' }).click();
    await box.waitFor({ state: 'hidden' });
    return ms;
}

test('T07–T10 医生同码调阅，医院审批后按新任职核验每次交付', async t => {
    const tools = JSON.parse(await readFile(path.join(local, 'tools.json')));
    const { demoPassword } = JSON.parse(await readFile(path.join(local, 'local-secrets.json')));
    const mysql = path.join(path.dirname(tools.mysqld), 'mysql.exe');
    function db(sql) {
        const r = spawnSync(mysql, ['--defaults-extra-file=' + path.join(local, 'mysql-client.ini'), '-N', '-B',
            '--default-character-set=utf8mb4', 'medilink_local'], { input: sql, encoding: 'utf8', windowsHide: true });
        assert.equal(r.status, 0, '本轮本机验收 SQL');
        return r.stdout.trim();
    }
    const suffix = randomBytes(4).toString('hex');
    const home = await mkdtemp(path.join(tmpdir(), 'medilink-t09-'));
    const names = ['转诊摘要-' + suffix + '.txt', '影像附件-' + suffix + '.bin'];
    const fixture = { home, report: 'T09-' + suffix, patient: 'TEST-P-' + suffix, files: names.map(n => path.join(home, n)),
        originals: [Buffer.from('虚构患者的联调病历 ' + suffix), process.env.MEDILINK_REFERRAL_LARGE_FILE === '1'
            ? randomBytes(8 * 1024 * 1024) : Buffer.from([0, 253, 254, 255, 13, 10, 1, 2, 0])] };
    const markers = [hospital, sourceHospital, department, ...selected, fixture.patient, fixture.report, ...names];
    const observer = await observeCloud(markers), { seen } = observer;
    const apps = [], doctors = [];
    const admin = await api('/user/login', null, { username: 'medadmin', password: demoPassword });
    const appointments = (token, body) => api('/privacy/appointment-requests', token, body);
    let hospitalBrowser;
    const incoming = page => page.getByRole('link', { name: '接收的共享', exact: true }).click();
    async function launch(actor, link) {
        const live = await desktop(path.join(home, actor.name), observer, actor.name, demoPassword, link);
        apps.push(live.app);
        return live;
    }
    const recordIds = "(SELECT id FROM ml_clinical_record WHERE source_record_no='" + fixture.report + "')";
    const codes = '(SELECT share_code FROM ml_privacy_grant WHERE record_id IN ' + recordIds + ')';
    const history = code => db("SELECT COUNT(*) FROM medilink_cloud.ml_cloud_open_history WHERE share_code='" + code + "'");
    let step = '准备测试成员';
    try {
        const attrs = await api('/admin/attribute/list?pageSize=1000', admin);
        const hospitalAttr = attrs.find(a => a.attributeName === '医院' && a.attributeValue === hospital);
        const approver = await createHospitalApprover(t, api, admin, hospitalAttr.attributeId);
        const sourceAttr = attrs.find(a => a.attributeName === '医院' && a.attributeValue === sourceHospital);
        const sourceAdmin = await createHospitalApprover(t, api, admin, sourceAttr.attributeId);
        for (const [prefix, hosp, title] of [['zh', sourceHospital, selected[0]], ['zhao', hospital, selected[0]],
            ['liu', hospital, selected[1]], ['jun', hospital, '住院医师']]) {
            const name = prefix + suffix;
            const h = attrs.find(a => a.attributeName === '医院' && a.attributeValue === hosp);
            assert.ok(h, '需准备医疗演示字典');
            await api('/admin/register', admin, { username: name, role: 'user', attributeID: [h.attributeId] });
            const actor = { name, native: db("SELECT user_id FROM ml_user WHERE username='" + name + "'") };
            doctors.push(actor);
            assert.match(actor.native, /^\d+$/);
            db("UPDATE ml_user u JOIN ml_user demo ON demo.username='drchen01' SET u.password=demo.password,u.salt=demo.salt WHERE u.username='" + name + "'");
            const members = await api('/admin/user/list?pageSize=1000', admin);
            actor.id = members.find(m => m.username === name).userId;
            const manager = hosp === sourceHospital ? sourceAdmin : approver;
            const row = await appointments(manager.token, { op: 'PROCESS', kind: 'ENTRY', userId: actor.id,
                requestRef: 'entry-' + name, expectedStatus: 'NONE', expectedKeyNo: 0, toJob: [hosp, department, title] });
            assert.equal(row.issuance, 'ISSUED');
            assert.equal(row.resultKeyNo, 1);
        }
        for (const [i, file] of fixture.files.entries()) await writeFile(file, fixture.originals[i]);

        step = '来源医生发布与复用';
        const owner = await launch(doctors[0]);
        // 提前载入三个路由，避免首次 Vite 依赖优化在真实调阅期间刷新桌面。
        for (const route of ['/shares', '/sharesToMe', '/files']) {
            await owner.page.goto(site + route, { waitUntil: 'networkidle' });
            await owner.page.locator('.workspace-main h1').waitFor();
            if (route === '/shares') await checkEmpty(owner.page, 'outgoing');
        }
        const first = await publish(owner.page, fixture, { inspectForm: true }), code = first.code;
        const duplicate = await publish(owner.page, fixture);
        assert.equal(duplicate.code, code); assert.equal(duplicate.reused, true);
        assert.equal(history(code), '0');
        await owner.page.getByRole('link', { name: '会诊工作台', exact: true }).click();
        const published = owner.page.getByRole('link', { name: /发起的转诊共享/ });
        assert.equal(await published.locator('strong').textContent(), '1项', '复用原码只计一次');
        assert.equal(await owner.page.getByRole('link', { name: /已调阅病历/ }).locator('strong').textContent(), '0份');
        await published.click();
        const row = owner.page.getByRole('row').filter({ hasText: code });
        await row.waitFor();
        await checkSearchOrder(owner.page, code);
        await owner.page.emulateMedia({ reducedMotion: 'reduce' });
        await row.getByRole('button', { name: '查看策略' }).click();
        const treeDialog = owner.page.getByRole('dialog', { name: '查看访问策略' });
        const treeLabel = await treeDialog.locator('.access-tree-stage').getAttribute('aria-label');
        for (const text of ['AND', 'OR', hospital, department, ...selected]) assert.ok(treeLabel.includes(text));
        const circleNodes = scope => scope.locator('svg path[fill="#30946d"]');
        await circleNodes(treeDialog).first().waitFor();
        const referenceMarker = await circleNodes(treeDialog).first().boundingBox();
        await treeDialog.locator('.el-dialog__headerbtn').click();
        await row.getByRole('button', { name: '查看编号' }).click();
        const codeDialog = owner.page.getByRole('dialog', { name: '病历编号' });
        await codeDialog.getByRole('button', { name: '复制链接' }).click();
        await owner.page.getByText('已复制', { exact: true }).last().waitFor();
        const link = await owner.app.evaluate(({ clipboard }) => clipboard.readText());
        assert.equal(link, site + '/sharesToMe?code=' + code);
        await codeDialog.locator('.el-dialog__headerbtn').click();
        t.diagnostic('桌面发布 ' + first.ms + ' ms，同条件复用原码，发起人可查看完整策略树并复制调阅链接。');

        step = '未选职称与个人空历史';
        const junior = await launch(doctors[3]);
        await incoming(junior.page);
        const initialTransforms = seen.transforms;
        await refused(junior.page, code, /任职不满足/);
        assert.equal(seen.transforms, initialTransforms);
        assert.equal(history(code), '0');
        await junior.app.close(); apps.pop();

        step = '两位医生恢复同码附件';
        const zhao = await launch(doctors[1], link);
        assert.equal(await zhao.page.getByRole('textbox', { name: '病历编号或调阅链接' }).inputValue(), code);
        seen.damagedTransfer = true;
        await refused(zhao.page, code, /完整性校验失败/);
        assert.equal(seen.damagedTransfer, false);
        assert.equal(history(code), '0');
        seen.interruptedReceipt = true;
        const msZhao = await accept(zhao, null, fixture, false, true);
        assert.equal(history(code), '1');
        const zhaoAck = seen.ack;
        assert.ok(zhaoAck);
        const liu = await launch(doctors[2]);
        await incoming(liu.page);
        await checkEmpty(liu.page, 'incoming');
        const msLiu = await accept(liu, link, fixture);
        assert.equal(history(code), '2');
        const liuAck = seen.ack;
        assert.ok(liuAck && liuAck.ticket !== zhaoAck.ticket);
        const ack = async (ticket, body) => (await fetch(cloud + '/privacy/opens', { method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-MediLink-Reader': ticket }, body })).json();
        assert.equal((await ack(zhaoAck.ticket, zhaoAck.body)).code, 0);
        assert.notEqual((await ack(liuAck.ticket, zhaoAck.body)).code, 0);
        assert.equal(db("SELECT COUNT(DISTINCT subject_ref) FROM medilink_cloud.ml_cloud_open_history WHERE share_code='" + code + "'"), '2');
        await liu.page.getByPlaceholder('搜索调阅记录').fill('absent');
        await liu.page.getByPlaceholder('搜索调阅记录').press('Enter');
        await liu.page.locator('.friendly-state[data-state="search"]').getByText('没有找到调阅记录').waitFor();
        await liu.page.getByRole('button', { name: '清空搜索' }).click();
        await liu.page.getByRole('row').filter({ hasText: code }).waitFor();
        await liu.page.getByPlaceholder('搜索调阅记录').fill(code.slice(-6));
        await liu.page.getByPlaceholder('搜索调阅记录').press('Enter');
        await accept(liu, code, fixture, true);
        assert.equal(history(code), '2');
        t.diagnostic('从点击调阅到显示原文，主治医师 ' + msZhao + ' ms，主任医师 ' + msLiu + ' ms。两人下载的两个附件均逐字节一致。');

        step = '两位医生同时调阅';
        await Promise.all([zhao.page, liu.page].map(async page => {
            await startRead(page, code);
            const box = page.getByRole('dialog', { name: '查看病历' });
            await box.locator('.text-preview').waitFor();
            assert.equal(await box.locator('.text-preview').textContent(), fixture.originals[0].toString());
            await box.getByRole('button', { name: '完成' }).click();
            await box.waitFor({ state: 'hidden' });
        }));
        assert.equal(history(code), '2');
        t.diagnostic('两个独立客户端同时发起调阅，均收到正确原文，每人保留一条历史。');
        await zhao.page.getByRole('link', { name: '会诊工作台', exact: true }).click();
        const readStat = zhao.page.getByRole('link', { name: /已调阅病历/ });
        await readStat.waitFor();
        assert.equal(await readStat.locator('strong').textContent(), '1份', '多次调阅及同事复核不重复计算');
        assert.equal(await zhao.page.getByRole('link', { name: /发起的转诊共享/ }).locator('strong').textContent(), '0项');
        assert.equal(await zhao.page.getByText('医院协作分布').count(), 0);

        step = '两轮中途调岗、即时换钥';
        const { chromium } = require(process.env.MEDILINK_PLAYWRIGHT_PATH || 'playwright');
        hospitalBrowser = await chromium.launch(process.env.MEDILINK_CHROME_PATH
            ? { executablePath: process.env.MEDILINK_CHROME_PATH } : { channel: 'chrome' });
        const adminContext = await hospitalBrowser.newContext();
        await adminContext.addCookies([{ name: 'login_token', value: approver.token, url: site }]);
        const review = await adminContext.newPage();
        await review.goto(site + '/');
        await review.getByRole('heading', { name: '医院工作台' }).waitFor();
        await review.getByRole('link', { name: '任职审批', exact: true }).click();
        await review.waitForURL(url => url.pathname === '/admin/home');
        const todoTab = review.getByRole('radio', { name: /^待处理/ });
        const doneTab = review.getByRole('radio', { name: /^已办理/ });
        const chooseQueue = radio => review.locator('.el-radio-button').filter({ has: radio }).click();
        await review.getByRole('heading', { name: '任职审批' }).waitFor();
        assert.ok(await todoTab.isChecked());
        assert.equal(await review.getByRole('button', { name: /申请任职变更|调岗|转岗/ }).count(), 0);
        const pending = review.getByRole('row').filter({ hasText: doctors[1].name }).filter({ hasText: '待审批' });
        const handled = review.getByRole('row').filter({ hasText: doctors[1].name }).filter({ hasText: '转岗' });
        await zhao.page.emulateMedia({ reducedMotion: 'reduce' });
        await requestTransfer(zhao.page);
        const identityTree = zhao.page.locator('.identity-tree-panel .access-tree-stage');
        await identityTree.locator('svg').getByText(doctors[1].name, { exact: true }).waitFor();
        const spine = await circleNodes(identityTree).evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
        assert.equal(spine.length, 3);
        for (const point of spine) {
            assert.ok(Math.abs(point.width - referenceMarker.width) < 1 && Math.abs(point.height - point.width) < 1, '身份树和策略树的绿色圆节点等大');
            assert.ok(Math.abs(point.x - spine[0].x) < 1, '单项身份属性沿纵向排列');
        }
        assert.ok(spine[0].y < spine[1].y && spine[1].y < spine[2].y);
        await review.getByRole('button', { name: '刷新任职记录' }).click();
        await pending.waitFor();
        const reviewSize = review.viewportSize();
        await review.setViewportSize({ width: 390, height: 844 });
        const rejectButton = await pending.getByRole('button', { name: '驳回' }).boundingBox();
        assert.ok(rejectButton.x >= 0 && rejectButton.x + rejectButton.width <= 390, '窄窗口直接显示审批操作');
        await review.setViewportSize(reviewSize);
        await pending.getByRole('button', { name: '驳回' }).click();
        await review.getByRole('dialog', { name: '驳回任职申请' }).getByRole('textbox').fill('请核实科室');
        await review.getByRole('button', { name: '确认驳回' }).click();
        await pending.waitFor({ state: 'hidden' });
        await chooseQueue(doneTab);
        await handled.filter({ hasText: '已驳回' }).filter({ hasText: '请核实科室' }).waitFor();
        assert.equal(await review.getByRole('button', { name: '批准', exact: true }).count(), 0);
        await chooseQueue(todoTab);
        await zhao.page.getByRole('button', { name: '刷新任职记录' }).click();
        await zhao.page.getByRole('row').filter({ hasText: '已驳回' }).filter({ hasText: '请核实科室' }).waitFor();
        await requestTransfer(zhao.page);
        await review.getByRole('button', { name: '刷新任职记录' }).click();
        await pending.waitFor();
        await incoming(zhao.page);
        await accept(zhao, code, fixture);
        const pre = seen.pre, transforms = seen.transforms;
        seen.beforeDelivery = async () => {
            await pending.getByRole('button', { name: '批准' }).click();
            await pending.waitFor({ state: 'hidden' });
        };
        await refused(zhao.page, code, /已失效|重新调阅/);
        await chooseQueue(doneTab);
        await handled.filter({ hasText: '已通过' }).filter({ hasText: approver.username }).waitFor();
        assert.ok(seen.pre > pre && seen.transforms === transforms + 1 && !seen.beforeDelivery);
        await refused(zhao.page, code, /任职不满足/);
        assert.equal(seen.transforms, transforms + 1);
        assert.equal(db('SELECT key_no FROM ml_key_version WHERE user_id=' + doctors[1].native + " AND status='VALID'"), '2');
        const subject = db('SELECT subject_ref FROM ml_key_version WHERE user_id=' + doctors[1].native + ' LIMIT 1');
        assert.ok((await readFile(path.join(home, doctors[1].name, '.medilink/scheme-one', subject, '2.s1.sk'))).length > 0);
        await accept(liu, code, fixture, true);
        t.diagnostic('同码复核、本人历史、重复回执和历史搜索通过。两轮之间调岗立即阻止旧钥交付，再次调阅同步 K2。');

        step = '最后任职离岗与返岗';
        const neuro = [hospital, '神经内科', selected[0]];
        const departure = await appointments(approver.token, { op: 'PROCESS', kind: 'LEAVE', userId: doctors[1].id,
            fromJob: neuro, expectedKeyNo: 2, expectedStatus: 'VALID', requestRef: 'leave-' + suffix });
        assert.equal(departure.issuance, 'DISABLED');
        const returning = await api('/user/login', null, { username: doctors[1].name, password: demoPassword });
        assert.equal((await api('/privacy/keys', returning, { op: 'SYNC' })).status, 'REVOKED');
        await review.getByRole('link', { name: '本院成员', exact: true }).click();
        await review.getByRole('textbox', { name: '搜索协作成员' }).fill(doctors[1].name);
        assert.deepEqual(await review.locator('main h1').allTextContents(), ['本院成员']);
        await review.getByRole('button', { name: '办理任职 ' + doctors[1].name }).click();
        const onboard = review.getByRole('dialog', { name: '办理任职' });
        for (const [field, value] of [['医院', neuro[0]], ['新科室', neuro[1]], ['新职称', neuro[2]]]) {
            await onboard.locator('.el-select').filter({ has: review.getByRole('combobox', { name: field, exact: true }) }).click();
            await review.getByRole('option', { name: value, exact: true }).click();
        }
        await onboard.getByRole('button', { name: '确认办理' }).click();
        await onboard.waitFor({ state: 'hidden' });
        const restored = await api('/privacy/keys', returning, { op: 'SYNC' });
        assert.equal(restored.keyNo, 3);
        assert.equal(restored.bundle.subjectRef, subject);
        t.diagnostic('T10 医生申请、医院驳回和批准、最后离岗、原账号返岗均通过。');

        step = '共享撤销、到期与报告作废';
        const decide = async (code, action) => {
            await owner.page.getByRole('link', { name: '发起的共享', exact: true }).click();
            const r = owner.page.getByRole('row').filter({ hasText: code });
            await r.getByRole('button', { name: action, exact: true }).click();
            const dialog = owner.page.getByRole('dialog', { name: action, exact: true });
            await dialog.getByRole('button', { name: '确认', exact: true }).click();
            await owner.page.getByText(action === '撤销共享' ? '共享已撤销' : '报告版本已作废', { exact: true }).last().waitFor();
        };
        seen.beforeDelivery = () => decide(code, '撤销共享');
        await refused(liu.page, code, /已失效|已撤销/);
        assert.equal(seen.beforeDelivery, null);
        const fresh = await publish(owner.page, fixture, { reissue: true });
        assert.notEqual(fresh.code, code);
        await refused(liu.page, code, /已失效/);
        seen.beforeDelivery = async () => {
            db("UPDATE ml_privacy_grant SET expires_at=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 SECOND) WHERE share_code='" + fresh.code + "'");
        };
        await refused(liu.page, fresh.code, /已失效/);
        assert.equal(seen.beforeDelivery, null);
        const last = await publish(owner.page, fixture, { reissue: true });
        assert.notEqual(last.code, fresh.code);
        seen.beforeDelivery = () => decide(last.code, '作废报告版本');
        await refused(liu.page, last.code, /已失效/);
        assert.equal(seen.beforeDelivery, null);
        assert.equal(history(fresh.code), '0'); assert.equal(history(last.code), '0');
        await owner.page.getByRole('link', { name: '会诊工作台', exact: true }).click();
        assert.equal(await published.locator('strong').textContent(), '3项', '撤销或到期后用新码发布分别计数');
        assert.deepEqual(await owner.page.locator('.sharing-health dd').allTextContents(), ['0', '1', '1', '1']);

        step = '核对云端实际请求、存储和日志';
        const storage = db('SELECT CONCAT_WS(CHAR(9),object_key,manifest_json,CONVERT(ct_header USING utf8mb4)) FROM medilink_cloud.ml_cloud_package WHERE share_code IN ' + codes);
        const logs = await Promise.all(['stdout', 'stderr'].map(s => readFile(path.join(local, 'logs/privacy-cloud.' + s + '.log'), 'utf8')));
        assert.ok(storage.length > 0);
        for (const marker of markers) {
            assert.ok(!storage.includes(marker));
            assert.ok(logs.every(log => !log.includes(marker)));
        }
        assert.equal(seen.error, null);
        t.diagnostic('撤销、到期和作废均在预检通过后阻止交付，新码与旧码各自生效。已核对云端实际收包、库字段和日志中的测试标识。');
    } catch (e) {
        throw new Error(step + '：' + (seen.error?.message || e.message), { cause: e });
    } finally {
        if (hospitalBrowser) await hospitalBrowser.close();
        for (const app of apps.reverse()) await app.close();
        await observer.close();
        const objects = db('SELECT object_key FROM medilink_cloud.ml_cloud_package WHERE share_code IN ' + codes).split(/\s+/).filter(Boolean);
        db('START TRANSACTION; DELETE FROM medilink_cloud.ml_cloud_open_history WHERE share_code IN ' + codes +
            '; DELETE FROM medilink_cloud.ml_cloud_package WHERE share_code IN ' + codes + '; DELETE FROM ml_privacy_grant WHERE record_id IN ' + recordIds +
            "; DELETE FROM ml_clinical_record WHERE source_record_no='" + fixture.report + "'; COMMIT;");
        for (const obj of objects) {
            assert.match(obj, /^[a-f0-9]{64}$/);
            await rm(path.join(local, 'privacy-cloud/objects', obj), { force: true });
        }
        for (const actor of doctors) {
            assert.match(actor.native, /^\d+$/);
            const subject = db('SELECT subject_ref FROM ml_key_version WHERE user_id=' + actor.native + ' LIMIT 1');
            const own = ' WHERE user_id=' + actor.native;
            db('START TRANSACTION; DELETE FROM ml_appointment_request WHERE doctor_user_id=' + actor.native +
                '; DELETE FROM ml_key_version' + own + '; DELETE FROM ml_user_attribute' + own +
                '; DELETE FROM ml_user_file' + own + '; DELETE FROM ml_user' + own + " AND username='" + actor.name + "'; COMMIT;");
            if (subject) {
                assert.match(subject, /^[0-9a-f-]{36}$/);
                await rm(path.join(local, 'crypto/scheme-one/keys', subject), { recursive: true, force: true });
            }
            await rm(path.join(local, 'crypto/SK', actor.native + '.properties'), { force: true });
        }
        assert.equal(path.dirname(home), path.resolve(tmpdir()));
        assert.ok(path.basename(home).startsWith('medilink-t09-'));
        await rm(home, { force: true, recursive: true, maxRetries: 3 });
    }
});

test('工作台文件共享、资料上传和属性导入沿用原有入口', async () => {
    const { chromium } = require(process.env.MEDILINK_PLAYWRIGHT_PATH || 'playwright');
    const { demoPassword } = JSON.parse(await readFile(path.join(local, 'local-secrets.json')));
    const token = await api('/user/login', null, { username: 'drliu01', password: demoPassword });
    const browser = await chromium.launch(process.env.MEDILINK_CHROME_PATH
        ? { executablePath: process.env.MEDILINK_CHROME_PATH } : { channel: 'chrome' });
    try {
        const context = await browser.newContext();
        const loginPage = await context.newPage();
        for (const width of [1360, 390]) {
            await loginPage.setViewportSize({ width, height: 850 });
            await loginPage.goto(site + '/login');
            await loginPage.getByRole('button', { name: '登录协作空间' }).waitFor();
            assert.doesNotMatch(await loginPage.locator('body').innerText(), /账号由机构管理员统一分配|支持本地加密与解密|登录你的账号|点击填入账号/);
            assert.ok(await loginPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
            await capture(loginPage, 'login-' + width);
        }
        await loginPage.close();
        await context.addCookies([{ name: 'login_token', value: token, url: site }]);
        const page = await context.newPage();
        const cleanPages = async routes => {
            for (const route of routes) {
                await page.goto(site + route);
                await page.locator('.workspace-main h1').waitFor();
                assert.equal(new URL(page.url()).pathname, route);
                assert.equal(await page.locator('.collection-heading p, .friendly-state__whisper, .access-tree-caption, .panel-footer, .admin-guide').count(), 0, route);
            }
        };
        await cleanPages(['/dashboard', '/files', '/docs', '/imgs', '/videos', '/musics', '/shares', '/sharesToMe', '/recycles', '/security']);
        for (const [label, route] of [['接收的文件共享', '/sharesToMe'], ['发起的文件共享', '/shares']]) {
            await page.goto(site + '/dashboard');
            await page.getByRole('navigation', { name: '我的工作概览' }).getByRole('link', { name: new RegExp(label) }).click();
            await page.waitForURL(u => u.pathname === route && u.searchParams.get('tab') === 'file');
            assert.equal(await page.getByRole('radio', { name: '文件共享' }).isChecked(), true);
            assert.equal(await page.getByText('查看密文', { exact: true }).count(), 0);
        }
        await page.goto(site + '/files');
        await page.getByRole('button', { name: '上传资料', exact: true }).click();
        const upload = page.getByRole('dialog', { name: '上传会诊资料' });
        await upload.locator('input[type=file]').waitFor({ state: 'attached' });
        const [chooser] = await Promise.all([
            page.waitForEvent('filechooser'), upload.getByRole('button', { name: '选择会诊资料' }).press('Enter')
        ]);
        assert.equal(chooser.isMultiple(), true);
        await upload.locator('.el-dialog__headerbtn').click();

        const admin = await api('/user/login', null, { username: 'medadmin', password: demoPassword });
        await context.addCookies([{ name: 'login_token', value: admin, url: site }]);
        await page.goto(site + '/admin/home');
        await page.getByRole('heading', { name: '协作成员' }).waitFor();
        assert.equal(await page.getByRole('heading', { name: '任职审批' }).count(), 0);
        await cleanPages(['/admin/user', '/admin/attribute']);
        await page.getByRole('button', { name: '批量导入' }).click();
        const dialog = page.getByRole('dialog', { name: '批量导入' });
        const picker = dialog.getByRole('button', { name: /选择属性文件/ });
        const [csv] = await Promise.all([page.waitForEvent('filechooser'), picker.click()]);
        await csv.setFiles({ name: '示例.csv', mimeType: 'text/csv', buffer: Buffer.from('属性,值\n科室,示例科室') });
        await dialog.getByRole('button', { name: '预览数据' }).click();
        await dialog.getByText('示例科室', { exact: true }).waitFor();
        await dialog.getByRole('button', { name: '重新上传' }).click();
        await picker.evaluate(element => {
            const transfer = new DataTransfer();
            transfer.items.add(new File(['a,b'], '再次选择.csv', { type: 'text/csv' }));
            element.dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer: transfer }));
        });
        await dialog.getByText('再次选择.csv', { exact: true }).waitFor();
    } finally {
        await browser.close();
    }
});
