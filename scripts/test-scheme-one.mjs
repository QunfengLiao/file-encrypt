import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const jar = process.env.MEDILINK_S1_JAR || fileURLToPath(new URL('../crypto/cli/target/medilink-abe.jar', import.meta.url));
const java = process.env.MEDILINK_S1_JAVA_HOME ? path.join(process.env.MEDILINK_S1_JAVA_HOME, 'bin', 'java') : 'java';
const hospital = '市第一人民医院';
const target = [hospital, '精神科', '主治医师'];
const dictionary = ['医院=' + hospital, '科室=精神科', '科室=睡眠医学科', '职称=主治医师', '职称=住院医师', '职称=副主任医师', '职称=主任医师'];
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

// 每一步都启动独立 JVM。CSP 只能取得传给 cloud 进程的公开头和本轮令牌。
function request(role, method, params, executable = jar) {
    const input = JSON.stringify({ id: 1, method, params });
    if (role === 'cloud') {
        assert.doesNotMatch(input, /市第一人民医院|精神科|睡眠医学科|主治医师|住院医师|主任医师|合成病历|\.txt|"(blind|exponents|masterKey|verification)"/);
    }
    const process = spawnSync(java, ['-Dfile.encoding=UTF-8', '-jar', executable, role], {
        input: input + '\n', encoding: 'utf8', windowsHide: true, timeout: 30000
    });
    if (process.error) throw process.error;
    assert.equal(process.status, 0, process.stderr);
    const response = JSON.parse(process.stdout);
    assert.equal(response.id, 1);
    return response;
}

function call(role, method, params, pairings = 0) {
    const reply = request(role, method, params);
    assert.equal(reply.status, 'success', String(reply.result));
    assert.equal(reply.pairings, pairings, method);
    return reply.result;
}

test('一份文件跨 TA、发起端、CSP 和接诊端进行真实预检与认证解密', async t => {
    const dir = mkdtempSync(path.join(tmpdir(), 'medilink-s1-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const input = path.join(dir, '合成病历.txt'), ct = path.join(dir, 'record.ct');
    const original = Buffer.concat([Buffer.from('虚构跨院转诊附件\n', 'utf8'), Buffer.from([0, 255, 13, 10])]);
    writeFileSync(input, original);
    const { publicKey, masterKey } = call('ta', 'setup', [dictionary], 1);
    const issue = values => call('ta', 'issue', [masterKey, values]);
    const key = issue(target);
    const sealed = call('client', 'encrypt', [publicKey, target, input, ct]);
    const { header } = sealed;
    assert.deepEqual(header.rows.map(row => row.name), ['医院', '科室', '职称']);
    assert.equal(readFileSync(ct).length, original.length + 28);

    function precheck(doctor, packet = sealed, row) {
        const { token, blind } = call('client', 'precheckToken', [doctor]);
        const args = row === undefined ? [packet.header, token] : [packet.header, token, row];
        const value = call('cloud', 'precheck', args, 2);
        return call('client', 'verify', [packet.verification, value, blind]);
    }

    function transform(doctor, packet = sealed, row) {
        const { token, blind } = call('client', 'decryptToken', [doctor]);
        const args = row === undefined ? [packet.header, token] : [packet.header, token, row];
        return { result: call('cloud', 'transform', args, 4), blind };
    }

    function open({ result, blind }, ciphertext, output, packet = sealed) {
        return request('client', 'open', [packet.header, packet.verification, result, blind, ciphertext, output]);
    }

    await t.test('首个任职不符，第二项任职成功；同岗位另一医生可独立复核', () => {
        assert.equal(precheck(issue([hospital, '睡眠医学科', target[2]])), false);
        for (const [i, doctor] of [key, issue(target)].entries()) {
            assert.equal(precheck(doctor), true);
            const output = path.join(dir, 'opened-' + i);
            const reply = open(transform(doctor), ct, output);
            assert.equal(reply.status, 'success', reply.result);
            assert.equal(reply.pairings, 0);
            assert.deepEqual(readFileSync(output), original);
            assert.equal(digest(readFileSync(output)), digest(original));
        }
    });

    await t.test('职称不符时预检失败，无法恢复正文', () => {
        const junior = issue([hospital, target[1], '住院医师']);
        assert.equal(precheck(junior), false);
        const output = path.join(dir, 'denied');
        assert.equal(open(transform(junior), ct, output).status, 'error');
        assert.equal(existsSync(output), false);
    });

    await t.test('只选主治时主任无权；勾选主治和主任时两人打开同一份密文，副主任与住院医师均被拒绝', () => {
        const director = issue([hospital, target[1], '主任医师']);
        assert.equal(precheck(director), false);
        const ciphertext = path.join(dir, 'two-titles.ct');
        const packet = call('client', 'encrypt', [publicKey, [...target, '主任医师', target[2]], input, ciphertext]);
        assert.deepEqual(packet.header.rows.map(row => row.name), ['医院', '科室', '职称', '职称']);
        const rows = [2, 3], output = path.join(dir, 'denied-multi');
        const allowedRows = [];
        for (const doctor of [key, director]) {
            const matching = rows.filter(row => precheck(doctor, packet, row));
            assert.equal(matching.length, 1);
            const [row] = matching, opened = path.join(dir, 'allowed-' + row);
            allowedRows.push(row);
            const reply = open(transform(doctor, packet, row), ciphertext, opened, packet);
            assert.equal(reply.status, 'success', reply.result);
            assert.equal(reply.pairings, 0);
            assert.deepEqual(readFileSync(opened), original);
            const otherRow = rows.find(index => index !== row);
            assert.equal(open(transform(doctor, packet, otherRow), ciphertext, output, packet).status, 'error');
        }
        assert.equal(new Set(allowedRows).size, 2);
        for (const title of ['副主任医师', '住院医师']) {
            const doctor = issue([hospital, target[1], title]);
            for (const row of rows) {
                assert.equal(precheck(doctor, packet, row), false);
                assert.equal(open(transform(doctor, packet, row), ciphertext, output, packet).status, 'error');
            }
        }
        assert.equal(existsSync(output), false);
        const { token } = call('client', 'precheckToken', [key]);
        for (const extra of [[], [1], [4]])
            assert.equal(request('cloud', 'precheck', [packet.header, token, ...extra]).status, 'error');
        assert.equal(request('ta', 'issue', [masterKey, [...target, '主任医师']]).status, 'error');
        for (const policy of [target.slice(0, 2), [...target, '未知职称']])
            assert.equal(request('client', 'encrypt', [publicKey, policy, input, output]).status, 'error');
        assert.equal(existsSync(output), false);
    });

    await t.test('改版前签发的私钥及三行密文可直接调阅', {skip: !process.env.MEDILINK_S1_BASELINE_JAR}, () => {
        const baseline = process.env.MEDILINK_S1_BASELINE_JAR;
        const ciphertext = path.join(dir, 'previous.ct'), output = path.join(dir, 'previous-open');
        const issued = request('ta', 'issue', [masterKey, target], baseline);
        const encrypted = request('client', 'encrypt', [publicKey, target, input, ciphertext], baseline);
        assert.equal(issued.status, 'success');
        assert.equal(encrypted.status, 'success');
        const packet = encrypted.result;
        assert.equal(precheck(issued.result, packet), true);
        assert.equal(open(transform(issued.result, packet), ciphertext, output, packet).status, 'success');
        assert.deepEqual(readFileSync(output), original);
    });

    await t.test('密文、认证标签或半解密结果不符时均不产生文件', () => {
        const valid = transform(key), output = path.join(dir, 'invalid');
        const bytes = readFileSync(ct), badPath = path.join(dir, 'damaged.ct');
        for (const index of [0, 12, bytes.length - 1]) {
            const changed = Buffer.from(bytes);
            changed[index] ^= 1;
            writeFileSync(badPath, changed);
            assert.equal(open(valid, badPath, output).status, 'error');
            assert.equal(existsSync(output), false);
        }
        assert.equal(open({ ...valid, blind: transform(key).blind }, ct, output).status, 'error');
        assert.equal(existsSync(output), false);
    });

    await t.test('云端不提供发钥，外包请求识别参数与协议版本', () => {
        assert.equal(request('cloud', 'issue', []).status, 'error');
        const { token } = call('client', 'precheckToken', [key]);
        const other = { ...token, paramsId: 'other' };
        assert.equal(request('cloud', 'precheck', [header, other]).status, 'error');
        assert.equal(request('cloud', 'precheck', [{ ...header, suite: 'FAME' }, token]).status, 'error');
    });
});
