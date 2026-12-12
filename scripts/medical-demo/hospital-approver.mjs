import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export async function findMember(api, platform, username) {
    for (let page = 1; ; page++) {
        const rows = await api('/admin/user/list?pageSize=100&pageNum=' + page, platform);
        const member = rows.find(row => row.username === username);
        if (member) return member;
        assert.equal(rows.length, 100, '未找到本轮创建的成员');
    }
}

export async function createHospitalApprover(t, api, platform, hospitalId) {
    const username = 'hosp' + randomBytes(5).toString('hex');
    await api('/admin/register', platform, { username, role: 'hospital_admin', attributeID: [hospitalId] });
    const member = await findMember(api, platform, username);
    t.after(() => api('/admin/user/delete?' + new URLSearchParams({ userIds: member.userId }), platform));
    return { username, token: await activate(api, username) };
}

async function activate(api, username) {
    const token = await api('/user/login', null, { username, password: '12345678' });
    const password = randomBytes(8).toString('hex');
    await api('/user/password/changeDefault', token, { oldPassword: '12345678', newPassword: password });
    return api('/user/login', null, { username, password });
}

// 只清理本轮临时医生的记录和密钥，保留原有演示账号的任职与分享。
export async function createTestDoctor(t, api, platform, approver) {
    const local = fileURLToPath(new URL('../../.local/', import.meta.url));
    const tools = JSON.parse(await readFile(path.join(local, 'tools.json')));
    const query = sql => {
        const r = spawnSync(path.join(path.dirname(tools.mysqld), 'mysql.exe'),
            ['--defaults-extra-file=' + path.join(local, 'mysql-client.ini'), '-N', '-B', 'medilink_local'],
            { input: sql, encoding: 'utf8', windowsHide: true });
        assert.equal(r.status, 0, '本机临时医生数据');
        return r.stdout.trim();
    };
    const username = 's1doc' + randomBytes(5).toString('hex');
    const route = '/privacy/appointment-requests';
    const { userId } = await api(route, approver.token, { op: 'ENROLL', username });
    const id = query("SELECT user_id FROM ml_user WHERE username='" + username + "'");
    assert.match(id, /^\d+$/);
    t.after(async () => {
        await api('/admin/user/delete?' + new URLSearchParams({ userIds: userId }), platform);
        const subject = query('SELECT subject_ref FROM ml_key_version WHERE user_id=' + id + ' LIMIT 1');
        query('START TRANSACTION; DELETE FROM ml_appointment_request WHERE doctor_user_id=' + id +
            '; DELETE FROM ml_key_version WHERE user_id=' + id + '; DELETE FROM ml_privacy_grant WHERE owner_user_id=' + id +
            '; DELETE FROM ml_clinical_record WHERE owner_user_id=' + id + '; COMMIT;');
        if (subject) {
            assert.match(subject, /^[0-9a-f-]{36}$/);
            await rm(path.join(local, 'crypto/scheme-one/keys', subject), { recursive: true, force: true });
        }
        await rm(path.join(local, 'crypto/SK', id + '.properties'), { force: true });
    });
    const processJob = async (hospital, kind, job) => {
        const { version } = await api(route, hospital.token, { op: 'CONTEXT', userId });
        return api(route, hospital.token, { op: 'PROCESS', kind, userId, requestRef: randomBytes(16).toString('hex'),
            expectedKeyNo: version.keyNo, expectedStatus: version.status, [kind === 'ENTRY' ? 'toJob' : 'fromJob']: job });
    };
    return { username, userId, token: await activate(api, username), processJob };
}
