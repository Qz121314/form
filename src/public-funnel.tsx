import {useState} from 'react';
import type {EntryOption,Funnel,FunnelConfig,FunnelStep} from './funnel-model';
import {nextStepId,routeProgress} from './funnel-model';

type SubmitData={serviceId:string;funnelId:string;path:string[];answers:Record<string,string>;contact:{name:string;phone:string;zip:string};consent:boolean};
type Props={config:FunnelConfig;brand:string;privacyUrl:string;disclosure:string;consentRequired:boolean;submitLabel:string;success:boolean;busy:boolean;message:string;onSubmit:(data:SubmitData)=>void;onRetry:()=>void};

export function PublicFunnel(props:Props){
 const [serviceId,setServiceId]=useState('');
 const [history,setHistory]=useState<string[]>([]);
 const [answers,setAnswers]=useState<Record<string,string>>({});
 const [contact,setContact]=useState({name:'',phone:'',zip:''});
 const [consent,setConsent]=useState(false);
 const [showConversion,setShowConversion]=useState(false);
 const service=props.config.entryOptions.find(item=>item.id===serviceId);
 const funnel=props.config.funnels.find(item=>item.id===service?.funnelId);
 const step=funnel?.steps.find(item=>item.id===history.at(-1));
 const entry=!funnel;
 const path=history;
 const progress=entry?0.08:showConversion?1:funnel?Math.max(.08,routeProgress(funnel,history,answers)):0;
 const canContinue=!step||step.type==='content'||!step.required||!!answers[step.id]?.trim();

 function openService(id:string){
  const option=props.config.entryOptions.find(item=>item.id===id&&item.visible);const next=props.config.funnels.find(item=>item.id===option?.funnelId);if(!option||!next)return;
  setAnswers({});setContact({name:'',phone:'',zip:''});setConsent(false);setServiceId(option.id);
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
  if(!next){setShowConversion(true);return;}
  setHistory([...history,next]);
 }
 function convert(){
  if(service?.terminal==='link'&&service.url)window.location.assign(service.url);
 }
 function answer(value:string){if(!step)return;setAnswers({...answers,[step.id]:value});const title=step.title.toLowerCase();if(step.type==='tel')setContact(current=>({...current,phone:value}));else if(step.type==='zip')setContact(current=>({...current,zip:value}));else if(/\bname\b/.test(title))setContact(current=>({...current,name:value}));}
 function restart(){setServiceId('');setHistory([]);setAnswers({});setContact({name:'',phone:'',zip:''});setConsent(false);setShowConversion(false);props.onRetry();}
 function fieldControl(current:FunnelStep){
  if(current.type==='choice')return <div className={current.options.some(option=>option.imageUrl)?'survey-options image-options':'survey-options'}>{current.options.map(option=><button type="button" className={answers[current.id]===option.id?'survey-option selected':'survey-option'} aria-pressed={answers[current.id]===option.id} key={option.id} onClick={()=>answer(option.id)}>{option.imageUrl&&<img src={option.imageUrl} alt="" loading="lazy"/>}<span>{option.label}</span><i aria-hidden="true">{answers[current.id]===option.id?'✓':'○'}</i></button>)}</div>;
  if(current.type==='content')return null;
  const type=current.type==='tel'?'tel':current.type==='email'?'email':current.type==='date'?'date':current.type==='time'?'time':'text';
  return current.type==='textarea'?<textarea className="survey-input" rows={4} autoFocus maxLength={2000} required={current.required} value={answers[current.id]||''} onChange={e=>answer(e.target.value)} placeholder="Type your answer"/>:<input className="survey-input" autoFocus type={type} inputMode={current.type==='tel'?'tel':current.type==='zip'?'numeric':undefined} pattern={current.type==='zip'?'[0-9]{5}(-[0-9]{4})?':undefined} title={current.type==='zip'?'Enter a 5-digit ZIP code or ZIP+4.':undefined} maxLength={2000} required={current.required} value={answers[current.id]||''} onChange={e=>answer(e.target.value)} placeholder={current.type==='tel'?'Phone number':current.type==='email'?'Email address':'Type your answer'}/>;
 }

 function conversion(f:Funnel,s:EntryOption){
  const title=s.conversionTitle?.trim()||(s.terminal==='lead'?'Your request is ready.':'Continue to the service');
  const label=s.buttonLabel?.trim()||(s.terminal==='lead'?props.submitLabel:'Continue ↗');
  return <>
   {s.conversionImage&&<div className="survey-step-image"><img src={s.conversionImage} alt=""/></div>}
   <div className="survey-question"><p className="survey-overline">{s.label.toUpperCase()} · NEXT STEP</p><h1>{title}</h1>{s.conversionDescription&&<p>{s.conversionDescription}</p>}</div>
   {s.terminal==='lead'?<form className="survey-contact-form" onSubmit={event=>{event.preventDefault();if(!f||!service)return;props.onSubmit({serviceId:service.id,funnelId:f.id,path,answers,contact,consent})}}>
    <label>Name<input required autoComplete="name" maxLength={100} value={contact.name} onChange={event=>setContact({...contact,name:event.target.value})}/></label>
    <label>Phone number<input required type="tel" inputMode="tel" autoComplete="tel" maxLength={24} pattern="[+0-9().\\s-]+" title="Enter a US phone number with 10 digits." value={contact.phone} onChange={event=>setContact({...contact,phone:event.target.value})}/></label>
    <label>ZIP code<input required inputMode="numeric" autoComplete="postal-code" maxLength={10} pattern="[0-9]{5}(-[0-9]{4})?" title="Enter a 5-digit ZIP code or ZIP+4." value={contact.zip} onChange={event=>setContact({...contact,zip:event.target.value})}/></label>
    {props.disclosure&&(props.consentRequired?<label className="survey-consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} required/><span>{props.disclosure}</span></label>:<p className="survey-disclosure">{props.disclosure}</p>)}
    {props.message&&<p className="survey-error" role="alert">{props.message}</p>}
    <div className="survey-actions">{props.privacyUrl&&<a href={props.privacyUrl}>Privacy</a>}<button type="submit" className="survey-primary" disabled={props.busy||(props.consentRequired&&!consent)}>{props.busy?'Sending…':label}</button></div>
   </form>:<div className="survey-actions"><button type="button" className="survey-primary" onClick={convert}>{label}</button></div>}
  </>;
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
   </>:props.success?<div className="survey-result" role="status"><span className="result-mark">✓</span><p className="survey-overline">REQUEST RECEIVED</p><h1>Thank you.</h1><p>Your request has been received. The service team will follow up with you.</p><button type="button" className="survey-primary" onClick={restart}>Start again</button></div>:funnel&&service&&showConversion?conversion(funnel,service):step&&funnel?<>
    {step.imageUrl&&<div className="survey-step-image"><img src={step.imageUrl} alt=""/></div>}
    <div className="survey-question"><p className="survey-overline">{service?.label.toUpperCase()}</p><h1>{step.title}</h1>{step.description&&<p>{step.description}</p>}</div>
    {fieldControl(step)}
    {props.message&&<p className="survey-error" role="alert">{props.message}</p>}
    <div className="survey-actions"><button type="button" className="survey-primary" disabled={props.busy||!canContinue} onClick={advance}>Continue →</button></div>
   </>:<div className="survey-empty">This service is not ready yet.</div>}
  </section>
  <footer className="survey-footer">{props.brand}</footer>
 </main>;
}
