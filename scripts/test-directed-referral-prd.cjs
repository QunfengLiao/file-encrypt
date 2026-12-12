'use strict';
// 从仓库运行。可用 MEDILINK_PLAYWRIGHT_PATH / MEDILINK_CHROME_PATH 指向已安装的浏览器测试环境。
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.MEDILINK_PLAYWRIGHT_PATH || 'playwright');
const root = path.resolve(__dirname,'..');
const entry = pathToFileURL(path.join(root,'docs/directed-referral-prd.html')).href;
const snapshots = process.env.MEDILINK_PRD_SCREENSHOTS || path.join(root,'.local/ui-preview/directed-referral-prd');
const navLabels = ['会诊工作台','会诊资料库','接收的共享','发起的共享','病历与报告','医学图片','会诊视频','会诊音频','访问控制','回收站'];
const sensitive = /市第一人民医院|县人民医院|精神科|睡眠医学科|心内科|住院医师|主治医师|主任医师|王先生|张医生|赵医生|刘主任|吴医生|孙医生|陈医生|转诊病历摘要|门诊随访记录|抑郁症|patient_?no|policy_?fp|content_?hash|source_?no|demoKey|privateKey|ml_share_to/i;
const exampleTitles=['主治医师','主任医师'];
const randomCode = /^EMR-(?:[A-HJ-NP-Z2-9]{5}-){4}[A-HJ-NP-Z2-9]{6}$/;
const errors=[], network=[], passed=[];
const ok=label=>{passed.push(label); console.log(`PASS ${label}`);};
const button=(scope,name)=>scope.getByRole('button',{name,exact:true});
const modal=page=>page.locator('#modal[open]');
const drawer=page=>page.locator('#review[open]');
const title=async(page,name)=>{await modal(page).getByRole('heading',{name,exact:true}).waitFor();};
const workspaceKey='medilink-record-workspace-v2';
const savedWorkspace=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),workspaceKey);
async function createPage(context,url=entry) {
  const p=await context.newPage();p.setDefaultTimeout(6500);
  p.on('pageerror',err=>errors.push(err.message));
  p.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
  p.on('request',req=>{if(/^https?:/.test(req.url()))network.push(req.url());});
  // 检查页面写入剪贴板的确切值，避免覆盖测试人员的系统剪贴板。
  await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.copiedForTest=text;}}}));
  await p.goto(url);await p.locator('#title').waitFor();await p.evaluate(()=>document.fonts.ready);
  return p;
}
async function screenshot(page,name) {
  await page.mouse.move(1,1);
  await page.screenshot({path:path.join(snapshots,name+'.png'),animations:'disabled'});
}
async function openReview(page,tab='演示设置') {
  await page.bringToFront();
  if (!await drawer(page).count()) await button(page,'评审与演示面板').click();
  await button(drawer(page),tab).click();
}
async function role(page,id) {
  await openReview(page);
  await page.getByLabel('切换模拟账号').selectOption(id);
  assert.deepEqual(await page.locator('#navigation .nav-item').allTextContents(),id==='hospital'?['任职审批']:navLabels);
}
async function closeReview(page) {await button(drawer(page),'关闭评审面板').click();}
async function nav(page,name) {
  await page.bringToFront();
  const menu=button(page,'展开导航');
  if(await menu.isVisible()&&!await page.locator('.nav-open').count())await menu.click();
  await button(page.getByRole('navigation',{name:'主导航'}),name).click();
}
async function selection(page,id) {await page.locator(`[data-file="${id}"]`).check();}
async function shareForm(page,options={}) {
  await button(page,'安全共享').click();await title(page,'安全共享');
  if (options.days!==undefined) await page.getByLabel('共享有效期').selectOption(String(options.days));
  for (const name of options.titles ?? exampleTitles) await modal(page).getByRole('checkbox',{name,exact:true}).check();
  if (options.versionNo!==undefined) await page.getByLabel('报告版本',{exact:true}).fill(String(options.versionNo));
  if (options.sourceNo!==undefined) await page.getByLabel('院内报告号').fill(options.sourceNo);
  if (options.patientNo!==undefined) await page.getByLabel('平台患者号').fill(options.patientNo);
}
async function publish(page,options={}) {
  await shareForm(page,options);
  await button(modal(page),'加密并共享').click();
  if (options.reissue) await button(modal(page),'确认重新共享').click();
  await title(page,options.reused?'已按相同条件共享过':'已生成病历编号');
  return page.locator('#published-code').textContent();
}
async function read(page,input) {
  await page.bringToFront();
  if(input!==undefined)await page.getByLabel('病历编号或调阅链接').fill(input);
  await button(page,'调阅病历').click();
}
async function checkPlain(page,code) {
  await title(page,'查看病历');
  const dialog=modal(page);
  assert.match(await dialog.innerText(),new RegExp(code));
  assert.ok(await dialog.locator('.paper').isVisible());
  assert.ok(await button(dialog,'下载附件').isVisible());
  assert.equal(await dialog.locator('details,summary,[data-action="tamper"]').count(),0);
  assert.doesNotMatch(await dialog.innerText(),/核验过程|模拟密文篡改|预检令牌|次配对/);
}
async function checkFailure(page,heading,reason) {
  await title(page,heading);
  const dialog=modal(page);
  assert.match(await dialog.getByRole('alert').innerText(),reason);
  assert.equal(await dialog.locator('.dialog-body > *').count(),1);
  assert.equal(await dialog.locator('details,summary,.paper,[data-action="tamper"]').count(),0);
  assert.ok(await button(dialog,'知道了').isVisible());
}
async function checkPolicy(page,code,{hospital='市第一人民医院',department='精神科',titles=exampleTitles,imageName}={}) {
  assert.equal(await button(page,'查看密文').count(),0);
  await button(page.locator(`[data-record="${code}"]`),'查看策略').click();
  await title(page,'查看访问策略');
  const dialog=modal(page),tree=dialog.locator('medilink-access-tree');
  assert.ok((await dialog.innerText()).includes(code));
  await tree.locator('svg text').first().waitFor();
  const model=await tree.evaluate(el=>el.treeData);
  assert.equal(model.name,'AND');assert.equal(model.children.length,3);
  const leaves=['医院 · '+hospital,'科室 · '+department,...titles.map(t=>'职称 · '+t)];
  const rank=model.children[2];
  if (titles.length>1) assert.equal(rank.name,'OR');
  assert.deepEqual([model.children[0].name,model.children[1].name,...(rank.children||[rank]).map(n=>n.name)],leaves);
  const labels=(await tree.locator('svg text').allTextContents()).join('').replace(/\s+/g,'');
  for (const name of ['AND',...leaves]) assert.ok(labels.includes(name.replace(/\s+/g,'')),name);
  assert.ok((await dialog.locator('figcaption').innerText()).includes(`${hospital} · ${department} · ${titles.join('、')}`));
  assert.equal(await dialog.locator('input,select,textarea').count(),0);
  await layout(page);
  assert.ok(await tree.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  if (imageName) await screenshot(page,imageName);
  await button(dialog,'完成').click();
}
async function cloud(page,code) {
  await openReview(page,'云端可见视图');
  await page.getByLabel('病历编号',{exact:true}).selectOption(code);
  const panel=drawer(page),visible=await panel.innerText();
  assert.deepEqual(await panel.locator('dl dt').allTextContents(),['报告版本','上传时间','文件大小','公开属性名','公开访问结构']);
  assert.doesNotMatch(visible,sensitive);
  assert.equal(await panel.locator('pre,[data-action="cipher"]').count(),0);
  // 从测试工作区读取托管内容与请求，核对界面展示的公开字段。
  const record=(await savedWorkspace(page)).records[code];
  const payload={storage:{...record.cloud,revoked:record.revoked},publication:record.publication,lastLookup:record.requests};
  assert.doesNotMatch(JSON.stringify(payload),sensitive);
  const values=await panel.locator('dl dd').allTextContents();
  assert.equal(values[0],record.cloud.version);
  assert.match(values[1],/^\d{4}-\d\d-\d\d/);
  assert.match(values[2],/^[\d.]+ (?:B|KB|MB)$/);
  assert.equal(values[3],record.cloud.attributeNames.join('、'));
  assert.equal(values[4],record.cloud.structure);
  for (const raw of [record.cloud.ciphertext,record.cloud.abeHeader,record.cloud.iv,...record.requests.map(c=>c.blindedToken).filter(Boolean)])
    assert.ok(!visible.includes(raw));
  assert.deepEqual(payload.storage.attributeNames,['医院','科室','职称']);
  assert.equal(payload.storage.byteLength,Buffer.from(payload.storage.ciphertext,'base64').length);
  assert.equal(payload.storage.object,code+'.ct');
  assert.deepEqual(payload.publication.map(e=>e.operation),['storeCiphertext','indexByCode']);
  assert.deepEqual(payload.lastLookup.slice(0,1).map(e=>e.operation),payload.lastLookup.length?['lookupByCode']:[]);
  for(const call of payload.lastLookup) {
    assert.equal(call.code,code);
    if (call.blindedToken)assert.ok(Buffer.from(call.blindedToken,'base64').length>=16);
  }
  return payload;
}
function checkAttempts(calls,rows,success) {
  const steps=calls.slice(1);
  assert.deepEqual(steps.map(c=>c.operation),[...rows.map(()=>'precheck'),...(success?['partialDecrypt']:[])]);
  assert.deepEqual(steps.map(c=>c.pairings),[...rows.map(()=>2),...(success?[4]:[])]);
  assert.deepEqual(steps.map(c=>c.titleRow),success?[...rows,rows.at(-1)]:rows);
  assert.equal(new Set(steps.map(c=>c.blindedToken)).size,steps.length);
}
async function layout(page) {
  const rect=await page.evaluate(()=>({
    vw:document.documentElement.clientWidth,width:document.documentElement.scrollWidth,
    title:document.querySelector('#title').getBoundingClientRect().left,
    main:document.querySelector('#main').getBoundingClientRect().right,
    dialogs:[...document.querySelectorAll('dialog[open]')].map(d=>({w:d.clientWidth,sw:d.scrollWidth,l:d.getBoundingClientRect().left,r:d.getBoundingClientRect().right}))
  }));
  assert.equal(rect.vw,rect.width);assert.ok(rect.title>=0&&rect.main<=rect.vw+1);
  for(const d of rect.dialogs)assert.ok(d.sw<=d.w+1&&d.l>=-1&&d.r<=rect.vw+1,JSON.stringify(rect));
}
async function originalAttachment(page) {
  const task=page.waitForEvent('download');
  await button(page,'下载').click();
  return fs.readFile(await (await task).path());
}
async function desktop(browser) {
  const context=await browser.newContext({viewport:{width:1280,height:806},locale:'zh-CN'});
  const p=await createPage(context);
  assert.deepEqual(await p.locator('#navigation .nav-item').allTextContents(),navLabels);
  assert.equal(await drawer(p).count(),0);
  assert.equal(await p.locator('.selection-actions').count(),0);
  assert.equal(await p.locator('#workspace select').count(),0);
  assert.doesNotMatch(await p.locator('#workspace').innerText(),/云端视图|预检|评审|配对|JSON/);
  await selection(p,'summary');
  assert.deepEqual(await p.locator('.selection-actions button').allTextContents(),['安全共享','下载','重命名','复制到','移动到','删除']);
  assert.deepEqual(await p.locator('.tabs button').allTextContents(),['全部资料','病历与报告','医学图片','视频','音频']);
  const original=await originalAttachment(p);
  await screenshot(p,'desktop-library');await layout(p);
  await selection(p,'reports');
  await shareForm(p,{titles:[]});
  assert.equal(await modal(p).locator('[name=titles]:checked').count(),0);
  await button(modal(p),'加密并共享').click();
  await modal(p).getByRole('alert').filter({hasText:'请至少勾选一个职称'}).waitFor();
  assert.equal(await p.locator('#published-code').count(),0);
  await button(modal(p),'取消').click();
  const code=await publish(p);
  assert.match(code,randomCode);
  assert.deepEqual(await modal(p).getByRole('button').evaluateAll(nodes=>nodes.map(n=>n.textContent.trim()||n.getAttribute('aria-label'))),['关闭窗口','复制编号','复制调阅链接','完成']);
  await button(modal(p),'复制编号').click();await modal(p).getByText('病历编号已复制',{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>window.copiedForTest),code);
  await button(modal(p),'复制调阅链接').click();await modal(p).getByText('调阅链接已复制',{exact:true}).waitFor();
  const href=await p.evaluate(()=>window.copiedForTest);
  assert.equal(new URL(href).search,'?emr='+code);assert.doesNotMatch(href,sensitive);
  await screenshot(p,'desktop-receipt');
  await button(modal(p),'完成').click();
  await nav(p,'发起的共享');await checkPolicy(p,code,{imageName:'desktop-sent-policy'});
  const initial=await cloud(p,code);
  assert.equal(initial.lastLookup.length,0);
  ok('完整工作台、勾选操作栏、多附件只发布一个编号和一份密文，复制编号与链接');

  await role(p,'zhao');await closeReview(p);await nav(p,'接收的共享');
  assert.equal(await p.locator('[data-record]').count(),0);
  assert.equal(await p.locator('#code-input').inputValue(),'');
  await openReview(p);await button(drawer(p),'填入最新编号并前往调阅').click();
  await drawer(p).waitFor({state:'hidden'});
  assert.equal(await p.locator('#code-input').inputValue(),code);
  await read(p);await checkPlain(p,code);
  assert.match(await p.locator('.paper').innerText(),/王先生/);
  await button(modal(p),'门诊随访记录.txt').click();assert.match(await p.locator('.paper').innerText(),/按约返回门诊/);
  await button(modal(p),'王先生_转诊病历摘要.txt').click();
  const downloading=p.waitForEvent('download');
  await button(modal(p),'下载附件').click();assert.deepEqual(await fs.readFile(await (await downloading).path()),original);
  await screenshot(p,'desktop-record');
  await button(modal(p),'完成').click();
  assert.equal(await p.locator('[data-record]').count(),1);
  await p.setViewportSize({width:1280,height:720});await screenshot(p,'desktop-incoming');await layout(p);
  assert.equal(await button(p,'查看策略').count(),0);
  assert.doesNotMatch(await p.locator('#workspace').innerText(),/配对|预检|JSON|切换模拟/);
  assert.deepEqual(await p.locator('[data-col="actions"] button').allTextContents(),['查看病历']);
  const after=await cloud(p,code);
  const zhaoRow=after.lastLookup.at(-1).titleRow;
  assert.ok([2,3].includes(zhaoRow));
  checkAttempts(after.lastLookup,[2,3,...(zhaoRow===2?[2]:[2,3])],true);
  await screenshot(p,'desktop-cloud');
  await openReview(p);assert.doesNotMatch(await drawer(p).innerText(),/查看本地核验记录|查看安全核验过程/);
  await closeReview(p);
  ok('赵医生打开病历并下载原附件，个人记录直接查看病历，云端面板仅显示公开信息');

  // 只在独立测试副本内损坏一个字节，再从正常的调阅入口打开。
  const fixture=await savedWorkspace(p);
  const bytes=Buffer.from(fixture.records[code].cloud.ciphertext,'base64');
  bytes[0]^=1;
  fixture.records[code].cloud.ciphertext=bytes.toString('base64');
  const isolated=await browser.newContext({locale:'zh-CN'});
  await isolated.addInitScript(({key,data})=>{
    localStorage.setItem(key,JSON.stringify(data));
    sessionStorage.setItem('medilink-record-doctor-v2','zhao');
  },{key:workspaceKey,data:fixture});
  const damaged=await createPage(isolated,href);
  await read(damaged);await checkFailure(damaged,'病历校验失败',/完整性校验失败/);
  assert.deepEqual((await savedWorkspace(damaged)).history,fixture.history);
  await isolated.close();
  await button(p,'查看病历').click();await checkPlain(p,code);await button(modal(p),'完成').click();
  ok('损坏样本调阅时由 AES-GCM 拦截并提示原因，历史未更新，原件仍能打开');

  const linked=await createPage(context,href);
  assert.equal(await linked.locator('#code-input').inputValue(),code);
  assert.equal(await linked.locator('#account strong').innerText(),'张医生');
  await role(linked,'liu');await closeReview(linked);await read(linked);await checkPlain(linked,code);
  await button(modal(linked),'完成').click();
  const second=await cloud(linked,code);
  assert.equal(second.storage.ciphertext,initial.storage.ciphertext);
  const liuRow=second.lastLookup.at(-1).titleRow;
  assert.equal(liuRow,5-zhaoRow);
  checkAttempts(second.lastLookup,liuRow===2?[2]:[2,3],true);
  await linked.close();
  ok('链接只带编号，刘主任在独立标签页凭相同编号复核同一份密文');

  for(const id of ['wu','sun','chen']) {
    await role(p,id);await closeReview(p);await nav(p,'接收的共享');
    assert.equal(await p.locator('[data-record]').count(),0);
    await read(p,code);await checkFailure(p,'无法调阅病历',/属性不满足/);
    if (id==='sun') await screenshot(p,'desktop-denied');
    await button(modal(p),'知道了').click();
    const rejected=await cloud(p,code);
    checkAttempts(rejected.lastLookup,[2,3],false);
    await closeReview(p);assert.equal(await p.locator('[data-record]').count(),0);
    await nav(p,'发起的共享');assert.equal(await p.locator('[data-record]').count(),0);
  }
  ok('同院同科的副主任医师、住院医师以及科室不符的主治医师均止于预检，无明文或成功历史');

  // 同一账号既能收也能发；变更医院、科室和职称应改变真正的候选匹配。
  await nav(p,'会诊资料库');await selection(p,'summary');await button(p,'安全共享').click();
  await p.getByLabel('接诊医院').selectOption('县人民医院');
  await p.getByLabel('允许调阅的科室').selectOption('全科医学科');
  await modal(p).getByRole('checkbox',{name:'主治医师',exact:true}).check();
  await button(modal(p),'加密并共享').click();await title(p,'已生成病历编号');
  const alternate=await p.locator('#published-code').innerText();assert.notEqual(alternate,code);
  await button(modal(p),'完成').click();await nav(p,'发起的共享');
  await checkPolicy(p,alternate,{hospital:'县人民医院',department:'全科医学科',titles:['主治医师']});
  ok('发起人可按编号查看实际发布的医院、科室和职称策略树，接收列表与云端视图保留各自可见范围');
  await role(p,'sender');await closeReview(p);
  await nav(p,'接收的共享');await read(p,alternate);await checkPlain(p,alternate);await button(modal(p),'完成').click();
  await nav(p,'发起的共享');assert.equal(await p.locator('[data-record]').count(),1);
  const existing=await createPage(context,href);
  await role(existing,'zhao');await closeReview(existing);
  await read(existing);await checkPlain(existing,code);
  await button(p,'撤销共享').click();await button(modal(p),'确认撤销').click();
  await modal(p).waitFor({state:'hidden'});
  await existing.locator('[data-record] [data-col=status]').filter({hasText:'已撤销'}).waitFor({state:'attached'});
  assert.match(await modal(existing).locator('.paper').innerText(),/王先生/);
  await button(modal(existing),'完成').click();
  await read(existing,code);await checkFailure(existing,'无法调阅病历',/已撤销/);
  await existing.close();
  await role(p,'zhao');await closeReview(p);await nav(p,'接收的共享');
  const row=p.locator('[data-record]');assert.equal(await row.count(),1);assert.match(await row.innerText(),/已撤销/);
  await button(row,'查看病历').click();await checkFailure(p,'无法调阅病历',/已撤销/);
  await button(modal(p),'知道了').click();
  const revoked=await cloud(p,code);assert.deepEqual(revoked.lastLookup.map(c=>c.operation),['lookupByCode']);
  assert.equal(revoked.storage.revoked,true);await closeReview(p);
  await nav(p,'会诊工作台');
  assert.deepEqual(await p.locator('[data-col="actions"] button').allTextContents(),['查看病历']);
  await nav(p,'接收的共享');
  await read(p,'EMR-2026-9999');await checkFailure(p,'无法调阅病历',/未找到/);
  await button(modal(p),'知道了').click();await read(p,'x');await title(p,'请核对病历编号');await button(modal(p),'知道了').click();
  await openReview(p,'需求说明');for (const t of ['现版差距','页面增量','验收标准']) assert.ok(await drawer(p).getByRole('heading',{name:t}).isVisible());
  ok('每个医生可收发共享，撤销后复查提示原因，工作台最近调阅可打开病历，错号有独立反馈');
  await openReview(p);await button(drawer(p),'重置演示数据').click();await button(modal(p),'确认重置').click();
  await modal(p).waitFor({state:'hidden'});
  await nav(p,'发起的共享');assert.equal(await p.locator('[data-record]').count(),0);
  await p.reload();await nav(p,'接收的共享');assert.equal(await p.locator('[data-record]').count(),0);
  await context.close();
}
async function mobile(browser) {
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,locale:'zh-CN'});
  const p=await createPage(context);await selection(p,'summary');await layout(p);await screenshot(p,'mobile-library');
  await shareForm(p,{days:7,titles:['主治医师']});await layout(p);await screenshot(p,'mobile-publish');
  await button(modal(p),'加密并共享').click();await title(p,'已生成病历编号');
  const code=await p.locator('#published-code').innerText();
  await p.setViewportSize({width:320,height:700});await layout(p);
  await button(modal(p),'完成').click();await nav(p,'发起的共享');
  await checkPolicy(p,code,{titles:['主治医师'],imageName:'mobile-sent-policy'});
  await p.setViewportSize({width:390,height:844});
  await role(p,'liu');await closeReview(p);await nav(p,'接收的共享');
  await read(p,code);await checkFailure(p,'无法调阅病历',/属性不满足/);await button(modal(p),'知道了').click();
  await role(p,'zhao');await layout(p);await button(drawer(p),'填入最新编号并前往调阅').click();
  await drawer(p).waitFor({state:'hidden'});
  await read(p,code);await checkPlain(p,code);await layout(p);await screenshot(p,'mobile-record');
  await button(modal(p),'完成').click();await screenshot(p,'mobile-incoming');
  assert.deepEqual(await p.locator('[data-col="actions"] button').allTextContents(),['查看病历']);
  for (const width of [320,390,680,768,1024,1440]) {
    await p.setViewportSize({width,height:844});await layout(p);
    await nav(p,'会诊资料库');await layout(p);
    await nav(p,'接收的共享');await layout(p);
  }
  await p.setViewportSize({width:390,height:844});await button(p,'展开导航').click();
  await screenshot(p,'mobile-menu');
  for(const name of navLabels)assert.ok(await button(p.getByRole('navigation',{name:'主导航'}),name).isVisible());
  await button(p.getByRole('navigation',{name:'主导航'}),'访问控制').click();
  for (const name of ['精神科','睡眠医学科']) await p.locator('#main medilink-access-tree svg').getByText(name,{exact:true}).waitFor();
  await context.close();ok('手机完成共享和一键调阅，六种宽度无页面横向溢出，手机导航保留十个入口');
}
async function lifecycle(browser) {
  const context=await browser.newContext({viewport:{width:1280,height:806},locale:'zh-CN'});
  const owner=await createPage(context),reader=await createPage(context);
  const snapshot=()=>savedWorkspace(owner);
  const row=(page,code)=>page.locator(`[data-record="${code}"]`);
  async function grant(options={},file='summary') {
    await nav(owner,'会诊资料库');await selection(owner,file);
    const code=await publish(owner,options);
    await button(modal(owner),'完成').click();return code;
  }
  async function openAs(who) {
    await role(reader,who);await closeReview(reader);await nav(reader,'接收的共享');
  }
  async function successful(code) {
    await read(reader,code);await checkPlain(reader,code);
    assert.match(await modal(reader).innerText(),/患者号 P0187/);
    await button(modal(reader),'完成').click();
  }
  async function denied(code,reason) {
    await read(reader,code);await checkFailure(reader,'无法调阅病历',reason);
    await button(modal(reader),'知道了').click();
  }
  async function advanceWeeks(weeks) {
    const start=(await snapshot()).clockDays;
    await openReview(owner);
    for (let week=1;week<=weeks;week++) {
      await button(drawer(owner),'推进 7 天').click();
      await owner.waitForFunction(days=>JSON.parse(localStorage.getItem('medilink-record-workspace-v2')).clockDays===days,start+week*7);
    }
    await closeReview(owner);
  }

  // 两个窗口对同一版报告同时提交，共享码和密文都只应产生一份。
  await Promise.all([owner,reader].map(async (p,i)=>{
    await selection(p,'summary');await shareForm(p,{days:7,titles:i?[...exampleTitles].reverse():exampleTitles});
    await button(modal(p),'加密并共享').click();
    await p.locator('#published-code').waitFor();
  }));
  const code=await owner.locator('#published-code').innerText();
  assert.match(code,randomCode);assert.equal(await reader.locator('#published-code').innerText(),code);
  const titles=await Promise.all([owner,reader].map(p=>p.locator('#modal-title').innerText()));
  assert.deepEqual(titles.sort(),['已按相同条件共享过','已生成病历编号'].sort());
  await Promise.all([owner,reader].map(p=>button(modal(p),'完成').click()));
  const first=(await snapshot()).records[code];
  assert.equal(Date.parse(first.expiresAt)-Date.parse(first.cloud.createdAt),7*86400000);
  assert.equal(await grant({days:30,reused:true}),code);
  const reused=await snapshot();
  assert.equal(Object.keys(reused.records).length,1);
  assert.deepEqual(reused.records[code],first);
  const strict=await grant({days:30,titles:['主任医师']});
  const separate=await grant({days:30,sourceNo:'R53'});
  const stored=await snapshot();
  assert.equal(stored.records[code].recordId,stored.records[strict].recordId);
  assert.notEqual(stored.records[code].recordId,stored.records[separate].recordId);
  assert.equal(Object.keys(stored.clinicalRecords).length,2);
  // 还原一份上版已登记的工作区，校验正式发布入口能按旧策略指纹复用原包。
  const legacy=structuredClone(stored),grantRule=legacy.records[strict].local;
  delete grantRule.titles;grantRule.level=3;
  grantRule.policyFp=createHash('sha256').update(JSON.stringify({scheme:'CPABE_S1',hospital:grantRule.hospital,department:grantRule.department,levels:['主任医师']})).digest('hex');
  const upgradedContext=await browser.newContext({locale:'zh-CN'});
  await upgradedContext.addInitScript(({key,data})=>localStorage.setItem(key,JSON.stringify(data)),{key:workspaceKey,data:legacy});
  const upgraded=await createPage(upgradedContext);await selection(upgraded,'summary');
  assert.equal(await publish(upgraded,{titles:['主任医师'],reused:true}),strict);
  assert.deepEqual((await savedWorkspace(upgraded)).records[strict].cloud,stored.records[strict].cloud);
  await upgradedContext.close();
  ok('同一版报告明确勾选与旧授权相同的职称时，复用旧共享码及原密文');
  await cloud(owner,code);
  assert.doesNotMatch(await drawer(owner).innerText(),/P0187|\bR52\b/);
  await closeReview(owner);
  await nav(owner,'会诊资料库');await selection(owner,'summary');await shareForm(owner,{patientNo:'P0999'});
  await button(modal(owner),'加密并共享').click();await owner.getByRole('alert').filter({hasText:'与原件不一致'}).waitFor();
  await button(modal(owner),'取消').click();assert.equal(Object.keys((await snapshot()).records).length,3);
  ok('并发重复共享复用同码、同密文和原期限；不同策略分码，同内容的不同报告独立登记');

  await openAs('zhao');await successful(code);
  const priorRead=(await snapshot()).history.zhao[code];
  await nav(reader,'访问控制');await button(reader,'申请结束精神科兼任').click();
  await role(owner,'hospital');await closeReview(owner);
  await button(owner,'待处理（1）').waitFor();
  assert.equal(await button(owner,'申请结束精神科兼任').count(),0);
  await button(owner,'驳回').click();await owner.getByLabel('驳回原因').fill('请核对任职');
  await button(modal(owner),'确认驳回').click();
  await button(owner,'已办理（1）').click();await owner.getByRole('row').filter({hasText:'请核对任职'}).waitFor();
  await button(reader,'申请结束精神科兼任').click();await nav(reader,'接收的共享');
  await button(owner,'待处理（1）').click();
  // 先将岗位变更排入写锁，再让使用旧钥的请求等待放行，固定两项业务操作的先后顺序。
  const lockName='medilink-record-workspace-v2';
  const waitForQueued=mode=>reader.evaluate(async ({name,mode})=>{
    const deadline=Date.now()+4000;
    do {
      if ((await navigator.locks.query()).pending.some(l=>l.name===name && l.mode===mode)) return;
      await new Promise(resolve=>setTimeout(resolve,10));
    } while (Date.now()<deadline);
    throw new Error('测试操作未进入锁队列');
  },{name:lockName,mode});
  await reader.evaluate(name=>new Promise(held=>{
    navigator.locks.request(name,()=>new Promise(release=>{window.endDemoTestLock=release;held();}));
  }),lockName);
  try {
    await button(owner,'批准').click();
    await waitForQueued('exclusive');
    await read(reader,code);
    await waitForQueued('shared');
  } finally {await reader.evaluate(()=>window.endDemoTestLock());}
  await checkFailure(reader,'无法调阅病历',/旧钥已停用/);
  await button(modal(reader),'知道了').click();
  await button(owner,'已办理（2）').click();await owner.getByRole('row').filter({hasText:'已通过'}).waitFor();
  await role(owner,'sender');await closeReview(owner);
  const withheld=(await snapshot()).records[code].requests.at(-1);
  assert.equal(withheld.operation,'partialDecrypt');assert.equal(withheld.partialResult,undefined);
  await button(row(reader,code),'查看病历').click();await checkFailure(reader,'无法调阅病历',/属性不满足/);
  assert.equal(await reader.evaluate(()=>sessionStorage.getItem('medilink-record-doctor-v2-key-zhao')),'4');
  checkAttempts((await snapshot()).records[code].requests,[2,3],false);
  await button(modal(reader),'知道了').click();
  assert.equal((await snapshot()).history.zhao[code],priorRead);
  await reader.reload();await nav(reader,'访问控制');
  const identity=reader.locator('section.panel').filter({has:reader.getByRole('heading',{name:'我的身份属性'})});
  const attributeLabels=identity.locator('medilink-access-tree svg text');
  await identity.locator('medilink-access-tree svg').getByText('睡眠医学科',{exact:true}).waitFor();
  assert.ok(!(await attributeLabels.allTextContents()).includes('精神科'));
  await openAs('liu');await successful(code);await successful(strict);
  ok('调岗先于放行时旧钥拿不到半解密结果；赵医生下次同步 K4 后受阻，刘主任仍能同码复核');

  await advanceWeeks(1);await nav(owner,'发起的共享');
  assert.match(await row(owner,code).innerText(),/已到期/);
  await checkPolicy(owner,code);
  assert.doesNotMatch(await row(owner,strict).innerText(),/已到期/);
  await denied(code,/共享已到期/);await successful(separate);
  await nav(owner,'会诊资料库');await selection(owner,'summary');await shareForm(owner);
  await button(modal(owner),'加密并共享').click();await button(modal(owner),'确认重新共享').waitFor();
  assert.match(await owner.locator('#publish-feedback').innerText(),new RegExp(code));
  assert.equal(Object.keys((await snapshot()).records).length,3);
  await button(modal(owner),'确认重新共享').click();await title(owner,'已生成病历编号');
  const renewed=await owner.locator('#published-code').innerText();await button(modal(owner),'完成').click();
  assert.notEqual(renewed,code);assert.notEqual((await snapshot()).records[renewed].cloud.ciphertext,first.cloud.ciphertext);
  await denied(code,/已到期/);await successful(renewed);
  await nav(owner,'发起的共享');await button(row(owner,renewed),'撤销共享').click();
  await button(modal(owner),'确认撤销').click();await modal(owner).waitFor({state:'hidden'});
  await checkPolicy(owner,renewed);
  await denied(renewed,/已撤销/);await successful(strict);
  const replacement=await grant({reissue:true});assert.notEqual(replacement,renewed);
  await denied(renewed,/已撤销/);await successful(replacement);
  ok('7 天共享到期、单码撤销后均需确认重发，新码对应新密文，其他有效码仍可调阅');

  await nav(owner,'发起的共享');await button(row(owner,replacement),'作废报告版本').click();
  assert.match(await modal(owner).innerText(),/P0187.*R52.*第 1 版.*4 个共享码/);
  await button(modal(owner),'确认作废此版本').click();await modal(owner).waitFor({state:'hidden'});
  await checkPolicy(owner,strict,{titles:['主任医师']});
  for (const oldCode of [code,strict,renewed,replacement]) {
    assert.match(await row(owner,oldCode).innerText(),/报告已作废/);
    await denied(oldCode,/报告已作废/);
  }
  await button(row(reader,strict),'查看病历').click();await checkFailure(reader,'无法调阅病历',/报告已作废/);
  await button(modal(reader),'知道了').click();
  await successful(separate);
  await nav(owner,'会诊资料库');await selection(owner,'summary');await shareForm(owner);
  await button(modal(owner),'加密并共享').click();await owner.getByRole('alert').filter({hasText:'这版报告已作废'}).waitFor();
  await button(modal(owner),'取消').click();
  const corrected=await grant({versionNo:2},'reports');await successful(corrected);await denied(replacement,/已作废/);
  assert.equal((await snapshot()).records[corrected].cloud.version,'v2');
  await advanceWeeks(4);await denied(separate,/共享已到期/);await successful(corrected);
  assert.equal((await snapshot()).history.zhao[code],priorRead);
  ok('作废覆盖同版全部编号，成功历史保留；更正版独立发布，30 天与永久期限分别生效');
  await context.close();
}
async function legacyAndFiles(browser) {
  const context=await browser.newContext({viewport:{width:1280,height:800},locale:'zh-CN'});
  const old={code:'EMR-2026-0090',department:'精神科',rule:'attending',files:['summary'],createdAt:'2026-12-01T08:30:00Z',viewedAt:'2026-12-02T08:30:00Z'};
  await context.addInitScript(record=>{localStorage.setItem('medilink-record-lookup-prd-v1',JSON.stringify([record]));},old);
  const p=await createPage(context);
  await role(p,'zhao');await closeReview(p);await nav(p,'接收的共享');
  assert.equal(await p.locator('[data-record]').count(),0);
  await read(p,old.code);await checkPlain(p,old.code);
  assert.match(await p.locator('.paper').innerText(),/档案为虚构的转诊复诊示例/);
  await button(modal(p),'完成').click();
  // 另开只有旧工作区快照的浏览器，核对升级前已发出的链接、原件和本人历史。
  const previousWorkspace=await p.evaluate(()=>{
    const {records,history,libraries,latest}=JSON.parse(localStorage.getItem('medilink-record-workspace-v2'));
    for (const r of Object.values(records)) {
      delete r.recordId;delete r.expiresAt;delete r.cloud.schemeType;
      delete r.local.titles;r.local.level=1;
    }
    return {records,history,libraries,latest};
  });
  const incompleteCode='EMR-2026-0080';
  previousWorkspace.records[incompleteCode]={owner:'sender',revoked:true,local:{},cloud:{code:incompleteCode,version:'v1',createdAt:old.createdAt}};
  const previousContext=await browser.newContext({locale:'zh-CN'});
  await previousContext.addInitScript(saved=>{
    const name='medilink-record-workspace-v2';
    if (!localStorage.getItem(name)) localStorage.setItem(name,JSON.stringify(saved));
  },previousWorkspace);
  const previous=await createPage(previousContext,entry+'?emr='+old.code);
  await nav(previous,'发起的共享');await checkPolicy(previous,old.code,{titles:['主治医师','副主任医师','主任医师']});
  await button(previous.locator(`[data-record="${incompleteCode}"]`),'查看策略').click();
  await title(previous,'查看访问策略');assert.match(await modal(previous).innerText(),/缺少完整的发布策略/);
  assert.equal(await modal(previous).locator('medilink-access-tree').count(),0);
  await button(modal(previous),'完成').click();
  await role(previous,'zhao');await closeReview(previous);await nav(previous,'接收的共享');
  assert.equal(await previous.locator('[data-record]').count(),1);
  await read(previous);await checkPlain(previous,old.code);
  assert.match(await previous.locator('.paper').innerText(),/档案为虚构的转诊复诊示例/);
  await button(modal(previous),'完成').click();await previous.reload();
  await button(previous,'查看病历').click();await checkPlain(previous,old.code);
  await button(modal(previous),'完成').click();
  await role(previous,'wu');await closeReview(previous);await read(previous,old.code);await checkPlain(previous,old.code);
  await previousContext.close();
  ok('从旧浏览器工作区升级后，原共享链接、附件正文和医生本人的历史跨刷新可用');
  await nav(p,'会诊资料库');await selection(p,'summary');
  const next=await publish(p);assert.match(next,randomCode);assert.notEqual(next,old.code);await button(modal(p),'完成').click();
  await nav(p,'发起的共享');assert.equal(await p.locator('[data-record]').count(),1);
  await role(p,'sender');await closeReview(p);assert.equal(await p.locator('[data-record]').count(),1);
  assert.match(await p.locator('[data-record]').innerText(),new RegExp(old.code));
  await nav(p,'会诊资料库');
  await button(p,'新建文件夹').click();await p.getByLabel('文件夹名称').fill('复核附件');await button(modal(p),'确定').click();
  await modal(p).waitFor({state:'hidden'});
  await button(p,'复核附件').click();
  const picker=p.waitForEvent('filechooser');await button(p,'上传资料').click();
  await (await picker).setFiles({name:'样例.txt',mimeType:'text/plain',buffer:Buffer.from('测试资料')});
  await button(p,'样例.txt').waitFor();
  await p.getByRole('checkbox',{name:'选择 样例.txt',exact:true}).check();
  await button(p,'重命名').click();await p.getByLabel('新名称').fill('复核材料.txt');await button(modal(p),'确定').click();
  await modal(p).waitFor({state:'hidden'});
  await p.getByLabel('搜索会诊资料').fill('复核');await p.getByRole('checkbox',{name:'选择 复核材料.txt'}).check();
  await button(p,'复制到').click();await p.getByLabel('目标文件夹').selectOption('archive');await button(modal(p),'确定').click();
  await modal(p).waitFor({state:'hidden'});
  await p.getByRole('checkbox',{name:'选择 复核材料.txt'}).check();
  await button(p,'移动到').click();await p.getByLabel('目标文件夹').selectOption('root');await button(modal(p),'确定').click();
  await modal(p).waitFor({state:'hidden'});
  await p.getByRole('navigation',{name:'文件路径'}).getByRole('button',{name:'会诊资料库',exact:true}).click();
  await p.getByRole('checkbox',{name:'选择 复核材料.txt'}).check();
  await button(p,'删除').click();await button(modal(p),'移入回收站').click();
  await modal(p).waitFor({state:'hidden'});
  await nav(p,'回收站');assert.match(await p.locator('#main').innerText(),/复核材料/);await button(p,'恢复').click();
  await nav(p,'病历与报告');assert.equal(await p.getByRole('button',{name:'复核材料.txt',exact:true}).count(),2);
  await nav(p,'医学图片');assert.ok(await button(p,'资料交接示意图.svg').isVisible());
  await nav(p,'会诊视频');await nav(p,'会诊音频');await nav(p,'访问控制');await nav(p,'会诊工作台');
  await button(p,'传输任务').click();await title(p,'传输任务');await button(modal(p),'完成').click();
  await button(p,'当前医生资料').click();await title(p,'当前医生');await button(modal(p),'完成').click();
  await openReview(p);await button(drawer(p),'重置演示数据').click();await button(modal(p),'确认重置').click();
  await modal(p).waitFor({state:'hidden'});
  await p.reload();await nav(p,'发起的共享');assert.equal(await p.locator('[data-record]').count(),0);
  await context.close();ok('旧编号和原附件正文可读，个人历史独立；资料库工具、十个入口和重置可操作');
}
async function main() {
  await fs.mkdir(snapshots,{recursive:true});
  const browser=await chromium.launch({headless:true,executablePath:process.env.MEDILINK_CHROME_PATH||undefined});
  try {
    await desktop(browser);await mobile(browser);await legacyAndFiles(browser);await lifecycle(browser);
    assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
    ok('全部页面无脚本及控制台错误，全程没有 HTTP 请求');
    console.log(`通过 ${passed.length} 组验收，截图目录 ${snapshots}`);
  } finally {await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
