import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { findMember } from './medical-demo/hospital-approver.mjs';

const client = fileURLToPath(new URL('../desktop-client', import.meta.url));
const require = createRequire(path.join(client, 'package.json'));
const { chromium, _electron } = require(process.env.MEDILINK_PLAYWRIGHT_PATH || 'playwright');
const site = 'http://localhost:3000';

async function request(route, token, body) {
    const response = await fetch('http://127.0.0.1:8082' + route, {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', ...(token && { Authorization: token }) },
        body: body && JSON.stringify(body)
    });
    return response.json();
}

async function api(route, token, body) {
    const result = await request(route, token, body);
    assert.equal(result.code, 0, result.message);
    return result.data;
}

test('成员管理与改密', async t => {
    const local = fileURLToPath(new URL('../.local', import.meta.url));
    const { demoPassword } = JSON.parse(await readFile(path.join(local, 'local-secrets.json')));
    const { mysqld } = JSON.parse(await readFile(path.join(local, 'tools.json')));
    const platform = await api('/user/login', null, { username: 'medadmin', password: demoPassword });
    const attrs = await api('/admin/attribute/list?pageSize=1000', platform);
    const hospital = attrs.find(attribute => attribute.attributeName === '医院').attributeId;
    const query = statement => execFileSync(path.join(path.dirname(mysqld), 'mysql.exe'), [
        '--defaults-extra-file=' + path.join(local, 'mysql-client.ini'), '-NB', 'medilink_local', '--execute', statement
    ], { encoding: 'utf8', windowsHide: true }).trim();
    const deleteMembers = (token, ...members) => api('/admin/user/delete?' +
        new URLSearchParams({ userIds: members.map(member => member.userId).join('__,__') }), token);

    async function createMember(t, role) {
        const username = 'memui' + randomBytes(5).toString('hex');
        await api('/admin/register', platform, { username, role, attributeID: [hospital] });
        const member = await findMember(api, platform, username);
        const id = query("SELECT user_id FROM ml_user WHERE username='" + username + "'");
        assert.match(id, /^\d+$/);
        t.after(async () => {
            if (query('SELECT user_id FROM ml_user WHERE user_id=' + id)) await deleteMembers(platform, member);
            await rm(path.join(local, 'crypto', 'SK', id + '.properties'), { force: true });
        });
        return { ...member, id };
    }

    await t.test('管理员可删除其他成员，自删和失败的批量操作完整保留数据', async t => {
        const actor = await createMember(t, 'admin');
        const doctor = await createMember(t, 'user');
        const other = await createMember(t, 'hospital_admin');
        const removed = await createMember(t, 'user');
        const adminToken = await api('/user/login', null, { username: actor.username, password: '12345678' });
        const doctorToken = await api('/user/login', null, { username: doctor.username, password: '12345678' });
        const renamed = 'memui' + randomBytes(5).toString('hex');
        await api('/admin/user/edit', platform, { userid: actor.userId, username: renamed, role: 'admin', attributeID: [hospital] });
        assert.ok((await findMember(api, adminToken, renamed)).currentUser);
        assert.equal((await findMember(api, adminToken, doctor.username)).currentUser, false);
        // 只读取临时账号、属性和目录的行标识，比较失败请求前后的同一批记录。
        const records = ({ id }) => query("SELECT CONCAT('user/', user_id) AS record_id FROM ml_user WHERE user_id=" + id +
            " UNION ALL SELECT CONCAT('attribute/', attribute_id) FROM ml_user_attribute WHERE user_id=" + id +
            " UNION ALL SELECT CONCAT('file/', file_id) FROM ml_user_file WHERE user_id=" + id + ' ORDER BY record_id');
        const before = [records(actor), records(doctor)];
        for (const snapshot of before) assert.match(snapshot, /^attribute\/\d+\s+file\/\d+\s+user\/\d+$/);

        await assert.rejects(deleteMembers(adminToken, actor), /不能删除自己/);
        await assert.rejects(deleteMembers(adminToken, doctor, actor), /不能删除自己/);
        assert.deepEqual([records(actor), records(doctor)], before);

        await deleteMembers(adminToken, removed);
        assert.equal(records(removed), '');
        await assert.rejects(deleteMembers(adminToken, doctor, removed), /用户信息不存在/);
        assert.equal(records(doctor), before[1]);
        assert.equal((await api('/user/', doctorToken)).username, doctor.username);

        await deleteMembers(adminToken, doctor, other, doctor);
        assert.deepEqual([records(doctor), records(other)], ['', '']);
        assert.equal(records(actor), before[0]);
        assert.equal((await request('/user/', doctorToken)).code, 10);
    });

    await t.test('桌面首次改密进入工作台，菜单改密成功后用新密码登录', async t => {
        const { username } = await createMember(t, 'user');
        const first = randomBytes(7).toString('hex'), second = randomBytes(7).toString('hex');
        const home = await mkdtemp(path.join(tmpdir(), 'medilink-member-ui-'));
        const env = { ...process.env, MEDILINK_CLIENT_HOME: home, MEDILINK_CLIENT_DATA: path.join(home, 'profile') };
        delete env.ELECTRON_RUN_AS_NODE;
        let app;
        try {
            app = await _electron.launch({ executablePath: require('electron'), args: [client], cwd: client, env });
            const page = await app.firstWindow();
            page.setDefaultTimeout(20000);
            await page.waitForURL(url => url.origin === site && url.pathname === '/login');
            const login = async password => {
                await page.locator('#login-username').fill(username);
                await page.locator('#login-password').fill(password);
                await page.getByRole('button', { name: '登录协作空间' }).click();
            };
            await page.locator('.login-options .el-checkbox:not(.is-disabled)').click();
            assert.ok(await page.getByRole('checkbox', { name: '记住密码' }).isChecked());
            await login('12345678');
            const dialog = page.getByRole('dialog', { name: '修改密码' });
            const old = dialog.getByLabel('旧密码', { exact: true });
            const next = dialog.getByLabel('新密码', { exact: true });
            const confirm = dialog.getByLabel('确认密码', { exact: true });
            await next.waitFor();
            await page.waitForFunction(() => document.activeElement === document.querySelector('.el-dialog input[autocomplete="new-password"]'));
            assert.equal(await old.count(), 0);
            await page.keyboard.press('Escape');
            assert.ok(await dialog.isVisible());
            await next.fill('short'); await confirm.fill(first);
            await dialog.getByRole('button', { name: '确定' }).click();
            await dialog.getByText('请输入8-16位的密码').waitFor();
            await dialog.getByText('两次密码不一致').waitFor();
            await next.fill(first);
            const changed = page.waitForResponse(response => response.url().endsWith('/user/password/changeDefault'));
            await confirm.press('Enter');
            assert.equal((await (await changed).json()).code, 0);
            await page.waitForURL(url => url.pathname === '/dashboard');
            assert.deepEqual(await page.evaluate(async password => {
                const saved = await window.rememberedLoginAPI.load();
                return { remembered: saved?.password === password, keyUpdated: await window.configAPI.getConfig('secretPassword') === password };
            }, first), { remembered: true, keyUpdated: true });
            const openMenu = async () => {
                await page.locator('.pan-user-info').click();
                await page.getByRole('menuitem', { name: '修改密码' }).click();
                await old.waitFor();
            };
            await openMenu();
            await old.fill(first);
            await dialog.getByRole('button', { name: '取消' }).click();
            await dialog.waitFor({ state: 'hidden' });
            await openMenu();
            assert.equal(await old.inputValue(), '');
            await old.fill(second); await next.fill(second); await confirm.fill(second);
            await dialog.getByRole('button', { name: '确定' }).click();
            await page.getByText('旧密码不正确', { exact: true }).waitFor();
            await old.fill(first); await confirm.press('Enter');
            await page.waitForURL(url => url.pathname === '/login');
            await page.waitForFunction(() => document.activeElement?.id === 'login-username');
            assert.equal(await page.locator('#login-password').inputValue(), '');
            assert.equal(await page.getByRole('checkbox', { name: '记住密码' }).isChecked(), false);
            await login(second);
            await page.waitForURL(url => url.pathname === '/dashboard');
        } finally {
            await app?.close();
            if (path.dirname(home) === path.resolve(tmpdir())) await rm(home, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
        }
    });

    await t.test('医院按页读取、平台按页码跳转，搜索均从第一页开始', async t => {
        const { username } = await createMember(t, 'hospital_admin');
        const password = randomBytes(7).toString('hex');
        const initial = await api('/user/login', null, { username, password: '12345678' });
        await api('/user/password/changeDefault', initial, { oldPassword: '12345678', newPassword: password });
        const hospitalToken = await api('/user/login', null, { username, password });
        const browser = await chromium.launch({ executablePath: process.env.MEDILINK_CHROME_PATH });
        t.after(() => browser.close());
        async function openMembers(token) {
            const context = await browser.newContext();
            await context.addCookies([{ name: 'login_token', value: token, url: site }]);
            const page = await context.newPage();
            page.setDefaultTimeout(15000);
            await page.goto(site + '/admin/user');
            return page;
        }
        const admin = await openMembers(platform);
        const platformSearch = admin.getByRole('textbox', { name: '搜索协作成员' });
        await platformSearch.fill('medadmin');
        const selfMenu = admin.getByRole('button', { name: '管理成员 medadmin', exact: true });
        const selfRow = admin.getByRole('row').filter({ has: selfMenu });
        await selfMenu.waitFor();
        assert.ok(await selfRow.getByRole('checkbox').isDisabled());
        await selfMenu.click();
        assert.ok(await admin.getByRole('menuitem', { name: '删除成员' }).isDisabled());
        await admin.keyboard.press('Escape');
        await platformSearch.fill(username);
        await admin.getByText(username, { exact: true }).first().waitFor();
        // 同一份 41 行名单覆盖两种分页契约，翻页不依赖演示库已有成员数量。
        const rows = Array.from({ length: 41 }, (_, i) => ({ userId: String(i + 1), username: 'member' + String(i + 1).padStart(3, '0') }));
        await admin.route('**/admin/user/list?*', route => route.fulfill({ json: { code: 0, data: rows } }));
        await admin.reload();
        const pager = admin.getByRole('navigation', { name: '成员分页' });
        await admin.locator('.collection-footer .el-select').click();
        await admin.getByRole('option', { name: '10 条/页', exact: true }).click();
        await pager.getByText('3', { exact: true }).click();
        await admin.getByText('member021', { exact: true }).first().waitFor();
        await pager.getByRole('button', { name: '上一页' }).click();
        await pager.getByText('第 2 页').waitFor();
        await platformSearch.fill('member001');
        await pager.getByText('第 1 页').waitFor();
        assert.ok(await pager.getByRole('button', { name: '下一页' }).isDisabled());
        assert.equal(await admin.locator('.el-table__body tr').count(), 1);
        await platformSearch.fill('');
        await pager.getByText('第 1 页').waitFor();

        const hospitalPage = await openMembers(hospitalToken);
        await hospitalPage.getByRole('heading', { name: '本院成员' }).waitFor();
        await hospitalPage.route('**/privacy/appointment-requests', route => {
            const query = route.request().postDataJSON();
            if (query.op !== 'MEMBERS') return route.continue();
            const offset = (query.page - 1) * 20;
            const data = rows.filter(row => row.username.startsWith(query.keyword)).slice(offset, offset + 21);
            return route.fulfill({ json: { code: 0, data } });
        });
        await hospitalPage.reload();
        const hospitalPager = hospitalPage.getByRole('navigation', { name: '成员分页' });
        const back = hospitalPager.getByRole('button', { name: '上一页' });
        const forward = hospitalPager.getByRole('button', { name: '下一页' });
        await hospitalPage.getByRole('cell', { name: 'member020', exact: true }).waitFor();
        assert.equal(await hospitalPage.getByRole('cell', { name: 'member021', exact: true }).count(), 0);
        assert.ok(await back.isDisabled());
        await forward.click();
        await hospitalPage.getByRole('cell', { name: 'member021', exact: true }).waitFor();
        await forward.click();
        await hospitalPage.getByRole('cell', { name: 'member041', exact: true }).waitFor();
        assert.ok(await forward.isDisabled());
        await back.click();
        await hospitalPager.getByText('第 2 页').waitFor();
        const search = hospitalPage.getByRole('textbox', { name: '搜索协作成员' });
        await search.fill('member001');
        await hospitalPage.getByRole('cell', { name: 'member001', exact: true }).waitFor();
        await hospitalPager.getByText('第 1 页').waitFor();
        assert.ok(await back.isDisabled() && await forward.isDisabled());
        await search.fill('');
        await hospitalPager.getByText('第 1 页').waitFor();

        await admin.unroute('**/admin/user/list?*');
        await admin.reload();
        await platformSearch.fill(username);
        await admin.getByRole('button', { name: '管理成员 ' + username, exact: true }).click();
        await admin.getByRole('menuitem', { name: '删除成员' }).click();
        await admin.getByRole('dialog', { name: '删除成员' }).getByRole('button', { name: '确认' }).click();
        await admin.getByText('删除用户成功', { exact: true }).waitFor();
        await admin.getByText(username, { exact: true }).first().waitFor({ state: 'detached' });
    });
});
