import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePolicyText } from '../desktop-client/src/utils/cpabe/text-policy.js';
import { directoryToStrategy } from '../desktop-client/src/utils/cpabe/policy.js';
import { readCipherPrefix, formatHex } from '../desktop-client/src/utils/cpabe/cipher-preview.js';
const attributes = [
  { attributeName: '科室', attributeValue: '心血管内科', attributeId: 'dept' },
  { attributeName: '医院', attributeValue: '青岚区人民医院', attributeId: 'hospital' },
  { attributeName: '职称', attributeValue: '主任医师', attributeId: 'title' },
];
const parse = value => decodeURIComponent(directoryToStrategy(parsePolicyText(value, attributes)));
test('the exact screenshot input, Chinese punctuation, spaces, uppercase and optional outer brackets work', () => {
  for (const value of ['科室： 心血管内科 and 医院： 青岚区人民医院', '(科室:心血管内科 AND 医院:青岚区人民医院)', '（ 科室：心血管内科 && 医院：青岚区人民医院 ）']) assert.equal(parse(value), '( dept and hospital )');
  assert.equal(parse('科室:心血管内科'), 'dept');
});
test('mixed AND and OR use standard precedence and explicit parentheses override it', () => {
  assert.equal(parse('dept or hospital and title'), '( dept or ( hospital and title ) )');
  assert.equal(parse('(dept or hospital) and title'), '( ( dept or hospital ) and title )');
  assert.equal(parse('((dept))'), 'dept');
});
test('malformed text fails closed, with a useful error', () => {
  for (const value of ['', '()', 'dept or', 'dept hospital', '(dept and hospital', 'dept and or title', 'dept)', 'dept (hospital)', '医院:不存在医院']) assert.throws(() => parse(value));
  assert.throws(() => parse('医院:不存在医院'), /未找到属性/);
  assert.throws(() => parse('(dept and hospital'), /缺少右括号/);
});
test('cipher preview reads real bytes, caps memory and cancels the remaining download', async () => {
  let cancelled = false;
  const bytes = Uint8Array.from({ length: 1500 }, (_, i) => i % 256);
  const result = await readCipherPrefix('/download', 'test', { fetcher: async (url, options) => {
    assert.equal(options.headers.Authorization, 'test');
    return new Response(new ReadableStream({ start(c) { c.enqueue(bytes); }, cancel() { cancelled = true; } }), { headers: { 'content-length': '1500' } });
  } });
  assert.deepEqual(result.bytes, bytes.slice(0, 512));
  assert.equal(result.total, 1500);
  assert.equal(cancelled, true);
  assert.match(formatHex(result.bytes), /^00000000  00 01 02/);
});
test('HTTP and JSON business errors are never displayed as ciphertext', async () => {
  await assert.rejects(readCipherPrefix('/file', '', { fetcher: async () => new Response('', { status: 403 }) }), /403/);
  await assert.rejects(readCipherPrefix('/file', '', { fetcher: async () => Response.json({ code: 10, message: '请重新登录' }) }), /请重新登录/);
});
