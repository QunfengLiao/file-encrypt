import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomUUID, verify } from 'node:crypto';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { createHospitalApprover, createTestDoctor } from './medical-demo/hospital-approver.mjs';

const repo = fileURLToPath(new URL('..',import.meta.url)), local = path.join(repo,'.local');
const trust = 'http://127.0.0.1:8082', cloud = 'http://127.0.0.1:8083';
const sha = value => createHash('sha256').update(value).digest('hex');
const json = value => JSON.stringify(value);
const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key,canonical(value[key])])) : value;
const require = createRequire(import.meta.url);
const clientRequire = createRequire(path.join(repo,'desktop-client/package.json'));

async function api(url, body, headers={}) {
    const response = await fetch(url,{ method: body ? 'POST' : 'GET',
        headers:{'Content-Type':'application/json',...headers}, body:body ? json(body) : undefined });
    assert.equal(response.status,200,new URL(url).pathname);
    return response.json();
}
function ok(r) { assert.equal(r.code,0,r.message); return r.data; }
function denied(r) { assert.notEqual(r.code,0,'请求应被拒绝'); }

function cli(role, method, params) {
    const jar=path.join(repo,'crypto-cli/scheme-one/target/medilink-cpabe-s1.jar');
    const java=process.env.MEDILINK_S1_JAVA_HOME ? path.join(process.env.MEDILINK_S1_JAVA_HOME,'bin/java') : 'java';
    const run=spawnSync(java,['-Dfile.encoding=UTF-8','-jar',jar,role],{input:json({id:1,method,params})+'\n',encoding:'utf8',windowsHide:true});
    assert.equal(run.status,0,method);
    const reply=JSON.parse(run.stdout);
    assert.equal(reply.status,'success',method);
    return reply.result;
}
async function upload(header,envelope,ticket,body) {
    const form=new FormData();
    form.append('meta',json({header,envelope,uploadTicket:ticket}));
    form.append('cipher',new Blob([body]),'body.ct');
    const response=await fetch(cloud+'/privacy/packages',{method:'POST',body:form});
    assert.equal(response.status,200);
    return response.json();
}

// 使用正式的 preload、主进程密码/上传接口和 Vue API 适配器。模拟确认响应前的断线。
async function desktopPublish(home,sender,input,files,inspect) {
    const { _electron }=require(process.env.MEDILINK_PLAYWRIGHT_PATH || 'playwright');
    const client=path.join(repo,'desktop-client');
    const env={...process.env, MEDILINK_CLIENT_HOME: home, MEDILINK_CLIENT_DATA:path.join(home,'config')};
    delete env.ELECTRON_RUN_AS_NODE;
    const app=await _electron.launch({executablePath:clientRequire('electron'),args:[client],cwd:client,env});
    try {
        const page=await app.firstWindow();
        await page.waitForURL(u=>u.origin==='http://localhost:3000');
        await app.context().addCookies([{name:'login_token',value:sender.token,url:'http://localhost:3000'}]);
        await page.goto('http://localhost:3000/security',{waitUntil:'networkidle'});
        await page.getByRole('heading',{name:'我的任职与权限'}).first().waitFor();
        // 首次进入该页时 Vite 会优化组件并重载。等依赖和页面都就绪再模拟业务断线。
        await page.waitForLoadState('networkidle');
        const actualHash=await page.evaluate(paths=>window.CPABEAPI.schemeOneReportHash(paths),files);
        assert.equal(actualHash,input.contentHash);
        const submit=paths=>page.evaluate(async ({input,paths})=>{
            const { publishReport }=await import('/src/api/privacy/grants.js');
            return publishReport(input,paths);
        },{input,paths});
        let stopped=false;
        const publish=async paths=>{
            try {return await submit(paths);}
            catch (err) {
                if (stopped || !/Execution context was destroyed/.test(err.message)) throw err;
                await page.waitForLoadState('networkidle');
                return submit(paths);
            }
        };
        await page.route('**/privacy/grants',route=>{
            const body=route.request().postData();
            if (!stopped && body && JSON.parse(body).op==='CONFIRM') {stopped=true;return route.abort();}
            return route.continue();
        });
        await assert.rejects(publish(files), err => {
            if (!stopped) throw new Error('桌面发布在预期断线前失败：' + err.message);
            return true;
        });
        const dir=path.join(home,'.medilink/scheme-one/publish',input.requestRef);
        const cached=JSON.parse(await readFile(path.join(dir,'package.json'),'utf8'));
        await inspect(cached);
        // 放弃另一份未完成的草稿，只清理该请求的目录，不影响断线重试。
        const abandoned=randomUUID(), other=path.join(home,'.medilink/scheme-one/publish',abandoned);
        await mkdir(other);
        await writeFile(path.join(other,'package.json'),json({shareCode:cached.shareCode}));
        await writeFile(path.join(other,'body.ct'),Buffer.from([1,2,3]));
        const storage='medilink.s1.publish.'+sender.username;
        await page.evaluate(({storage,abandoned})=>localStorage.setItem(storage,JSON.stringify({requestRef:abandoned})),{storage,abandoned});
        await page.goto('http://localhost:3000/files');
        await page.getByRole('button',{name:'共享转诊病历'}).click();
        await page.getByRole('button',{name:'重新填写'}).click();
        await page.getByLabel('来源医院',{exact:true}).waitFor();
        await assert.rejects(readFile(path.join(other,'body.ct')), {code:'ENOENT'});
        assert.equal(await page.evaluate(key=>localStorage.getItem(key),storage),null);
        await page.getByRole('button',{name:'关闭',exact:true}).last().click();
        const restored=await publish([]);
        assert.equal(restored.shareCode,cached.shareCode);
        assert.equal(restored.outcome,'PUBLISHED');
        await assert.rejects(readFile(path.join(dir,'package.json')), {code:'ENOENT'});
        return restored;
    } finally { await app.close(); }
}

test('T06 真实报告发布、上传重试、发起人策略、撤销与重发', async t => {
    const tools=JSON.parse(await readFile(path.join(local,'tools.json'),'utf8'));
    const creds=JSON.parse(await readFile(path.join(local,'privacy-cloud-secrets.json'),'utf8'));
    const {demoPassword}=JSON.parse(await readFile(path.join(local,'local-secrets.json'),'utf8'));
    const mysql=path.join(path.dirname(tools.mysqld),'mysql.exe');
    const db=q=>{
        const result=spawnSync(mysql,['--defaults-extra-file='+path.join(local,'mysql-client.ini'),'-N','-B','--default-character-set=utf8mb4'],
            {input:q,encoding:'utf8',windowsHide:true});
        assert.equal(result.status,0,'测试库操作'); return result.stdout.trim();
    };
    const access=sql=>spawnSync(mysql,['--no-defaults','-h127.0.0.1','-P13306','-umedilink_cloud','-N','-B'],
        {env:{...process.env,MYSQL_PWD:creds.databasePassword},input:sql,encoding:'utf8',windowsHide:true}).status;
    assert.equal(access('SELECT COUNT(*) FROM medilink_cloud.ml_cloud_package'),0);
    assert.notEqual(access('SELECT COUNT(*) FROM medilink_local.ml_privacy_grant'),0);
    const internal={'X-MediLink-Service':creds.serviceToken};
    const check=(code,hash)=>api(trust+'/privacy/grants?service=CHECK',{phase:'READ',shareCode:code,manifestHash:hash},internal);
    const cloudOp=(op,code)=>api(cloud+'/privacy/packages',{op,shareCode:code},internal);
    const login=async username=>ok(await api(trust+'/user/login',{username,password:demoPassword}));
    const platform=await login('medadmin'), colleague=await login('drwang01');
    const allowed=async (route,token,body)=>ok(await api(trust+route,body,token?{Authorization:token}:{}));
    const attrs=await allowed('/admin/attribute/list?pageSize=1000',platform);
    const attr=(name,value)=>attrs.find(a=>a.attributeName===name && a.attributeValue===value).attributeId;
    const hosp='海川大学附属第一医院',dept='心血管内科';
    const a=await createHospitalApprover(t,allowed,platform,attr('医院','云州市中心医院'));
    const b=await createHospitalApprover(t,allowed,platform,attr('医院',hosp));
    const sender=await createTestDoctor(t,allowed,platform,a);
    const jobA=['云州市中心医院',dept,'主治医师'],jobB=[hosp,dept,'主治医师'];
    await sender.processJob(a,'ENTRY',jobA);
    await allowed('/privacy/appointment-requests',b.token,{op:'ENROLL',username:sender.username});
    await sender.processJob(b,'ENTRY',jobB);
    const who={Authorization:sender.token}, other={Authorization:colleague};
    const grant=(input,user=who)=>api(trust+'/privacy/grants',input,user);
    const policy={hospitalId:attr('医院',hosp),departmentId:attr('科室',dept),
        titleIds:[attr('职称','主任医师'),attr('职称','主治医师')]};
    const home=await mkdtemp(path.join(tmpdir(),'medilink-t06-'));
    const source='T06-'+randomUUID(), patient='P-'+randomUUID(), subject=randomUUID();
    const ta=path.join(local,'crypto/scheme-one');
    const names=['虚构转诊摘要-甲.txt','虚构心电图-乙.bin'];
    const paths=names.map(name=>path.join(home,name)), originals=[Buffer.from('合成报告 T06'),Buffer.from([0,255,13,10,8])];
    const records="(SELECT id FROM medilink_local.ml_clinical_record WHERE source_record_no IN ('"+source+"','"+source+"-desk'))";
    const codes='(SELECT share_code FROM medilink_local.ml_privacy_grant WHERE record_id IN '+records+')';
    try {
        for (const [i,file] of paths.entries()) await writeFile(file,originals[i]);
        const digest=cli('client','reportHash',[paths]);
        assert.equal(digest,sha(json(names.map((name,i)=>json([name,originals[i].length,sha(originals[i])])).sort())));
        assert.equal(cli('client','reportHash',[[paths[0]]]),sha(originals[0]));
        const register=async no=>ok(await api(trust+'/privacy/records',{op:'IMPORT',hospitalId:attr('医院',hosp),
            sourceRecordNo:no,patientNo:patient,versionNo:1,contentHash:digest},who));
        const recordId=await register(source);
        const request={op:'PREPARE',recordId,...policy,days:7,requestRef:randomUUID()};
        const title='联调职称'+randomUUID().slice(0,8);
        await allowed('/admin/attribute/add',platform,{attributeName:'职称',attributeValue:title});
        const titleId=(await allowed('/admin/attribute/list?pageSize=1000',platform)).find(a=>a.attributeValue===title).attributeId;
        const removeTitle='/admin/attribute/delete?'+new URLSearchParams({attributeIds:titleId});
        t.after(()=>allowed(removeTitle,platform));
        const temporary=ok(await grant({...request,requestRef:randomUUID(),titleIds:[titleId]}));
        assert.match((await api(trust+removeTitle,null,{Authorization:platform})).message,/共享授权/);
        ok(await grant({op:'REVOKE',shareCode:temporary.shareCode}));
        const attempts=await Promise.all([grant(request),grant(request)]);
        const first=ok(attempts[0]), replay=ok(attempts[1]), code=first.shareCode;
        assert.match(code,/^EMR-(?:[A-HJ-NP-Z2-9]{5}-){4}[A-HJ-NP-Z2-9]{6}$/);
        assert.equal(first.outcome,'UPLOAD');assert.equal(replay.shareCode,code);assert.equal(replay.expiresAt,first.expiresAt);
        assert.equal(ok(await grant({...request,requestRef:randomUUID()})).outcome,'IN_PROGRESS');
        denied(await grant({...request,days:30})); denied(await grant(request,other)); denied(await grant(request,{}));
        denied(await check(code,'0'.repeat(64)));
        denied(await api(trust+'/privacy/grants?service=CHECK',{phase:'READ',shareCode:code},who));
        denied(await api(cloud+'/privacy/packages',{op:'REVOKE',shareCode:code},who));
        t.diagnostic('并发预留共用一个编号，其他医生无法代为发布，医生登录凭据无法执行内部服务操作。');
        const out=path.join(home,'report.ct');
        const sealed=cli('client','sealReport',[first.publicKey,first.values,paths,first.report,digest,out]);
        const body=await readFile(out), {header,verification}=sealed;
        const signInput={op:'SIGN',shareCode:code,requestRef:request.requestRef,header,verification,
            cipherBytes:sealed.cipherBytes,cipherHash:sealed.cipherHash,contentHash:digest};
        denied(await grant({...signInput,contentHash:'0'.repeat(64)})); denied(await grant(signInput,other));
        denied(await grant({...signInput,header:{...header,originalName:names[0]}}));
        const signed=ok(await grant(signInput)), envelope=signed.envelope;
        denied(await upload(header,envelope,'wrong',body));
        denied(await upload(header,{...envelope,signature:Buffer.alloc(256).toString('base64')},signed.uploadTicket,body));
        const damaged=Buffer.from(body);damaged[damaged.length-1]^=1;
        denied(await upload(header,envelope,signed.uploadTicket,damaged));
        const confirm={op:'CONFIRM',shareCode:code,requestRef:request.requestRef,manifestHash:signed.manifestHash};
        denied(await grant(confirm));
        for (const result of await Promise.all([upload(header,envelope,signed.uploadTicket,body),upload(header,envelope,signed.uploadTicket,body)]))
            assert.equal(ok(result).manifestHash,signed.manifestHash);
        denied(await check(code,signed.manifestHash));
        const secondFile=path.join(home,'other.ct');
        const second=cli('client','sealReport',[first.publicKey,first.values,paths,first.report,digest,secondFile]);
        const secondSign=ok(await grant({...signInput,...second}));
        denied(await upload(second.header,secondSign.envelope,secondSign.uploadTicket,await readFile(secondFile)));
        const conflict=sha(code+'\n'+second.cipherHash);
        await assert.rejects(readFile(path.join(local,'privacy-cloud/objects',conflict)), {code:'ENOENT'});
        denied(await grant({...confirm,manifestHash:secondSign.manifestHash})); denied(await grant(confirm,other));
        for(let i=0;i<2;i++) assert.equal(ok(await grant(confirm)).status,'PUBLISHED');
        denied(await grant({...confirm,manifestHash:secondSign.manifestHash}));
        const pin=ok(await check(code,signed.manifestHash));
        const receipt=ok(await cloudOp('STATUS',code));
        assert.equal(sha(json(canonical(receipt.envelope.manifest))),signed.manifestHash);
        assert.ok(verify('sha256',Buffer.from(json(canonical(envelope.manifest))),
            {key:Buffer.from(pin.signingPublicKey,'base64'),format:'der',type:'spki'},Buffer.from(envelope.signature,'base64')));
        const mine=ok(await grant({op:'MINE',shareCode:code}));
        assert.equal(mine.policyTree.op,'AND');
        const [h,d,levels]=mine.policyTree.children;
        assert.deepEqual([h.value,d.value,levels.op],[hosp,dept,'OR']);
        assert.deepEqual(levels.children.map(n=>n.value).sort(),['主治医师','主任医师'].sort());
        for(const op of ['MINE','REVOKE']) denied(await grant({op,shareCode:code},other));
        assert.ok(ok(await grant({op:'MINE',pageSize:1})).some(g=>g.shareCode===code));
        assert.ok(!ok(await grant({op:'MINE',pageSize:100},other)).some(g=>g.shareCode===code));
        const reuse=ok(await grant({...request,requestRef:randomUUID(),days:30,titleIds:[...policy.titleIds].reverse().concat(policy.titleIds[0])}));
        assert.equal(reuse.outcome,'REUSED'); assert.equal(reuse.shareCode,code); assert.equal(reuse.expiresAt,first.expiresAt);
        const publicData=db("SELECT CONCAT_WS('|',share_code,object_key,manifest_json,CONVERT(ct_header USING utf8mb4)) FROM medilink_cloud.ml_cloud_package WHERE share_code='"+code+"'");
        const cloudLogs=await Promise.all(['stdout','stderr'].map(stream=>
            readFile(path.join(local,'logs','privacy-cloud.'+stream+'.log'),'utf8')));
        for(const secret of [hosp,dept,'主治医师','主任医师',source,patient,digest,...names]) {
            assert.ok(!publicData.includes(secret)); assert.ok(!body.includes(Buffer.from(secret)));
            assert.ok(cloudLogs.every(log=>!log.includes(secret)));
        }
        assert.equal(db('SELECT COUNT(*) FROM medilink_cloud.ml_cloud_open_history WHERE share_code IN '+codes),'0');
        t.diagnostic('同条件复用原码和原期限，发起人可回看策略树，云包未含测试明文标识。');

        const job=[hosp,dept,'主治医师'];
        cli('ta','issueBatch',[ta,header.paramsId,subject,1,[job]]);
        const key=JSON.parse(await readFile(path.join(ta,'keys',subject,'1.s1.sk'),'utf8')).keys[0];
        let matched;
        for (let row=2;row<header.rows.length;row++) {
            const pre=cli('client','precheckToken',[key]);
            const checked=cli('cloud','precheck',[receipt.header,pre.token,row]);
            if(cli('client','verify',[verification,checked,pre.blind])) {matched=row;break;}
        }
        assert.ok(matched>=2);
        const round=cli('client','decryptToken',[key]);
        const partial=cli('cloud','transform',[receipt.header,round.token,matched]);
        const obj=db("SELECT object_key FROM medilink_cloud.ml_cloud_package WHERE share_code='"+code+"'");
        assert.match(obj,/^[0-9a-f]{64}$/);
        const opened=path.join(home,'opened.zip'), dest=path.join(home,'opened');
        cli('client','open',[receipt.header,verification,partial,round.blind,path.join(local,'privacy-cloud/objects',obj),opened]);
        await mkdir(dest); await clientRequire('extract-zip')(opened,{dir:dest});
        for (const [i,name] of names.entries()) assert.deepEqual(await readFile(path.join(dest,'attachments',String(i),name)),originals[i]);
        assert.equal(JSON.parse(await readFile(path.join(dest,'record.json'),'utf8')).patientNo,patient);
        t.diagnostic('从云端落盘的密文恢复两份附件，与原件逐字节一致。');

        await sender.processJob(b,'LEAVE',jobB);
        for(const input of [request,signInput,confirm]) assert.match((await grant(input)).message,/无有效任职/);
        denied(await upload(header,envelope,signed.uploadTicket,body));
        await sender.processJob(a,'LEAVE',jobA);
        assert.match((await grant({...request,requestRef:randomUUID()})).message,/无有效任职/);
        assert.equal(ok(await grant({op:'MINE',shareCode:code})).status,'PUBLISHED');
        t.diagnostic('跨院兼任可在第二家医院发布，离开来源医院后预留、签名、上传和确认均被拒绝，离岗后仍可查看和撤销。');

        // 只锁本次测试的云端行，让第一次镜像通知实际超时；院端应已撤销。
        const lock=spawn(mysql,['--defaults-extra-file='+path.join(local,'mysql-client.ini'),'-N','-B','--unbuffered'],
            {windowsHide:true,stdio:['pipe','pipe','ignore']});
        const closed=once(lock,'close');
        const lines=createInterface({input:lock.stdout});
        try {
            const locked=once(lines,'line',{signal:AbortSignal.timeout(10000)});
            lock.stdin.write("START TRANSACTION; SELECT 'locked' FROM medilink_cloud.ml_cloud_package WHERE share_code='"+code+"' FOR UPDATE;\n");
            assert.equal((await locked)[0],'locked');
            const revoked=ok(await grant({op:'REVOKE',shareCode:code}));
            assert.equal(revoked.status,'REVOKED');
            assert.equal(revoked.mirrorSynced,false);
            assert.equal(db("SELECT status FROM medilink_cloud.ml_cloud_package WHERE share_code='"+code+"'"),'READY');
            denied(await check(code,signed.manifestHash));
        } finally {
            lock.stdin.end('ROLLBACK;\n');
            await closed;
            lines.close();
        }
        assert.equal(ok(await grant({op:'REVOKE',shareCode:code})).mirrorSynced,true);
        await sender.processJob(a,'ENTRY',jobA);
        await sender.processJob(b,'ENTRY',jobB);
        t.diagnostic('撤销通知超时时院端已拒绝放行，重试后云端完成撤销。');
        assert.equal(ok(await grant(request)).outcome,'TERMINAL');
        denied(await check(code,signed.manifestHash)); denied(await cloudOp('STATUS',code));
        assert.deepEqual(ok(await grant({op:'MINE',shareCode:code})).policyTree,mine.policyTree);
        const retry={...request,requestRef:randomUUID()};
        assert.equal(ok(await grant(retry)).outcome,'NEEDS_REISSUE');
        const fresh=ok(await grant({...retry,previousCode:code}));
        assert.notEqual(fresh.shareCode,code);
        const stageReissue=async (reservation,requestRef)=>{
            const file=path.join(home,reservation.shareCode+'.ct');
            const packet=cli('client','sealReport',[reservation.publicKey,reservation.values,paths,reservation.report,digest,file]);
            const identity={shareCode:reservation.shareCode,requestRef};
            const signed=ok(await grant({op:'SIGN',...identity,...packet}));
            ok(await upload(packet.header,signed.envelope,signed.uploadTicket,await readFile(file)));
            return {op:'CONFIRM',...identity,manifestHash:signed.manifestHash};
        };
        const reissued=await stageReissue(fresh,retry.requestRef);
        assert.equal(ok(await grant(reissued)).status,'PUBLISHED');
        ok(await check(fresh.shareCode,reissued.manifestHash));
        denied(await check(code,signed.manifestHash));
        const abandonedRequest={...request,titleIds:[policy.titleIds[0]],requestRef:randomUUID()};
        const abandoned=ok(await grant(abandonedRequest));
        db("UPDATE medilink_local.ml_privacy_grant SET created_at=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 DAY) WHERE share_code='"+abandoned.shareCode+"'");
        assert.equal(ok(await grant(abandonedRequest)).status,'EXPIRED');
        db("UPDATE medilink_local.ml_privacy_grant SET expires_at=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 SECOND) WHERE share_code='"+fresh.shareCode+"'");
        const timed=ok(await grant({...request,requestRef:randomUUID()}));
        assert.equal(timed.status,'EXPIRED');assert.equal(timed.outcome,'NEEDS_REISSUE');
        assert.equal(ok(await grant({...request,requestRef:randomUUID(),previousCode:code})).outcome,'NEEDS_REISSUE');
        const lastRequest={...request,requestRef:randomUUID(),previousCode:fresh.shareCode};
        const last=ok(await grant(lastRequest));
        assert.notEqual(last.shareCode,fresh.shareCode);
        const pendingConfirm=await stageReissue(last,lastRequest.requestRef);
        ok(await api(trust+'/privacy/records',{op:'INVALIDATE',recordId},who));
        denied(await grant({...request,requestRef:randomUUID()}));
        denied(await grant(pendingConfirm));
        denied(await check(last.shareCode,pendingConfirm.manifestHash));
        t.diagnostic('撤销后可用新码完成发布，预留超时不能放行，报告作废后拒绝确认已上传的包。');
        if (process.env.MEDILINK_S1_ELECTRON_CHECK==='1') {
            const secondId=await register(source+'-desk');
            const input={...request,recordId:secondId,requestRef:randomUUID(),contentHash:digest};
            const published=await desktopPublish(home,sender,input,paths,async cached=>{
                const ready=ok(await cloudOp('STATUS',cached.shareCode));
                denied(await check(cached.shareCode,ready.manifestHash));
            });
            db("UPDATE medilink_local.ml_privacy_grant SET expires_at=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 SECOND) WHERE share_code='"+published.shareCode+"'");
            denied(await check(published.shareCode,published.manifestHash));
            const expired=ok(await grant({...input,requestRef:randomUUID()}));
            assert.equal(expired.status,'EXPIRED');
            const renewalRef=randomUUID();
            const renewed=ok(await grant({...input,requestRef:renewalRef,previousCode:published.shareCode}));
            assert.notEqual(renewed.shareCode,published.shareCode);
            const confirmation=await stageReissue(renewed,renewalRef);
            assert.equal(ok(await grant(confirmation)).status,'PUBLISHED');
            ok(await check(renewed.shareCode,confirmation.manifestHash));
            denied(await check(published.shareCode,published.manifestHash));
            ok(await api(trust+'/privacy/records',{op:'INVALIDATE',recordId:secondId},who));
            denied(await check(renewed.shareCode,confirmation.manifestHash));
            t.diagnostic('Electron 用原密文恢复发布，已发布共享到期后可用新码发布，报告作废立即拦截新码。');
        }
    } finally {
        const objects=db('SELECT object_key FROM medilink_cloud.ml_cloud_package WHERE share_code IN '+codes).split(/\s+/).filter(Boolean);
        db('START TRANSACTION; DELETE FROM medilink_cloud.ml_cloud_package WHERE share_code IN '+codes+
            '; DELETE FROM medilink_local.ml_privacy_grant WHERE record_id IN '+records+
            "; DELETE FROM medilink_local.ml_clinical_record WHERE source_record_no IN ('"+source+"','"+source+"-desk'); COMMIT;");
        for(const obj of objects) {
            assert.match(obj,/^[0-9a-f]{64}$/);
            await rm(path.join(local,'privacy-cloud/objects',obj),{force:true});
        }
        await rm(path.join(ta,'keys',subject),{recursive:true,force:true});
        await rm(home,{recursive:true,force:true,maxRetries:3});
    }
});
