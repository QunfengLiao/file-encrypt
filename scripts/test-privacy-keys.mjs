import assert from 'node:assert/strict';
import { createHospitalApprover, createTestDoctor } from './medical-demo/hospital-approver.mjs';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, rmdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const local = path.join(root, '.local');
const authority = path.join(local, 'crypto', 'scheme-one');
const hospital = '云州市中心医院';
const psychiatry = [hospital, '精神科', '主治医师'], sleep = [hospital, '睡眠医学科', '主治医师'];
const require = createRequire(import.meta.url);
const desktopCheck = process.env.MEDILINK_S1_ELECTRON_CHECK === '1';

async function api(url, token, body, headers = {}) {
    const response = await fetch('http://127.0.0.1:8082' + url, {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: token } : {}), ...headers },
        body: body ? JSON.stringify(body) : undefined
    });
    assert.equal(response.status, 200, url);
    const result = await response.json();
    if ((url === '/privacy/keys' || url.startsWith('/privacy/appointment-notices')) && result.code === 0) assert.equal(response.headers.get('cache-control'), 'no-store');
    return result;
}

function ok(result) {
    assert.equal(result.code, 0, result.message);
    return result.data;
}

function cli(role, method, params, expected = 'success') {
    const java = process.env.MEDILINK_S1_JAVA_HOME ? path.join(process.env.MEDILINK_S1_JAVA_HOME, 'bin/java') : 'java';
    const jar = path.join(root, 'crypto-cli/scheme-one/target/medilink-cpabe-s1.jar');
    const run = spawnSync(java, ['-Dfile.encoding=UTF-8', '-jar', jar, role], {
        input: JSON.stringify({ id: 1, method, params }) + '\n', encoding: 'utf8', windowsHide: true, timeout: 30000
    });
    assert.equal(run.status, 0, method);
    const reply = JSON.parse(run.stdout);
    assert.equal(reply.status, expected, method);
    return reply.result;
}

async function canOpen(doctorKey, packet, ciphertext, output) {
    const pre = cli('client', 'precheckToken', [doctorKey]);
    const checked = cli('cloud', 'precheck', [packet.header, pre.token]);
    const matched = cli('client', 'verify', [packet.verification, checked, pre.blind]);
    // 回归用例也检验不匹配的私钥无法通过文件认证。
    const round = cli('client', 'decryptToken', [doctorKey]);
    const partial = cli('cloud', 'transform', [packet.header, round.token]);
    cli('client', 'open', [packet.header, packet.verification, partial, round.blind, ciphertext, output], matched ? 'success' : 'error');
    return matched;
}

async function openDesktop(home, tools, username, password) {
    const playwright = require(process.env.MEDILINK_PLAYWRIGHT_PATH || 'playwright');
    const client = path.join(root, 'desktop-client');
    const env = { ...process.env, JAVA_HOME: path.dirname(path.dirname(tools.java)),
        MEDILINK_CLIENT_HOME: home, MEDILINK_CLIENT_DATA: path.join(home, 'config') };
    delete env.ELECTRON_RUN_AS_NODE;
    const app = await playwright._electron.launch({ executablePath: require(path.join(client, 'node_modules/electron')),
        args: [client], env, cwd: client });
    try {
        const page = await app.firstWindow();
        await page.locator('#login-username').fill(username);
        await page.locator('#login-password').fill(password);
        const response = page.waitForResponse(r => r.request().method() === 'POST' && new URL(r.url()).pathname.endsWith('/user/login'));
        await page.getByRole('button', { name: '登录协作空间' }).click();
        const token = ok(await (await response).json());
        await page.waitForURL(url => url.pathname === '/dashboard', { timeout: 60000 });
        return { app, page, playwright, token };
    } catch (e) { await app.close(); throw e; }
}

async function removeJobInAdmin(playwright, admin, username) {
    const browser = await playwright.chromium.launch(process.env.MEDILINK_CHROME_PATH
        ? { executablePath: process.env.MEDILINK_CHROME_PATH } : { channel: 'chrome' });
    try {
        const context = await browser.newContext();
        await context.addCookies([{ name: 'login_token', value: admin, url: 'http://localhost:3000' }]);
        const page = await context.newPage();
        await page.goto('http://localhost:3000/admin/user');
        await page.getByRole('textbox', { name: '搜索协作成员' }).fill(username);
        await page.getByRole('button', { name: '办理任职 ' + username }).click();
        const form = page.getByRole('dialog', { name: '办理任职' });
        await form.getByText('离岗', { exact: true }).click();
        await form.locator('.el-select').filter({ has: page.getByRole('combobox', { name: '原任职' }) }).click();
        await page.getByRole('option', { name: psychiatry.join(' · '), exact: true }).click();
        await form.getByRole('button', { name: '确认办理' }).click();
        await form.waitFor({ state: 'hidden' });
    } finally { await browser.close(); }
}

test('T05 院端按完整任职签发，本人同步，调岗后用新钥调阅', async t => {
    const tools = JSON.parse(await readFile(path.join(local, 'tools.json'), 'utf8'));
    const { demoPassword } = JSON.parse(await readFile(path.join(local, 'local-secrets.json'), 'utf8'));
    const username = 's1z' + randomBytes(5).toString('hex');
    const sql = statement => {
        const mysql = path.join(path.dirname(tools.mysqld), 'mysql.exe');
        const run = spawnSync(mysql, ['--defaults-extra-file=' + path.join(local, 'mysql-client.ini'),
            '--batch', '--skip-column-names', '--default-character-set=utf8mb4', 'medilink_local'], { input: statement, encoding: 'utf8', windowsHide: true });
        assert.equal(run.status, 0, '本地测试库操作');
        return run.stdout.trim();
    };
    const login = async who => ok(await api('/user/login', null, { username: who, password: demoPassword }));
    const platform = await login('medadmin');
    let admin, otherAdmin;
    const testHome = await mkdtemp(path.join(tmpdir(), 'medilink-s1-keys-'));
    const added = [];
    let userId, nativeId, subject, doctor, desktop, originalFame;
    const attrs = async () => ok(await api('/admin/attribute/list?pageSize=1000', platform));
    const rawUser = '(SELECT user_id FROM ml_user WHERE username=\'' + username + '\')';
    const ownKeys = " WHERE scheme_type='CPABE_S1' AND user_id=" + rawUser;
    const dbKeys = ' FROM ml_key_version' + ownKeys;
    const versionStatus = n => sql('SELECT status' + dbKeys + ' AND key_no=' + n);
    const keys = (actor, body) => api('/privacy/keys', actor, body);
    const notices = async (token, query = '') => ok(await api('/privacy/appointment-notices' + query, token));
    const sync = async () => ok(await keys(doctor, { op: 'SYNC' }));
    const view = async () => ok(await keys(admin, { op: 'VIEW', userId }));
    const change = (keyNo, status, appointments) => keys(admin, { op: 'CHANGE', userId, expectedKeyNo: keyNo, expectedStatus: status, appointments });
    const clientKey = n => path.join(testHome, '.medilink', 'scheme-one', subject, n + '.s1.sk');
    const fameKey = path.join(testHome, '.medilink', username + '.sk');
    try {
        let dict = await attrs();
        for (const department of [psychiatry[1], sleep[1]]) {
            if (dict.some(a => a.attributeName === '科室' && a.attributeValue === department)) continue;
            ok(await api('/admin/attribute/add', platform, { attributeName: '科室', attributeValue: department }));
            dict = await attrs();
            added.push(dict.find(a => a.attributeName === '科室' && a.attributeValue === department).attributeId);
        }
        const memberHospital = dict.find(a => a.attributeName === '医院' && a.attributeValue === hospital);
        const allowed = async (...args) => ok(await api(...args));
        const secondHospital = dict.find(a => a.attributeName === '医院' && a.attributeValue === '海川大学附属第一医院');
        const invalidAdmin = await api('/admin/register', platform, { username, role: 'hospital_admin',
            attributeID: [memberHospital.attributeId, secondHospital.attributeId] });
        assert.notEqual(invalidAdmin.code, 0, '同一医院管理员账号只绑定一家医院');
        admin = (await createHospitalApprover(t, allowed, platform, memberHospital.attributeId)).token;
        otherAdmin = (await createHospitalApprover(t, allowed, platform, secondHospital.attributeId)).token;
        const enrolled = ok(await api('/privacy/appointment-requests', admin, { op: 'ENROLL', username }));
        const members = ok(await api('/admin/user/list?pageSize=1000', platform));
        userId = members.find(m => m.username === username).userId;
        assert.equal(enrolled.userId, userId);
        assert.equal(ok(await api('/privacy/appointment-requests', admin, { op: 'ENROLL', username })).userId, userId);
        assert.equal(ok(await api('/privacy/appointment-requests', admin, { op: 'MEMBERS', keyword: username }))[0].userId, userId);
        assert.deepEqual(ok(await api('/privacy/appointment-requests', otherAdmin, { op: 'MEMBERS', keyword: username })), []);
        assert.notEqual((await api('/admin/user/list', admin)).code, 0);
        nativeId = sql('SELECT user_id FROM ml_user WHERE username=\'' + username + '\'');
        assert.match(nativeId, /^\d+$/);
        // 测试账号复用本机演示登录口令，单向复制到随机创建的账号。
        sql('UPDATE ml_user u JOIN ml_user demo ON demo.username=\'drchen01\' SET u.salt=demo.salt,u.password=demo.password WHERE u.username=\'' + username + '\'');
        doctor = await login(username);
        assert.equal((await sync()).status, 'NONE');
        assert.deepEqual(await notices(doctor), [], '未入岗不能凭资料中的医院读取公告');
        assert.deepEqual(await notices(platform), [], '平台账号不属任何医院');
        assert.equal((await api('/privacy/appointment-notices')).code, 10, '未登录不可查看公告');
        assert.notEqual((await api('/privacy/appointment-notices?page=0', admin)).code, 0);
        assert.deepEqual((await view()).hospitals, [hospital]);
        for (const actor of [null, doctor]) assert.notEqual((await keys(actor, { op: 'VIEW', userId })).code, 0);
        assert.notEqual((await keys(doctor, { op: 'CHANGE', userId, expectedKeyNo: 0, expectedStatus: 'NONE', appointments: [sleep] })).code, 0);
        assert.notEqual((await keys(admin, { op: 'SYNC', userId })).code, 0);
        assert.notEqual((await keys(admin, { op: 'VIEW', userId: members.find(m => m.username === 'drwang01').userId })).code, 0);
        assert.notEqual((await change(0, 'NONE', [['海川大学附属第一医院', sleep[1], sleep[2]]])).code, 0);
        assert.notEqual((await change(0, 'NONE', [[hospital, sleep[1], '主治及以上']])).code, 0);
        assert.equal(ok(await change(0, 'NONE', [sleep])).keyNo, 1);
        const firstPage = await notices(doctor, '?hospital=other');
        assert.ok(firstPage.some(row => row.doctorName === username && row.kind === 'ENTRY'));
        assert.ok(firstPage.every(row => row.hospital === hospital));
        assert.deepEqual(firstPage, await notices(admin));
        const publicFields = ['doctorName', 'hospital', 'kind', 'fromDepartment', 'fromTitle', 'toDepartment', 'toTitle', 'decidedAt'];
        assert.ok(firstPage.every(row => Object.keys(row).every(key => publicFields.includes(key))));
        assert.deepEqual(await notices(doctor, '?page=100000'), []);
        await t.test('同院医生互见入岗公告，外院用户不可见', async sub => {
            const colleague = await createTestDoctor(sub, allowed, platform, { token: admin });
            await colleague.processJob({ token: admin }, 'ENTRY', psychiatry);
            assert.ok((await notices(doctor)).some(row => row.doctorName === colleague.username));
            assert.ok((await notices(colleague.token)).some(row => row.doctorName === username));
            assert.ok(!(await notices(otherAdmin)).some(row => row.doctorName === colleague.username));
        });
        assert.equal(ok(await change(1, 'VALID', [psychiatry])).keyNo, 2);
        const k3 = ok(await change(2, 'VALID', [sleep, psychiatry, sleep]));
        assert.equal(k3.ready, true);
        assert.equal(k3.keyNo, 3);
        assert.equal(k3.appointments.length, 2);
        assert.ok(!k3.bundle);
        const k3Bundle = (await sync()).bundle;
        subject = k3Bundle.subjectRef;
        assert.match(subject, /^[0-9a-f-]{36}$/);
        assert.equal(k3Bundle.keys.length, 2);
        const publicKey = cli('ta', 'publicKey', [authority]);
        const original = Buffer.from([0, 255, 22, 19, 10]);
        const input = path.join(testHome, 'original'), ciphertext = path.join(testHome, 'report.ct');
        await writeFile(input, original);
        const packet = cli('client', 'encrypt', [publicKey, psychiatry, input, ciphertext]);
        const wanted = k3Bundle.appointments.findIndex(job => job[1] === psychiatry[1]);
        const output = path.join(testHome, 'before');
        assert.equal(await canOpen(k3Bundle.keys[wanted], packet, ciphertext, output), true);
        assert.deepEqual(await readFile(output), original);
        if (desktopCheck) {
            desktop = await openDesktop(testHome, tools, username, demoPassword);
            doctor = desktop.token;
            assert.ok(existsSync(clientKey(3)), '登录时同步 K3');
            originalFame = await readFile(fameKey);
            await desktop.page.goto('http://localhost:3000/security');
            await desktop.page.getByText('当前版本 K3 已同步', { exact: true }).waitFor();
            await removeJobInAdmin(desktop.playwright, admin, username);
        }
        const repeats = await Promise.all([change(3, 'VALID', [sleep]), change(3, 'VALID', [sleep])]);
        for (const reply of repeats) assert.equal(ok(reply).keyNo, 4);
        assert.equal(versionStatus(3), 'REVOKED');
        assert.equal(sql('SELECT COUNT(*)' + dbKeys + ' AND live_slot=1'), '1');
        assert.notEqual((await change(3, 'VALID', [psychiatry])).code, 0);
        const k4 = (await sync()).bundle;
        assert.equal(k4.subjectRef, subject);
        assert.equal(k4.paramsId, k3Bundle.paramsId);
        assert.deepEqual(k4.appointments, [sleep]);
        const denied = path.join(testHome, 'denied');
        assert.equal(await canOpen(k4.keys[0], packet, ciphertext, denied), false);
        assert.equal(existsSync(denied), false);
        const otherCt = path.join(testHome, 'sleep.ct'), otherOutput = path.join(testHome, 'after');
        const other = cli('client', 'encrypt', [publicKey, sleep, input, otherCt]);
        assert.equal(await canOpen(k4.keys[0], other, otherCt, otherOutput), true);
        assert.deepEqual(await readFile(otherOutput), original);
        if (desktopCheck) {
            await desktop.page.getByRole('button', { name: '同步任职私钥' }).click();
            await desktop.page.getByText('当前版本 K4 已同步', { exact: true }).waitFor();
            const protectedKey = await readFile(clientKey(4));
            assert.equal(protectedKey.includes(Buffer.from('appointments')), false);
            const matches = await desktop.app.evaluate(({ safeStorage }, { sealed, expected }) =>
                safeStorage.decryptString(Buffer.from(sealed, 'base64')) === expected,
                { sealed: protectedKey.toString('base64'), expected: JSON.stringify(k4) });
            assert.ok(matches, 'Windows 保护的私钥文件可由本机恢复');
            assert.ok(originalFame.equals(await readFile(fameKey)), '旧 .sk 字节保持一致');
        }
        // 仅对随机测试医生制造一次写盘失败，然后从本人的 SYNC 补签同一版本。
        const blocked = path.join(authority, 'keys', subject, '5.s1.sk');
        await mkdir(blocked);
        try {
            assert.notEqual((await change(4, 'VALID', [psychiatry])).code, 0);
            assert.equal(versionStatus(4), 'REVOKED');
            const pending = await view();
            assert.equal(pending.keyNo, 5);
            assert.equal(pending.ready, false);
        } finally { await rmdir(blocked); }
        assert.equal((await sync()).bundle.keyNo, 5);
        sql('UPDATE ml_key_version SET expires_at=DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 SECOND)' + ownKeys + ' AND key_no=5');
        assert.deepEqual(await notices(doctor), [], '到期后看不到本院公告');
        const expired = await sync();
        assert.equal(expired.status, 'EXPIRED');
        assert.ok(!expired.bundle);
        assert.equal(ok(await change(5, 'EXPIRED', [psychiatry])).keyNo, 6);
        assert.equal(versionStatus(5), 'EXPIRED');
        assert.equal(ok(await change(6, 'VALID', [])).status, 'REVOKED');
        assert.ok(!(await sync()).bundle);
        assert.equal((await view()).keyNo, 6);
        if (desktopCheck) {
            await desktop.page.getByRole('button', { name: '同步任职私钥' }).click();
            await desktop.page.getByText('当前任职已停用', { exact: true }).waitFor();
        }
        // 由外院办理第二家医院的任职，旧属性中仍然只有本院。
        assert.deepEqual(await notices(doctor), [], '离岗后不能再查原医院');
        const outside = ['海川大学附属第一医院', '精神科', '主任医师'];
        const appointment = (token, body) => api('/privacy/appointment-requests', token, body);
        const processJob = async (actor, kind, number, status, fromJob, toJob) =>
            ok(await appointment(actor, { op: 'PROCESS', kind, userId, expectedKeyNo: number, expectedStatus: status,
                fromJob, toJob, requestRef: randomBytes(10).toString('hex') }));
        assert.equal(ok(await appointment(otherAdmin, { op: 'ENROLL', username })).userId, userId);
        assert.equal((await processJob(otherAdmin, 'ENTRY', 6, 'REVOKED', null, outside)).resultKeyNo, 7);
        assert.deepEqual((await view()).appointments, []);
        assert.deepEqual(await notices(doctor), await notices(otherAdmin));
        assert.ok((await notices(doctor)).every(row => row.hospital === outside[0]));
        assert.deepEqual(ok(await change(7, 'VALID', [sleep])).appointments, [sleep]);
        assert.equal((await sync()).bundle.appointments.length, 2);
        const remaining = ok(await change(8, 'VALID', []));
        assert.equal(remaining.status, 'VALID');
        assert.deepEqual(remaining.appointments, []);
        assert.deepEqual((await sync()).bundle.appointments, [outside]);

        const entry = { op: 'PROCESS', kind: 'ENTRY', userId, toJob: sleep,
            expectedKeyNo: 9, expectedStatus: 'VALID', requestRef: 'entry-' + username };
        const concurrent = await Promise.all([appointment(admin, entry), appointment(admin, entry)]);
        assert.equal(ok(concurrent[0]).requestId, ok(concurrent[1]).requestId);
        assert.equal(ok(concurrent[0]).resultKeyNo, 10);
        assert.deepEqual((await sync()).bundle.appointments.sort(), [outside, sleep].sort());

        const leave = { op: 'SUBMIT', kind: 'LEAVE', fromJob: sleep, expectedKeyNo: 10,
            expectedStatus: 'VALID', requestRef: 'leave-' + username };
        const published = await notices(doctor);
        assert.deepEqual(new Set(published.map(row => row.hospital)), new Set([hospital, outside[0]]));
        const ownRequest = ok(await appointment(doctor, leave));
        assert.equal(ok(await appointment(doctor, leave)).requestId, ownRequest.requestId);
        assert.match((await appointment(doctor, { ...leave, requestRef: 'duplicate-' + username })).message, /等待办理/);
        const outsideRequest = ok(await appointment(doctor, { ...leave, fromJob: outside, requestRef: 'outside-' + username }));
        assert.deepEqual(await notices(doctor), published, '待审批申请不进公告');
        assert.notEqual((await appointment(admin, { op: 'APPROVE', requestId: outsideRequest.requestId })).code, 0);
        assert.notEqual((await appointment(doctor, { op: 'APPROVE', requestId: ownRequest.requestId })).code, 0);
        assert.ok(!ok(await appointment(admin, { op: 'LIST', pendingOnly: true })).some(r => r.requestId === outsideRequest.requestId));
        for (const [actor, id] of [[platform, ownRequest.requestId], [otherAdmin, ownRequest.requestId]]) {
            assert.notEqual((await appointment(actor, { op: 'APPROVE', requestId: id })).code, 0);
        }
        assert.notEqual((await appointment(platform, { op: 'INBOX' })).code, 0);
        assert.notEqual((await keys(platform, { op: 'VIEW', userId })).code, 0);
        const otherInbox = ok(await appointment(otherAdmin, { op: 'INBOX', queue: 'PENDING' }));
        assert.ok(otherInbox.rows.some(row => row.requestId === outsideRequest.requestId));
        assert.ok(otherInbox.rows.every(row => row.hospital === outside[0]));
        const inbox = async queue => ok(await appointment(admin, { op: 'INBOX', queue }));
        const pending = await inbox('PENDING');
        const pendingCount = sql("SELECT COUNT(*) FROM ml_appointment_request WHERE hospital='" + hospital + "' AND status='PENDING'");
        assert.equal(pending.pending, Number(pendingCount));
        assert.ok(pending.rows.some(row => row.requestId === ownRequest.requestId));
        assert.ok(pending.rows.every(row => row.hospital === hospital && row.status === 'PENDING'));
        assert.notEqual((await appointment(doctor, { op: 'INBOX' })).code, 0);

        const blockedIssue = path.join(authority, 'keys', subject, '11.s1.sk');
        await mkdir(blockedIssue);
        try {
            const accepted = ok(await appointment(admin, { op: 'APPROVE', requestId: ownRequest.requestId }));
            assert.equal(accepted.issuance, 'WAITING');
            const done = await inbox('HANDLED');
            assert.equal(done.pending, pending.pending - 1);
            assert.equal(done.handled, pending.handled + 1);
            assert.ok(done.rows.every(row => row.hospital === hospital && row.status !== 'PENDING'));
            assert.ok(done.rows.some(row => row.requestId === ownRequest.requestId && row.issuance === 'WAITING'));
            assert.equal(versionStatus(10), 'REVOKED');
            const stale = ok(await appointment(otherAdmin, { op: 'INBOX', queue: 'HANDLED' })).rows
                .find(row => row.requestId === outsideRequest.requestId);
            assert.equal(stale.status, 'REJECTED');
            assert.match(stale.reason, /版本已变更/);
            assert.notEqual((await appointment(otherAdmin, { op: 'APPROVE', requestId: stale.requestId })).code, 0);
            if (desktop) {
                await desktop.page.getByText('变更记录', { exact: true }).click();
                await desktop.page.getByText('已通过 · 待签发', { exact: true }).waitFor();
            }
        } finally { await rmdir(blockedIssue); }
        if (desktop) {
            await desktop.page.getByRole('button', { name: '同步任职私钥' }).click();
            await desktop.page.getByText('当前版本 K11 已同步', { exact: true }).waitFor();
            await desktop.page.getByText('已通过 · 待签发', { exact: true }).waitFor({ state: 'hidden' });
        }
        assert.deepEqual(await notices(doctor), await notices(otherAdmin));
        assert.ok((await notices(admin)).some(row => row.doctorName === username && row.kind === 'LEAVE'));
        const recovered = await sync();
        assert.equal(recovered.keyNo, 11);
        assert.deepEqual(recovered.bundle.appointments, [outside]);
        const again = ok(await appointment(admin, { op: 'APPROVE', requestId: ownRequest.requestId }));
        assert.equal(again.issuance, 'ISSUED');
        assert.equal(again.resultKeyNo, 11);
        assert.equal(sql('SELECT COUNT(*)' + dbKeys + ' AND key_no=11'), '1');
        sql('UPDATE ml_key_version SET expires_at=UTC_TIMESTAMP()' + ownKeys + ' AND key_no=11');
        assert.equal((await sync()).status, 'EXPIRED');
        assert.notEqual((await change(11, 'EXPIRED', [])).code, 0);
        assert.equal((await view()).keyNo, 11);

        await processJob(otherAdmin, 'RENEW', 11, 'EXPIRED', outside, outside);
        assert.ok((await notices(doctor)).every(row => ['ENTRY', 'TRANSFER', 'LEAVE'].includes(row.kind)));
        await processJob(admin, 'ENTRY', 12, 'VALID', null, sleep);
        assert.deepEqual((await sync()).bundle.appointments.sort(), [sleep, outside].sort());
        const expire = async number => {
            sql('UPDATE ml_key_version SET expires_at=UTC_TIMESTAMP()' + ownKeys + ' AND key_no=' + number);
            assert.equal((await sync()).status, 'EXPIRED');
        };
        await expire(13);
        await processJob(admin, 'RENEW', 13, 'EXPIRED', sleep, sleep);
        assert.deepEqual((await sync()).bundle.appointments, [sleep]);
        const submit = async (number, ref, options = {}) => ok(await appointment(doctor, {
            ...leave, expectedKeyNo: number, requestRef: ref + username, ...options
        }));
        const state = async row => ok(await appointment(doctor, { op: 'LIST' })).find(r => r.requestId === row.requestId);
        const oldEntry = await submit(14, 'before-entry');
        await processJob(otherAdmin, 'ENTRY', 14, 'VALID', null, outside);
        assert.equal((await state(oldEntry)).status, 'REJECTED');
        await expire(15);
        ok(await change(15, 'EXPIRED', [sleep]));
        assert.deepEqual((await sync()).bundle.appointments, [sleep]);
        await processJob(otherAdmin, 'ENTRY', 16, 'VALID', null, outside);
        await expire(17);
        const transfer = await submit(17, 'transfer', { kind: 'TRANSFER', expectedStatus: 'EXPIRED', toJob: psychiatry });
        ok(await appointment(admin, { op: 'APPROVE', requestId: transfer.requestId }));
        assert.deepEqual((await sync()).bundle.appointments, [psychiatry]);
        await processJob(otherAdmin, 'ENTRY', 18, 'VALID', null, outside);
        await expire(19);
        await processJob(admin, 'ENTRY', 19, 'EXPIRED', null, sleep);
        assert.deepEqual((await sync()).bundle.appointments, [sleep]);
        t.diagnostic('两院兼任到期后，续签、直接变更、转岗和入岗均只签发本次核实的本院岗位。');

        const testDept = '测试科' + username;
        ok(await api('/admin/attribute/add', platform, { attributeName: '科室', attributeValue: testDept }));
        const departmentId = (await attrs()).find(a => a.attributeValue === testDept).attributeId;
        added.push(departmentId);
        const removeDept = () => api('/admin/attribute/delete?' + new URLSearchParams({ attributeIds: departmentId }), platform);
        const job = [hospital, testDept, sleep[2]];
        const oldChange = await submit(20, 'change', { kind: 'TRANSFER', toJob: job });
        assert.match((await removeDept()).message, /待处理任职申请/);
        ok(await change(20, 'VALID', [job]));
        assert.equal((await state(oldChange)).status, 'REJECTED');
        assert.match((await removeDept()).message, /有效任职/);
        const history = ok(await appointment(doctor, { op: 'LIST' }));
        assert.equal(history.length, 21);
        assert.equal(history[20].requestId, ok(await appointment(doctor, { op: 'LIST', page: 2 }))[0].requestId);
        assert.equal((await inbox('HANDLED')).rows.length, 20);

        const edit = async role => ok(await api('/admin/user/edit', platform, {
            userid: userId, username, role, attributeID: [memberHospital.attributeId]
        }));
        const { serviceToken } = JSON.parse(await readFile(path.join(local, 'privacy-cloud-secrets.json')));
        const issueTicket = async () => ok(await api('/privacy/grants?reader', doctor, {})).ticket;
        const checkTicket = ticket => api('/privacy/grants?service=CHECK', null,
            { phase: 'READER', ticket }, { 'X-MediLink-Service': serviceToken });
        await submit(21, 'role', { fromJob: job });
        const beforeEdit = await issueTicket();
        ok(await checkTicket(beforeEdit));
        await edit('hospital_admin');
        assert.equal(versionStatus(21), 'REVOKED');
        assert.notEqual((await api('/user/', doctor)).code, 0);
        assert.notEqual((await checkTicket(beforeEdit)).code, 0);
        const decision = ref => sql("SELECT CONCAT(status,reason) FROM ml_appointment_request WHERE doctor_user_id=" +
            nativeId + " AND request_ref='" + ref + username + "'");
        assert.match(decision('role'), /^REJECTED.*角色/);
        const hospitalLogin = await login(username);
        assert.notEqual((await api('/privacy/grants?reader', hospitalLogin, {})).code, 0);
        await edit('user');
        doctor = await login(username);
        assert.equal((await sync()).status, 'REVOKED');
        await processJob(admin, 'ENTRY', 21, 'REVOKED', null, sleep);
        await submit(22, 'delete');
        const beforeDelete = await issueTicket();
        ok(await checkTicket(beforeDelete));
        ok(await api('/admin/user/delete?' + new URLSearchParams({ userIds: userId }), platform));
        assert.notEqual((await checkTicket(beforeDelete)).code, 0);
        assert.equal(sql('SELECT status FROM ml_key_version WHERE user_id=' + nativeId + ' AND key_no=22'), 'REVOKED');
        assert.match(decision('delete'), /^REJECTED.*删除/);
        assert.equal(sql("SELECT COUNT(*) FROM ml_appointment_request WHERE status='PENDING' AND doctor_user_id=" + nativeId), '0');
        t.diagnostic('同院重复待审被拒绝，审批及直接办理会清理旧申请，字典引用、角色切换与删成员联动已验证。');
    } finally {
        if (desktop) await desktop.app.close();
        if (userId && /^\d+$/.test(nativeId)) {
            // 测试账号只建有根目录和医院属性，按创建时的账号 ID 一次清理。
            sql('START TRANSACTION; DELETE FROM ml_appointment_request WHERE doctor_user_id=' + nativeId +
                '; DELETE FROM ml_key_version WHERE user_id=' + nativeId + '; DELETE FROM ml_user_attribute WHERE user_id=' + nativeId
                + '; DELETE FROM ml_user_file WHERE user_id=' + nativeId + '; DELETE FROM ml_user WHERE user_id=' + nativeId
                + " AND username='" + username + "'; COMMIT;");
            await rm(path.join(local, 'crypto', 'SK', nativeId + '.properties'), { force: true });
        }
        for (const id of added) ok(await api('/admin/attribute/delete?' + new URLSearchParams({ attributeIds: id }), platform));
        if (subject && /^[0-9a-f-]{36}$/.test(subject)) await rm(path.join(authority, 'keys', subject), { recursive: true, force: true });
        await rm(testHome, { recursive: true, force: true, maxRetries: 3 });
    }
});
