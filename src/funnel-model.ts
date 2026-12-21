export type StepType = 'choice'|'name'|'text'|'tel'|'email'|'zip'|'textarea'|'date'|'time'|'content';
export type FunnelTerminal = 'lead'|'link';
export type BranchTerminal = {type:'lead'|'link';formGroupId:string;url:string};
export type FunnelOption = {id:string;label:string;imageUrl:string;nextStepId:string;terminal?:BranchTerminal};
export type FunnelStep = {id:string;type:StepType;title:string;description:string;imageUrl:string;required:boolean;nextStepId:string;options:FunnelOption[]};
export type Funnel = {id:string;name:string;steps:FunnelStep[];enabled?:boolean;terminal?:FunnelTerminal;url?:string;conversionTitle?:string;conversionDescription?:string;conversionImage?:string;buttonLabel?:string};
export type EntryOption = {id:string;label:string;imageUrl:string;funnelId:string;formGroupId:string;visible:boolean;terminal:FunnelTerminal;url:string;conversionTitle:string;conversionDescription:string;conversionImage:string;buttonLabel:string};
export type FunnelConfig = {entryTitle:string;entryDescription:string;entryImage:string;entryOptions:EntryOption[];funnels:Funnel[]};

export const stepTypeNames:Record<StepType,string>={choice:'选择题',name:'姓名',text:'普通填空',tel:'电话号码',email:'电子邮箱',zip:'邮编',textarea:'详细填写',date:'日期',time:'时间',content:'介绍内容'};

export function answerError(step:FunnelStep,raw:string):string {
 if(step.type==='content')return '';
 const value=raw.trim();
 if(!value)return step.required?'Please answer this question.':'';
 if(value.length>2000)return 'Answer is too long.';
 if(step.type==='choice'&&!step.options.some(option=>option.id===value))return 'Please choose one of the available options.';
 if(step.type==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))return 'Please enter a valid email address.';
 if(step.type==='zip'&&!/^\d{5}(?:-\d{4})?$/.test(value))return 'Please enter a 5-digit ZIP code or ZIP+4.';
 if(step.type==='tel'&&(!/^[+\d().\s-]+$/.test(value)||value.replace(/\D/g,'').length<6||value.replace(/\D/g,'').length>15))return 'Please enter a valid phone number.';
 if(step.type==='date'){const date=new Date(value+'T00:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(date.valueOf())||date.toISOString().slice(0,10)!==value)return 'Please enter a valid date.';}
 if(step.type==='time'&&(!/^\d{2}:\d{2}$/.test(value)||Number(value.slice(0,2))>23||Number(value.slice(3))>59))return 'Please enter a valid time.';
 return '';
}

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

export function hasEmptyLeadPath(funnel:Funnel,service:EntryOption,needsPhone=false):boolean {
 if(!funnel.steps.length)return service.terminal==='lead';
 const memo=new Map<string,boolean>();
 function visit(id:string,hasField:boolean,seen:Set<string>):boolean {
  if(seen.has(id))return false;
  const key=id+':'+hasField;if(memo.has(key))return memo.get(key)!;
  const step=funnel.steps.find(item=>item.id===id);if(!step)return false;
  const visited=new Set(seen);visited.add(id);
  const containsField=hasField||(needsPhone?step.type==='tel':step.type!=='choice'&&step.type!=='content');
  const answers=step.type==='choice'?[...step.options.map(option=>option.id),...(!step.required?['']:[])]:[''];
  const result=answers.some(answer=>{
   const next=nextStepId(funnel,step,answer);
   if(next)return visit(next,containsField,visited);
   return (branchTerminal(step,answer)?.type||service.terminal)==='lead'&&!containsField;
  });
  memo.set(key,result);return result;
 }
 return visit(funnel.steps[0].id,false,new Set());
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
