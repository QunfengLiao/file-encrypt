import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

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
    const token = await api('/user/login', null, { username, password: '12345678' });
    const password = randomBytes(8).toString('hex');
    await api('/user/password/changeDefault', token, { oldPassword: '12345678', newPassword: password });
    return { username, token: await api('/user/login', null, { username, password }) };
}
