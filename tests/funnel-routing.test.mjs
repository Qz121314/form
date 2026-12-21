import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const source=readFileSync('src/funnel-model.ts','utf8');
const context={exports:{}};vm.runInNewContext(ts.transpile(source,{module:ts.ModuleKind.CommonJS}),context);
const {nextStepId}=context.exports;
test('an answer can end the questionnaire without following later questions',()=>{
 const step={id:'q1',type:'choice',nextStepId:'',options:[{id:'a',nextStepId:'__end__'},{id:'b',nextStepId:''}]};
 const funnel={steps:[step,{id:'q2',type:'text',nextStepId:'',options:[]}]};
 assert.equal(nextStepId(funnel,step,'a'),null);
 assert.equal(nextStepId(funnel,step,'b'),'q2');
});
test('a non-choice step can end the questionnaire explicitly',()=>{
 const step={id:'q1',type:'text',nextStepId:'__end__',options:[]};
 assert.equal(nextStepId({steps:[step,{id:'q2'}]},step),null);
});
test('server accepts a branch ending at conversion',()=>{
 const worker=readFileSync('src/worker.ts','utf8');const from=worker.indexOf('function safeImage'),to=worker.indexOf('const cookie',from);const sandbox={module:{exports:{}},URL};vm.runInNewContext(ts.transpile(worker.slice(from,to)+'\nmodule.exports={validFunnelConfig};',{module:ts.ModuleKind.CommonJS}),sandbox);
 const option={id:'service',label:'Service',imageUrl:'',funnelId:'funnel',formGroupId:'default',visible:true,terminal:'lead',url:'',conversionTitle:'',conversionDescription:'',conversionImage:'',buttonLabel:''};
 const q={id:'q1',type:'choice',title:'Choose',description:'',imageUrl:'',required:true,nextStepId:'',options:[{id:'a',label:'End',imageUrl:'',nextStepId:'__end__'},{id:'b',label:'Continue',imageUrl:'',nextStepId:''}]};const q2={id:'q2',type:'text',title:'Next',description:'',imageUrl:'',required:true,nextStepId:'',options:[]};
 assert.equal(sandbox.module.exports.validFunnelConfig({entryTitle:'Choose',entryDescription:'',entryImage:'',entryOptions:[option],funnels:[{id:'funnel',name:'Funnel',steps:[q,q2]}]}),true);
});
test('branch conversion is only applied to the selected ending answer',()=>{
 const {branchTerminal}=context.exports;const target={type:'lead',formGroupId:'group-a',url:''};const step={type:'choice',options:[{id:'a',nextStepId:'__end__',terminal:target},{id:'b',nextStepId:'q2',terminal:target}]};
 assert.equal(branchTerminal(step,'a'),target);assert.equal(branchTerminal(step,'b'),undefined);assert.equal(branchTerminal(step,'missing'),undefined);
});
test('route validation detects cycles created by moving questions',()=>{
 const {findRouteIssue}=context.exports;
 const question=(id,nextStepId)=>({id,type:'text',nextStepId,options:[]});
 const forward={steps:[question('a','b'),question('b','')]};
 const reordered={steps:[question('b',''),question('a','b')]};
 assert.equal(findRouteIssue(forward),undefined);
 assert.ok(findRouteIssue(reordered));
});
test('route validation accepts ending a branch early',()=>{
 const {findRouteIssue}=context.exports;
 const funnel={steps:[{id:'a',type:'choice',required:true,nextStepId:'',options:[{nextStepId:'__end__'},{nextStepId:'b'}]},{id:'b',type:'text',nextStepId:'',options:[]}]};
 assert.equal(findRouteIssue(funnel),undefined);
});
