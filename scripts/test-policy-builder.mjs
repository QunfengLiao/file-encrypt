import test from 'node:test';
import assert from 'node:assert/strict';
import { createGroup, createCondition, policyToDirectory, directoryToStrategy, graphToAccessTree, attributesToAccessTree } from '../desktop-client/src/utils/cpabe/policy.js';
import { directoryToCryptoTree, toCryptoTree } from '../desktop-client/src/utils/cpabe/tree.js';
const attributes = [
  { attributeName:'医院', attributeValue:'甲院', attributeId:'a+/=' },
  { attributeName:'医院', attributeValue:'乙院', attributeId:'b+/=' },
  { attributeName:'科室', attributeValue:'心血管内科', attributeId:'c+/=' },
  { attributeName:'职称', attributeValue:'主任医师', attributeId:'d+/=' },
];
const rule=(dimension,values)=>({...createCondition(dimension),values});
const sample={...createGroup(),children:[rule('医院',['a+/=','b+/=']),rule('科室',['c+/=']),rule('职称',['d+/='])]};
function matches(tree, ids, index=tree.root) {
  const node=tree.nodes[index];
  return node.children?.length ? node.children.filter(child=>matches(tree,ids,child)).length >= node.gate[0] : ids.has(decodeURIComponent(node.att));
}
test('multi-select is OR within a dimension and AND across dimensions',()=>{
  const before=JSON.stringify(sample);
  const directory=policyToDirectory(sample,attributes), tree=directoryToCryptoTree(directory);
  for(let mask=0;mask<16;mask++) {
    const set=new Set(attributes.filter((_,i)=>mask & (1<<i)).map(a=>a.attributeId));
    assert.equal(matches(tree,set), (set.has('a+/=')||set.has('b+/='))&&set.has('c+/=')&&set.has('d+/='));
  }
  assert.equal(decodeURIComponent(directoryToStrategy(directory)),'( ( a+/= or b+/= ) and c+/= and d+/= )');
  assert.equal(JSON.stringify(sample),before);
});
test('nested groups preserve precedence, single conditions collapse safely',()=>{
  const group={...createGroup(),operator:'or',children:[{...createGroup(),children:[rule('医院',['a+/=']),rule('科室',['c+/='])]},rule('职称',['d+/='])]};
  const tree=directoryToCryptoTree(policyToDirectory(group,attributes));
  for(let mask=0;mask<16;mask++){
    const set=new Set(attributes.filter((_,i)=>mask & (1<<i)).map(a=>a.attributeId));
    assert.equal(matches(tree,set),(set.has('a+/=')&&set.has('c+/='))||set.has('d+/='));
  }
  assert.equal(decodeURIComponent(directoryToStrategy(policyToDirectory({...createGroup(),children:[rule('科室',['c+/='])]},attributes))),'c+/=');
});
test('empty groups, incomplete, deleted or wrong-dimension values cannot become a policy',()=>{
  for(const group of [createGroup(),{...createGroup(),children:[]},{...createGroup(),children:[rule('医院',['missing'])]},{...createGroup(),children:[rule('医院',['c+/='])]}]) assert.throws(()=>policyToDirectory(group,attributes));
});
test('identity dimensions preserve multiple assigned attributes without introducing logical gates',()=>{
  const tree=attributesToAccessTree(attributes,'示例医生');
  assert.equal(tree.kind,'identity');
  assert.equal(tree.children.find(n=>n.name==='医院').children.length,2);
  assert.ok(tree.children.every(n=>n.kind==='dimension'));
  const view=graphToAccessTree([{name:'0',info:'and'},{name:'1',info:'科室(心血管内科)'}],[{source:'0',target:'1'}]);
  assert.equal(view.name,'全部满足'); assert.equal(view.children[0].name,'心血管内科');
});
if(process.argv.includes('--live')) {
  const {readFile}=await import('node:fs/promises');
  const {demoPassword}=JSON.parse(await readFile(new URL('../.local/local-secrets.json',import.meta.url),'utf8'));
  const base='http://127.0.0.1:8082'; let token='';
  async function api(route,body){const response=await fetch(base+route,{method:body?'POST':'GET',headers:{Authorization:token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(30000)});const result=await response.json();assert.equal(result.code,0,result.message);return result.data;}
  token=await api('/user/login',{username:'drdu01',password:demoPassword});
  const catalog=await api('/user/attribute/list?page=1&pageSize=1000');
  const pick=(dimension,count)=>catalog.filter(a=>a.attributeName===dimension).slice(0,count).map(a=>String(a.attributeId));
  const hospital=rule('医院',pick('医院',2)), dept=rule('科室',pick('科室',1)), title=rule('职称',pick('职称',2));
  for(const group of [{...createGroup(),children:[hospital,dept,title]},{...createGroup(),operator:'or',children:[{...createGroup(),children:[hospital,dept]},title]},{...createGroup(),children:[dept]}]) {
    const directory=policyToDirectory(group,catalog);
    const strategy=directoryToStrategy(directory);
    const result=await api('/strategy2tree?'+new URLSearchParams({strategyString:strategy}));
    assert.deepEqual(directoryToCryptoTree(directory),toCryptoTree(result.tree),'editor ciphertext rows must match the server stored policy exactly');
    assert.ok(graphToAccessTree(result.pointsInfo,result.linksInfo),'same renderer accepts actual server strategy');
  }
  console.log('PASS: 3 live server round-trips, including nested groups, multi-values and a single attribute');
}
