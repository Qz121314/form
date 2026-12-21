import {useState} from 'react';
import type {EntryOption,Funnel,FunnelConfig,FunnelStep} from './funnel-model';
import {branchTerminal,nextStepId,routeProgress} from './funnel-model';

type SubmitData={serviceId:string;funnelId:string;path:string[];answers:Record<string,string>;consent:boolean};
type Props={config:FunnelConfig;brand:string;privacyUrl:string;disclosure:string;consentRequired:boolean;submitLabel:string;success:boolean;busy:boolean;message:string;onSubmit:(data:SubmitData)=>void;onRetry:()=>void};

export function PublicFunnel(props:Props){
 const [serviceId,setServiceId]=useState('');
 const [history,setHistory]=useState<string[]>([]);
 const [answers,setAnswers]=useState<Record<string,string>>({});
 const [consent,setConsent]=useState(false);
 const [showConversion,setShowConversion]=useState(false);
 const service=props.config.entryOptions.find(item=>item.id===serviceId);
 const funnel=props.config.funnels.find(item=>item.id===service?.funnelId);
 const step=funnel?.steps.find(item=>item.id===history.at(-1));
 const entry=!funnel;
 const path=history;
 const progress=entry?0.08:showConversion?1:funnel?Math.max(.08,routeProgress(funnel,history,answers)):0;
 const terminal=step?branchTerminal(step,answers[step.id])||service:service;
 const isFinal=!!step&&!!funnel&&!nextStepId(funnel,step,answers[step.id]);
 const canContinue=!step||step.type==='content'||!step.required||!!answers[step.id]?.trim();

 function openService(id:string){
  const option=props.config.entryOptions.find(item=>item.id===id&&item.visible);const next=props.config.funnels.find(item=>item.id===option?.funnelId);if(!option||!next)return;
  if(!next.steps.length&&option.terminal==='link'&&option.url){window.location.assign(option.url);return;}
  setAnswers({});setConsent(false);setServiceId(option.id);
  setHistory(next.steps.length?[next.steps[0].id]:[]);
  setShowConversion(!next.steps.length);
 }
 function back(){
  if(showConversion){setShowConversion(false);if(!history.length)setServiceId('');return;}
  if(history.length>1){setHistory(history.slice(0,-1));return;}
  setServiceId('');setHistory([]);setShowConversion(false);
 }
 function advance(){
  if(!step||!funnel||!canContinue)return;
  const next=nextStepId(funnel,step,answers[step.id]);
  if(!next){if(!service||!terminal)return;const kind='terminal' in terminal?terminal.terminal:terminal.type;if(kind==='link'){if(terminal.url)window.location.assign(terminal.url);return;}if(props.consentRequired&&!consent)return;props.onSubmit({serviceId:service.id,funnelId:funnel.id,path,answers,consent});return;}
  setHistory([...history,next]);
 }
 function answer(value:string){if(step){setAnswers({...answers,[step.id]:value});setConsent(false);}}
 function restart(){setServiceId('');setHistory([]);setAnswers({});setConsent(false);setShowConversion(false);props.onRetry();}
 function fieldControl(current:FunnelStep){
  if(current.type==='choice')return <div className={current.options.some(option=>option.imageUrl)?'survey-options image-options':'survey-options'}>{current.options.map(option=><button type="button" className={answers[current.id]===option.id?'survey-option selected':'survey-option'} aria-pressed={answers[current.id]===option.id} key={option.id} onClick={()=>answer(option.id)}>{option.imageUrl&&<img src={option.imageUrl} alt="" loading="lazy"/>}<span>{option.label}</span><i aria-hidden="true">{answers[current.id]===option.id?'✓':'○'}</i></button>)}</div>;
  if(current.type==='content')return null;
  const type=current.type==='tel'?'tel':current.type==='email'?'email':current.type==='date'?'date':current.type==='time'?'time':'text';
  return current.type==='textarea'?<textarea className="survey-input" rows={4} autoFocus maxLength={2000} required={current.required} value={answers[current.id]||''} onChange={e=>answer(e.target.value)} placeholder="Type your answer"/>:<input className="survey-input" autoFocus type={type} inputMode={current.type==='tel'?'tel':current.type==='zip'?'numeric':undefined} pattern={current.type==='zip'?'[0-9]{5}(-[0-9]{4})?':undefined} title={current.type==='zip'?'Enter a 5-digit ZIP code or ZIP+4.':undefined} maxLength={2000} required={current.required} value={answers[current.id]||''} onChange={e=>answer(e.target.value)} placeholder={current.type==='tel'?'Phone number':current.type==='email'?'Email address':'Type your answer'}/>;
 }


 return <main className="survey-page">
  <header className="survey-header"><a className="survey-brand" href="/">{props.brand}</a><span>APPOINTMENT & SERVICE REQUESTS</span></header>
  <section className="survey-shell">
   <div className="survey-progress-row">{!entry&&!props.success&&<button className="survey-back" type="button" onClick={back} aria-label="Go back">← Back</button>}<span>{entry?'GET STARTED':showConversion?'YOUR NEXT STEP':`STEP ${history.length}`}</span></div>
   <div className="survey-progress" aria-label="Question progress"><span style={{width:`${progress*100}%`}}/></div>
   {entry?<>
    {props.config.entryImage&&<div className="survey-entry-image"><img src={props.config.entryImage} alt=""/></div>}
    <div className="survey-question"><p className="survey-overline">FIND YOUR NEXT STEP</p><h1>{props.config.entryTitle}</h1>{props.config.entryDescription&&<p>{props.config.entryDescription}</p>}</div>
    <div className={props.config.entryOptions.some(option=>option.imageUrl)?'survey-options image-options':'survey-options'}>{props.config.entryOptions.filter(option=>option.visible&&props.config.funnels.some(item=>item.id===option.funnelId)).map(option=><button className="survey-option" type="button" key={option.id} onClick={()=>openService(option.id)}>{option.imageUrl&&<img src={option.imageUrl} alt=""/>}<span>{option.label}</span><i aria-hidden="true">↗</i></button>)}</div>
    {!props.config.entryOptions.some(option=>option.visible&&props.config.funnels.some(item=>item.id===option.funnelId))&&<div className="survey-empty">Services are being set up. Please check back soon.</div>}
   </>:props.success?<div className="survey-result" role="status"><span className="result-mark">✓</span><p className="survey-overline">REQUEST RECEIVED</p><h1>Thank you.</h1><p>Your request has been received. The service team will follow up with you.</p><button type="button" className="survey-primary" onClick={restart}>Start again</button></div>:funnel&&service&&showConversion?<div className="survey-empty">This service is not ready yet.</div>:step&&funnel?<>
    {step.imageUrl&&<div className="survey-step-image"><img src={step.imageUrl} alt=""/></div>}
    <div className="survey-question"><p className="survey-overline">{service?.label.toUpperCase()}</p><h1>{step.title}</h1>{step.description&&<p>{step.description}</p>}</div>
    {fieldControl(step)}
    {isFinal&&terminal&&('terminal' in terminal?terminal.terminal:terminal.type)==='lead'&&props.disclosure&&(props.consentRequired?<label className="survey-consent"><input type="checkbox" checked={consent} onChange={event=>setConsent(event.target.checked)}/><span>{props.disclosure}</span></label>:<p className="survey-disclosure">{props.disclosure}</p>)}
    {props.message&&<p className="survey-error" role="alert">{props.message}</p>}
    <div className="survey-actions">{isFinal&&terminal&&('terminal' in terminal?terminal.terminal:terminal.type)==='lead'&&props.privacyUrl&&<a href={props.privacyUrl}>Privacy</a>}<button type="button" className="survey-primary" disabled={props.busy||!canContinue||(isFinal&&terminal&&('terminal' in terminal?terminal.terminal:terminal.type)==='lead'&&props.consentRequired&&!consent)} onClick={advance}>{props.busy?'Sending…':isFinal&&terminal&&('terminal' in terminal?terminal.terminal:terminal.type)==='lead'?'Submit request':'Continue →'}</button></div>
   </>:<div className="survey-empty">This service is not ready yet.</div>}
  </section>
  <footer className="survey-footer">{props.brand}</footer>
 </main>;
}
