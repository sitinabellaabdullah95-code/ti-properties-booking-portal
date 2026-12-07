'use client';

import {useCallback,useEffect,useMemo,useState} from 'react';
import {useLanguage} from '../../../components/Language';
import {publicDb} from '../../../lib/supabase';
import DigitalEditor from './DigitalEditor';

type QuotationRecord={id:string;ref:string;title:string;customer:string;event_date:string;event_type:string;status:string;revision:number;updated_at:string;pdf_ready:boolean};
const statusMs:Record<string,string>={draft:'Draf',pending:'Menunggu semakan',returned:'Perlu pindaan',approved:'Diluluskan'};
const dateLabel=(value:string)=>{if(!value)return '';const date=new Date(value+'T12:00:00');return Number.isNaN(+date)?value:new Intl.DateTimeFormat('ms-MY',{day:'numeric',month:'short',year:'numeric'}).format(date);};

export default function QuotationWorkspace(){
 const {language}=useLanguage(),en=language==='en';
 const [records,setRecords]=useState<QuotationRecord[]>([]),[search,setSearch]=useState(''),[loading,setLoading]=useState(true),[error,setError]=useState(''),[active,setActive]=useState('');
 const load=useCallback(async()=>{
  setLoading(true);setError('');
  try{
   const {data:{session}}=await publicDb().auth.getSession();
   if(!session){location.assign('/admin/login?next=quotation-digital');return;}
   const response=await fetch('/api/admin/digital/quotation-records',{headers:{authorization:'Bearer '+session.access_token},cache:'no-store'}),result=await response.json();
   if(!response.ok)throw Error(result.error||'Senarai Quotation belum dapat dibuka.');
   setRecords(result.records||[]);
  }catch(e){setError((e as Error).message||'Senarai Quotation belum dapat dibuka.');}
  finally{setLoading(false);}
 },[]);
 useEffect(()=>{const id=new URLSearchParams(location.search).get('quotation');if(id&&/^[a-f0-9-]{36}$/.test(id))setActive(id);void load();},[load]);
 const filtered=useMemo(()=>{const term=search.trim().toLowerCase();if(!term)return records;return records.filter(r=>[r.ref,r.title,r.customer,r.event_type,r.event_date].join(' ').toLowerCase().includes(term));},[records,search]);
 function open(id:string){setActive(id);history.replaceState(history.state,'','/admin/quotation-digital'+(id==='new'?'?new=1':'?quotation='+encodeURIComponent(id)));}
 function back(){if(!window.confirm(en?'Return to quotation records? Save your changes first.':'Kembali ke senarai Quotation? Simpan pindaan dahulu.'))return;setActive('');history.replaceState(history.state,'','/admin/quotation-digital');void load();}
 const buttonStyle={border:'1px solid #cbdad9',borderRadius:7,padding:'10px 14px',background:'#f5f9f8',color:'#164b49',fontWeight:700,cursor:'pointer' as const};
 const primaryStyle={...buttonStyle,background:'#164e4b',color:'#fff'};
 if(active)return <main className="qw"><div className="qw-editorbar"><button type="button" style={buttonStyle} onClick={back}>← {en?'Quotation records':'Folder Quotation'}</button><span>{active==='new'?(en?'New quotation':'Quotation baharu'):(en?'Quotation record':'Rekod Quotation')}</span></div><DigitalEditor documentType="quotation" embedded initialQuotationId={active==='new'?'':active}/><style>{workspaceCss}</style></main>;
 return <main className="qw">
  <header className="qw-heading"><div><small>KUALA TERENGGANU DRAWBRIDGE</small><h1>{en?'Quotation':'Quotation'}</h1><p>{en?'Find and open a quotation by reference, customer or event.':'Cari dan buka Quotation melalui nombor rujukan, pelanggan atau acara.'}</p></div><button type="button" style={primaryStyle} onClick={()=>open('new')}>＋ {en?'New quotation':'Quotation baharu'}</button></header>
  <section className="qw-panel"><div className="qw-listhead"><div><h2>{en?'Quotation records':'Folder Quotation'}</h2><p>{loading?(en?'Loading records…':'Memuatkan rekod…'):`${filtered.length} ${en?'records':'rekod'}`}</p></div><button type="button" style={buttonStyle} disabled={loading} onClick={()=>void load()}>{en?'Refresh':'Muat semula'}</button></div>
   <label className="qw-search"><span>{en?'Search records':'Cari rekod'}</span><input value={search} onChange={e=>setSearch(e.target.value)} placeholder={en?'Reference, customer, event…':'Rujukan, pelanggan, acara…'}/></label>
   {error&&<p className="qw-error" role="alert">{error}</p>}
   {!loading&&!error&&!filtered.length&&<div className="qw-empty"><h3>{search?(en?'No matching records':'Tiada rekod sepadan'):(en?'No quotations yet':'Belum ada rekod Quotation')}</h3><p>{en?'Try another search, or start a new quotation.':'Cuba kata carian lain atau mulakan Quotation baharu.'}</p></div>}
   <div className="qw-records">{filtered.map(record=><button type="button" className="qw-record" key={record.id} onClick={()=>open(record.id)}><span className="qw-date">{dateLabel(record.event_date)}</span><span className="qw-record-main"><strong>{record.ref||'No rujukan'}</strong><span>{record.title||record.event_type}</span><small>{record.customer} · {record.event_type} · {en?'v':'v'}{record.revision}</small></span><span className={'qw-status qw-'+record.status}>{en?({draft:'Draft',pending:'Awaiting review',returned:'Changes needed',approved:'Approved'} as Record<string,string>)[record.status]||record.status:(statusMs[record.status]||record.status)}</span><span className="qw-open">{en?'Open →':'Buka →'}</span></button>)}</div>
   {records.length>=500&&<p className="qw-footnote">{en?'Showing the 500 most recently updated quotations. Use search to find a record.':'Memaparkan 500 Quotation yang terakhir dikemas kini. Gunakan carian untuk mencari rekod.'}</p>}
  </section><style>{workspaceCss}</style>
 </main>;
}

const workspaceCss=`.qw{max-width:1500px;margin:auto;padding:22px;color:#173b40}.qw-heading{display:flex;align-items:center;justify-content:space-between;gap:18px;margin:0 0 18px}.qw-heading small{letter-spacing:.12em;color:#71817f}.qw-heading h1{font-size:28px;margin:5px 0}.qw-heading p,.qw-listhead p{margin:0;color:#637779}.qw-panel{background:#fff;border:1px solid #d8e3e2;border-radius:10px;padding:18px}.qw-listhead{display:flex;align-items:center;justify-content:space-between;gap:16px}.qw-listhead h2{font-size:20px;margin:0 0 5px}.qw-search{display:grid;gap:6px;margin:18px 0;font-size:13px;font-weight:700}.qw-search input{box-sizing:border-box;width:100%;padding:12px;border:1px solid #cbd8da;border-radius:6px;font:inherit;font-weight:400}.qw-records{display:grid;gap:8px}.qw-record{display:grid;grid-template-columns:115px minmax(0,1fr) 150px 65px;align-items:center;gap:14px;width:100%;padding:13px 14px;text-align:left;color:#173b40;background:#fff;border:1px solid #d8e3e2;border-radius:8px;cursor:pointer}.qw-record:hover{background:#f6faf8;border-color:#8db7a8}.qw-date{color:#65777a;font-size:13px}.qw-record-main{display:grid;gap:3px;min-width:0}.qw-record-main strong,.qw-record-main span,.qw-record-main small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.qw-record-main strong{font-size:15px}.qw-record-main span{font-weight:600}.qw-record-main small{color:#65777a}.qw-status{justify-self:start;border-radius:20px;padding:5px 9px;font-size:12px;font-weight:700;background:#edf2f1;color:#526465}.qw-approved{background:#e4f2e9;color:#246641}.qw-pending{background:#fff4d7;color:#805c0b}.qw-returned{background:#fff0ec;color:#98442e}.qw-open{color:#176259;font-weight:700;font-size:13px;text-align:right}.qw-empty{padding:38px 12px;text-align:center;color:#617476}.qw-empty h3{margin:0 0 8px}.qw-error{padding:12px;border-radius:6px;background:#fff0ef;color:#8b2f2a}.qw-footnote{font-size:12px;color:#71817f}.qw-editorbar{display:flex;align-items:center;gap:12px;margin-bottom:12px;color:#62777b;font-size:14px;font-weight:700}@media(max-width:750px){.qw{padding:12px}.qw-heading{align-items:flex-start;flex-direction:column}.qw-record{grid-template-columns:1fr auto;gap:8px}.qw-date{grid-column:1/-1}.qw-record-main{grid-column:1/-1}.qw-status{grid-column:1}.qw-open{grid-column:2;grid-row:3}}`;
