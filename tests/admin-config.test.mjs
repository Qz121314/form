import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const sandbox={exports:{}};
vm.runInNewContext(ts.transpile(readFileSync('src/admin-config.ts','utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}),sandbox);
const {landingConfig,servicesConfig,questionnaireConfig,syncLandingDraft,applyLandingToServices}=sandbox.exports;
const clone=value=>JSON.parse(JSON.stringify(value));
function base(){return {entryTitle:'Saved home',entryDescription:'Saved description',entryImage:'',entryOptions:[{id:'a',label:'Saved service',imageUrl:'old.png',visible:true,funnelId:'f1',terminal:'lead',formGroupId:'default'},{id:'b',label:'Second',imageUrl:'',visible:true,funnelId:'f2',terminal:'link',url:'https://example.com'}],funnels:[{id:'f1',name:'Saved quiz',steps:[]},{id:'f2',name:'Other quiz',steps:[]}]};}
test('landing save does not publish service or questionnaire drafts',()=>{
 const original=base(),draft=clone(original);draft.entryTitle='New home';draft.entryOptions[0].label='Unsaved service';draft.entryOptions[0].visible=false;draft.funnels[0].name='Unsaved quiz';draft.entryOptions.reverse();
 const saved=landingConfig(original,draft);assert.equal(saved.entryTitle,'New home');assert.equal(saved.entryOptions[1].visible,false);assert.equal(saved.entryOptions[1].label,'Saved service');assert.equal(saved.funnels[0].name,'Saved quiz');
});
test('service save retains landing state and previously saved questionnaire',()=>{
 const original=base(),draft=clone(original);draft.entryTitle='Unsaved home';draft.entryOptions[0].label='Edited service';draft.entryOptions[0].visible=false;draft.entryOptions.reverse();draft.funnels[0].name='Unsaved quiz';draft.funnels.push({id:'f3',name:'Unsaved quiz name',steps:[{id:'pending'}]});draft.entryOptions.push({id:'c',label:'New',imageUrl:'draft.png',visible:true,funnelId:'f3'});
 const saved=servicesConfig(original,draft);assert.equal(saved.entryTitle,'Saved home');assert.equal(saved.entryOptions[0].id,'a');assert.equal(saved.entryOptions[0].label,'Edited service');assert.equal(saved.entryOptions[0].visible,true);assert.equal(saved.entryOptions[2].visible,false);assert.equal(saved.funnels[0].name,'Saved quiz');assert.equal(saved.funnels[2].id,'f3');assert.equal(saved.funnels[2].steps.length,0);assert.equal(saved.funnels[2].name,'New question funnel');
});
test('questionnaire save only publishes the selected questionnaire',()=>{
 const original=base(),draft=clone(original);draft.funnels[0].name='First draft';draft.funnels[1].name='Second draft';const saved=questionnaireConfig(original,draft,'f1');assert.equal(saved.funnels[0].name,'First draft');assert.equal(saved.funnels[1].name,'Other quiz');assert.equal(saved.entryOptions[0].label,'Saved service');
});
test('syncing service changes preserves pending landing edits',()=>{
 const original=base(),draft=clone(original);draft.entryOptions[0].visible=false;draft.entryTitle='Unsaved home';const saved=clone(original);saved.entryOptions[0].label='New name';saved.entryOptions.push({id:'c',label:'New',imageUrl:'',visible:false});const next=syncLandingDraft(saved,draft);assert.equal(next.entryTitle,'Unsaved home');assert.equal(next.entryOptions[0].visible,false);assert.equal(next.entryOptions[0].label,'New name');assert.equal(next.entryOptions.length,3);const serviceDraft=clone(original);serviceDraft.entryOptions[0].label='Unsaved service name';const applied=applyLandingToServices(serviceDraft,next);assert.equal(applied.entryOptions[0].label,'Unsaved service name');assert.equal(applied.entryOptions[0].visible,false);
});

