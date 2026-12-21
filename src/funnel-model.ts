export type StepType = 'choice'|'text'|'tel'|'email'|'zip'|'textarea'|'date'|'time'|'content';
export type FunnelTerminal = 'lead'|'link';
export type BranchTerminal = {type:'lead'|'link';formGroupId:string;url:string};
export type FunnelOption = {id:string;label:string;imageUrl:string;nextStepId:string;terminal?:BranchTerminal};
export type FunnelStep = {id:string;type:StepType;title:string;description:string;imageUrl:string;required:boolean;nextStepId:string;options:FunnelOption[]};
export type Funnel = {id:string;name:string;steps:FunnelStep[];enabled?:boolean;terminal?:FunnelTerminal;url?:string;conversionTitle?:string;conversionDescription?:string;conversionImage?:string;buttonLabel?:string};
export type EntryOption = {id:string;label:string;imageUrl:string;funnelId:string;formGroupId:string;visible:boolean;terminal:FunnelTerminal;url:string;conversionTitle:string;conversionDescription:string;conversionImage:string;buttonLabel:string};
export type FunnelConfig = {entryTitle:string;entryDescription:string;entryImage:string;entryOptions:EntryOption[];funnels:Funnel[]};

export const stepTypeNames:Record<StepType,string>={choice:'选择题',text:'简短填空',tel:'电话号码',email:'电子邮箱',zip:'邮编',textarea:'详细填写',date:'日期',time:'时间',content:'介绍内容'};

export function newStep(type:StepType='text'):FunnelStep{return{id:crypto.randomUUID(),type,title:'',description:'',imageUrl:'',required:type!=='content',nextStepId:'',options:type==='choice'?[{id:crypto.randomUUID(),label:'',imageUrl:'',nextStepId:''},{id:crypto.randomUUID(),label:'',imageUrl:'',nextStepId:''}]:[]};}
export function newFunnel():Funnel{return{id:crypto.randomUUID(),name:'',steps:[]};}

export function defaultFunnelConfig():FunnelConfig{return{entryTitle:'',entryDescription:'',entryImage:'',entryOptions:[],funnels:[]};}

export function nextStepId(funnel:Funnel,step:FunnelStep,answer?:string):string|null{
 if(step.type==='choice'){
  const choice=step.options.find(option=>option.id===answer);
  if(choice?.nextStepId==='__end__')return null;
  if(choice?.nextStepId)return choice.nextStepId;
 }
 if(step.nextStepId==='__end__')return null;
 if(step.nextStepId)return step.nextStepId;
 const index=funnel.steps.findIndex(item=>item.id===step.id);
 return index>=0&&index+1<funnel.steps.length?funnel.steps[index+1].id:null;
}

export function branchTerminal(step:FunnelStep,answer?:string):BranchTerminal|undefined {
 if(step.type!=='choice')return undefined;
 const option=step.options.find(item=>item.id===answer);
 return option?.nextStepId==='__end__'?option.terminal:undefined;
}

export function findRouteIssue(funnel:Funnel):string|undefined {
 const state=new Map<string,number>();
 function visit(id:string):string|undefined {
  if(state.get(id)===1)return id;
  if(state.get(id)===2)return undefined;
  const index=funnel.steps.findIndex(item=>item.id===id);
  if(index<0)return id;
  state.set(id,1);
  const step=funnel.steps[index],fallback=step.nextStepId||funnel.steps[index+1]?.id||'';
  const targets=step.type==='choice'?step.options.map(option=>option.nextStepId||fallback):[fallback];
  if(step.type==='choice'&&!step.required)targets.push(fallback);
  for(const target of targets){if(target&&target!=='__end__'){if(state.get(target)===1)return id;const issue=visit(target);if(issue)return issue;}}
  state.set(id,2);return undefined;
 }
 return funnel.steps[0]?visit(funnel.steps[0].id):undefined;
}

export function routeProgress(funnel:Funnel,history:string[],answers:Record<string,string>):number{
 const step= funnel.steps.find(item=>item.id===history.at(-1));
 if(!step)return 0;
 const next=nextStepId(funnel,step,answers[step.id]);
 const longest=(id:string|null,seen:Set<string>):number=>{
  if(!id||seen.has(id))return 0;
  const current=funnel.steps.find(item=>item.id===id);if(!current)return 0;
  const copy=new Set(seen);copy.add(id);
  const targets=current.type==='choice'?current.options.map(option=>option.nextStepId||current.nextStepId||nextStepId(funnel,current)).filter((item):item is string=>!!item):[current.nextStepId||nextStepId(funnel,current)].filter((item):item is string=>!!item);
  return 1+Math.max(0,...targets.map(target=>longest(target,copy)));
 };
 const total=history.length+longest(next,new Set(history));
 return total?Math.min(1,history.length/total):1;
}
