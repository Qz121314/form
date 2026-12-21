const zone='America/Los_Angeles';
const formatter=new Intl.DateTimeFormat('en-US',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function parts(date:Date):Record<string,number>{return Object.fromEntries(formatter.formatToParts(date).filter(part=>part.type!=='literal').map(part=>[part.type,Number(part.value)]));}
export function losAngelesToday(now=new Date()):string{const p=parts(now);return `${p.year}-${String(p.month).padStart(2,'0')}-${String(p.day).padStart(2,'0')}`;}
function midnight(year:number,month:number,day:number):Date{
 const target=Date.UTC(year,month-1,day);let time=target;
 for(let i=0;i<3;i++){const p=parts(new Date(time)),observed=Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second);time+=target-observed;}
 return new Date(time);
}
export function losAngelesDayRange(value:string):{start:string;end:string}|null{
 const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value);if(!match)return null;
 const year=Number(match[1]),month=Number(match[2]),day=Number(match[3]);if(year<1970||year>2100)return null;
 const civil=new Date(Date.UTC(year,month-1,day));if(civil.getUTCFullYear()!==year||civil.getUTCMonth()!==month-1||civil.getUTCDate()!==day)return null;
 const next=new Date(Date.UTC(year,month-1,day+1));
 return {start:midnight(year,month,day).toISOString(),end:midnight(next.getUTCFullYear(),next.getUTCMonth()+1,next.getUTCDate()).toISOString()};
}
