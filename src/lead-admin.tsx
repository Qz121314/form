import {useEffect,useRef,useState} from 'react';
import {losAngelesToday} from './los-angeles-time';

type Count={id:number;username:string;active:number;deleted_at:string|null;count:number};
type Report={day:string;counts:Count[]};
type Props={api:(path:string,body?:unknown)=>Promise<any>};
function previousDay(day:string){const date=new Date(`${day}T00:00:00Z`);date.setUTCDate(date.getUTCDate()-1);return date.toISOString().slice(0,10);}

export function LeadAdmin({api}:Props){
 const [day,setDay]=useState(losAngelesToday),[report,setReport]=useState<Report|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState('');const request=useRef(0);
 async function load(date:string){if(!date)return;const sequence=++request.current;setDay(date);setLoading(true);setError('');try{const result=await api('/admin/lead-report',{day:date,summaryOnly:true});if(sequence===request.current)setReport(result as Report);}catch{if(sequence===request.current)setError('统计加载失败，请重试。');}finally{if(sequence===request.current)setLoading(false);}}
 useEffect(()=>{void load(losAngelesToday());return()=>{request.current++}},[]);
 const today=losAngelesToday(),yesterday=previousDay(today),total=report?.counts.reduce((sum,item)=>sum+item.count,0)||0;
 return <div className="lead-dashboard">
  <div className="lead-dashboard-toolbar"><span>统计日期</span><div className="lead-day-shortcuts"><button type="button" className={day===today?'active':''} disabled={loading} onClick={()=>void load(today)}>今天</button><button type="button" className={day===yesterday?'active':''} disabled={loading} onClick={()=>void load(yesterday)}>昨天</button></div><label><span className="sr-only">选择统计日期</span><input type="date" value={day} disabled={loading} onChange={event=>{if(event.target.value)void load(event.target.value)}}/></label><button type="button" className="secondary" disabled={loading||!day} onClick={()=>void load(day)}>刷新</button></div>
  {error&&<p className="error" role="alert">{error}</p>}
  {report&&<><div className="lead-summary"><div><span>当日分配总数</span><strong>{total}</strong></div><div><span>统计日期</span><strong className="lead-summary-date">{report.day}</strong></div></div>
   <section className="lead-distribution"><div className="lead-distribution-heading"><h2>客服接收分布</h2><span>{report.counts.length} 位客服</span></div>{report.counts.length?<div>{report.counts.map(item=>{const percent=total?Math.round(item.count/total*1000)/10:0;return <div className="lead-agent" key={item.id}><div className="lead-agent-avatar" aria-hidden="true">{item.username.slice(0,1).toUpperCase()}</div><div className="lead-agent-info"><strong>{item.username}</strong>{item.deleted_at?<span>已删除</span>:!item.active?<span>已暂停</span>:null}<div className="lead-agent-track" aria-hidden="true"><i style={{width:`${percent}%`}}/></div></div><div className="lead-agent-count"><strong>{item.count}</strong><span>{percent}%</span></div></div>})}</div>:<p className="empty-hint">暂无客服账号</p>}</section>
   <p className="lead-dashboard-note">按洛杉矶当地日期及线索分配时间统计，包含历史测试线索。</p></>}{!report&&loading&&<p className="empty-hint">正在加载…</p>}
 </div>;
}
