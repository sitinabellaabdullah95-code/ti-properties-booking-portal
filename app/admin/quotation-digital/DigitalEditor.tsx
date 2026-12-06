'use client';

import Link from 'next/link';
import {useEffect,useRef,useState} from 'react';
import AdminShell from '../../../components/AdminShell';
import {publicDb} from '../../../lib/supabase';
import {useLanguage} from '../../../components/Language';
import SourceFile from './source-file';
import StaffSignatures from './staff-signatures';

export default function DigitalEditor({documentType='quotation',embedded=false,initialQuotationId=''}:{documentType?:'quotation'|'confirmation';embedded?:boolean;initialQuotationId?:string}){
 const {language}=useLanguage(),tx=(a:string,b:string)=>language==='en'?b:a;
 const isConfirmation=documentType==='confirmation';
 const frame=useRef<HTMLIFrameElement>(null);
 const autoGeneratingPdf=useRef(false);
 const autoPdfTarget=useRef('');
 const autoPdfRequested=useRef(new Set<string>());
 const editorBridgeReady=useRef(false);
 const queuedApprovedPdf=useRef('');
 const pendingCustomerEmail=useRef('');
 const confirmationPackageDefaultsApplied=useRef(false);
 const [ready,setReady]=useState(false),[editorHtml,setEditorHtml]=useState(''),[editorFrameReady,setEditorFrameReady]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[sending,setSending]=useState(false),[quotationId,setQuotationId]=useState(''),[editorModeReady,setEditorModeReady]=useState(false),[confirmationFormats,setConfirmationFormats]=useState<Array<{value:string;label:string}>>([]),[selectedFormat,setSelectedFormat]=useState(''),[approvedQuotation,setApprovedQuotation]=useState<any>(null),[quotationRecord,setQuotationRecord]=useState<any>(null),[userRole,setUserRole]=useState(''),[reviewComment,setReviewComment]=useState(''),[reviewBusy,setReviewBusy]=useState(false);
 async function resend(){if(sending)return;setSending(true);setNotice('Menghantar notifikasi…');try{const id=embedded?initialQuotationId:(initialQuotationId||new URLSearchParams(location.search).get('quotation'));const r=await fetch('/api/admin/digital/quotations/'+encodeURIComponent(id||'')+'/notify',{method:'POST'});const d=await r.json();setNotice(d.message||d.error||'Sila semak sejarah.');}catch{setNotice('Keputusan penghantaran belum diketahui. Semak sejarah sebelum cuba lagi.');}finally{setSending(false);}}
 async function refreshApprovedQuote(id:string){try{const{data:{session}}=await publicDb().auth.getSession();if(!session)return null;const r=await fetch('/api/admin/digital/quotations/'+encodeURIComponent(id)+'?documentType=quotation',{headers:{authorization:'Bearer '+session.access_token},cache:'no-store'});if(!r.ok)return null;const row=await r.json();setQuotationRecord(row);setApprovedQuotation(row.status==='approved'?row:null);return row;}catch{return null;}}
 async function saveApprovedPdf(id:string,pdf:Blob){const{data:{session}}=await publicDb().auth.getSession();if(!session)throw Error('Sila log masuk semula untuk simpan PDF.');const headers={authorization:'Bearer '+session.access_token};const current=await fetch('/api/admin/digital/quotations/'+encodeURIComponent(id)+'?documentType=quotation',{headers,cache:'no-store'});if(!current.ok)throw Error((await current.json()).error||'Rekod quotation tidak dapat dibaca.');const row=await current.json();if(row.status!=='approved'||row.revision!==row.approved_revision)throw Error('PDF hanya boleh disimpan untuk versi yang telah diluluskan.');const response=await fetch('/api/admin/digital/quotations/'+encodeURIComponent(id)+'/pdf?documentType=quotation&revision='+encodeURIComponent(row.revision),{method:'POST',headers:{...headers,'content-type':'application/pdf'},body:pdf});const result=await response.json();if(!response.ok)throw Error(result.error||'PDF tidak dapat disimpan.');await refreshApprovedQuote(id);setNotice('PDF Quotation yang diluluskan berjaya dijana dan disimpan.');}
 function requestApprovedPdf(id:string){if(autoPdfRequested.current.has(id))return;const content=frame.current?.contentWindow;if(!content||!editorBridgeReady.current){queuedApprovedPdf.current=id;setNotice('Kelulusan disimpan. Menunggu editor sedia untuk menjana PDF…');return;}autoPdfRequested.current.add(id);autoPdfTarget.current=id;let attempt=0;const generate=()=>{attempt++;autoGeneratingPdf.current=true;content.postMessage({type:'tip-digital-generate-pdf',quotation:id},'*');window.setTimeout(()=>{void refreshApprovedQuote(id).then(row=>{if(row?.pdf_ready){autoGeneratingPdf.current=false;autoPdfRequested.current.delete(id);setNotice('PDF Quotation yang diluluskan berjaya dijana dan disimpan.');return;}if(attempt<3){generate();return;}autoGeneratingPdf.current=false;autoPdfRequested.current.delete(id);setNotice('Kelulusan sudah direkodkan, tetapi PDF belum berjaya disimpan selepas beberapa cubaan. Sila buka Quotation Digital sekali lagi untuk jana semula.');});},8000);};generate();}
 useEffect(()=>{if(!quotationId){setApprovedQuotation(null);setQuotationRecord(null);return;}let alive=true;const refresh=async()=>{try{const{data:{session}}=await publicDb().auth.getSession();if(!session)return;const r=await fetch('/api/admin/digital/quotations/'+encodeURIComponent(quotationId)+'?documentType='+encodeURIComponent(documentType),{headers:{authorization:'Bearer '+session.access_token},cache:'no-store'});if(!r.ok)return;const row=await r.json();if(alive){setQuotationRecord(row);setApprovedQuotation(!isConfirmation&&row.status==='approved'?row:null);}}catch{if(alive){setApprovedQuotation(null);setQuotationRecord(null);}}};void refresh();const timer=setInterval(refresh,10000);return()=>{alive=false;clearInterval(timer);};},[documentType,isConfirmation,quotationId]);
 useEffect(()=>{if(isConfirmation||!['owner','director'].includes(userRole)||quotationRecord?.status!=='approved'||quotationRecord.pdf_ready||!ready||!editorFrameReady)return;setNotice('PDF Quotation yang diluluskan sedang disediakan untuk e-mel pelanggan…');requestApprovedPdf(quotationRecord.id);},[editorFrameReady,isConfirmation,quotationRecord,ready,userRole]);
 async function emailApprovedCustomer(){if(sending)return;const id=quotationId,quote=approvedQuotation?.id===id?approvedQuotation:null;if(!id){setNotice('Pilih Quotation yang telah diluluskan dahulu.');return;}if(!quote){pendingCustomerEmail.current=id;setNotice('Menyediakan Quotation diluluskan untuk e-mel…');return;}if(!quote.payload?.values?.email){setNotice('Isi alamat e-mel pelanggan dalam Quotation dahulu.');return;}if(!quote.pdf_ready){pendingCustomerEmail.current=id;setNotice('PDF Quotation sedang disediakan. E-mel akan dihantar automatik selepas siap…');requestApprovedPdf(id);return;}pendingCustomerEmail.current='';setSending(true);setNotice('Menghantar Quotation diluluskan kepada pelanggan…');try{const{data:{session}}=await publicDb().auth.getSession();if(!session)throw Error('Sila log masuk semula.');const r=await fetch('/api/admin/digital/quotations/'+encodeURIComponent(quote.id)+'/email-customer?documentType=quotation',{method:'POST',headers:{authorization:'Bearer '+session.access_token}}),d=await r.json();if(!r.ok)throw Error(d.error||'E-mel belum dapat dihantar.');setNotice(d.message||'Sila semak status penghantaran.');}catch(e){setNotice((e as Error).message||'E-mel belum dapat dihantar.');}finally{setSending(false);}}
 useEffect(()=>{if(!sending&&pendingCustomerEmail.current&&approvedQuotation?.id===pendingCustomerEmail.current&&approvedQuotation.pdf_ready)void emailApprovedCustomer();},[approvedQuotation,sending]);
 async function reviewQuotation(action:'approve'|'return'){if(reviewBusy||!quotationRecord)return;if(action==='return'&&!reviewComment.trim()){setNotice('Masukkan komen sebelum memulangkan dokumen untuk pindaan.');return;}setReviewBusy(true);const documentName=isConfirmation?'Confirmation':'Quotation';setNotice(action==='approve'?'Meluluskan '+documentName+'…':'Memulangkan '+documentName+' untuk pindaan…');try{const{data:{session}}=await publicDb().auth.getSession();if(!session)throw Error('Sila log masuk semula.');const r=await fetch('/api/admin/digital/quotations/'+encodeURIComponent(quotationRecord.id)+'/'+action+'?documentType='+encodeURIComponent(documentType),{method:'POST',headers:{authorization:'Bearer '+session.access_token,'content-type':'application/json'},body:JSON.stringify({revision:quotationRecord.revision,comment:reviewComment})}),updated=await r.json();if(!r.ok)throw Error(updated.error||'Keputusan semakan belum dapat disimpan.');setQuotationRecord(updated);setApprovedQuotation(!isConfirmation&&updated.status==='approved'?updated:null);setReviewComment('');if(action==='approve'&&!isConfirmation){setNotice('Quotation diluluskan. PDF sedang dijana untuk dilampirkan pada e-mel pelanggan…');requestApprovedPdf(updated.id);}else setNotice(documentName+(action==='approve'?' diluluskan.':' dipulangkan untuk pindaan.'));}catch(e){setNotice((e as Error).message||'Keputusan semakan belum dapat disimpan.');}finally{setReviewBusy(false);}}
 function setEditorType(attempt=0){
  const doc=frame.current?.contentDocument;
  if(!isConfirmation){const confirmationTab=doc?.querySelector<HTMLButtonElement>('#confirmationTab');if(confirmationTab)confirmationTab.hidden=true;const confirmationOption=doc?.querySelector<HTMLOptionElement>('#documentType option[value="confirmation"]');if(confirmationOption){confirmationOption.hidden=true;confirmationOption.disabled=true;}}
  if(isConfirmation&&doc?.body){const walker=doc.createTreeWalker(doc.body,4);while(walker.nextNode()){const node=walker.currentNode;if(node.nodeValue?.includes('QUOTATION DIGITAL'))node.nodeValue=node.nodeValue.replace('QUOTATION DIGITAL','CONFIRMATION');}}
  if(embedded&&isConfirmation)doc?.querySelectorAll('#homeTab,#editorTab,#confirmationTab,#folderTab').forEach(tab=>(tab as HTMLButtonElement).hidden=true);
  const hasExistingRecord=embedded?!!initialQuotationId:!!(initialQuotationId||new URLSearchParams(location.search).has('quotation'));
  const selector=doc?.querySelector<HTMLSelectElement>('#documentType');
  if(!selector){
   const tab=hasExistingRecord?null:doc?.querySelector<HTMLButtonElement>(isConfirmation?'#confirmationTab':'#editorTab');
   if(tab&&!tab.dataset.parentEditorReady){tab.dataset.parentEditorReady='true';tab.addEventListener('click',()=>window.setTimeout(()=>setEditorType(0),0),{once:true});}
   if(!hasExistingRecord)setEditorModeReady(true);
   if(attempt<40)window.setTimeout(()=>setEditorType(attempt+1),100);
   return false;
  }
  // Switching the initial document type can raise a confirmation prompt when
  // the embedded editor still has a local draft. Retrying the change every
  // 200ms caused the same prompt to reopen repeatedly. Request the switch once
  // and let the editor's change handler finish it.
  if(!hasExistingRecord&&selector.value!==documentType){selector.value=documentType;selector.dispatchEvent(new Event('change',{bubbles:true}));}
  if(!hasExistingRecord)selector.disabled=true;
  if(isConfirmation){
   const packageChecks=doc?.querySelectorAll<HTMLInputElement>('#packageOptions [data-package-group]');if(!hasExistingRecord&&!confirmationPackageDefaultsApplied.current&&packageChecks?.length){packageChecks.forEach(input=>{if(input.checked){input.checked=false;input.dispatchEvent(new Event('change',{bubbles:true}));}});confirmationPackageDefaultsApplied.current=true;}
   const template=doc?.querySelector<HTMLSelectElement>('#template');
   if(template){const options=Array.from(template.options).filter(option=>!option.disabled&&option.value&&option.textContent?.trim());setConfirmationFormats(options.map(option=>({value:option.value,label:option.textContent!.trim()})));setSelectedFormat(template.value);template.addEventListener('change',()=>setSelectedFormat(template.value));if(!hasExistingRecord){const label=template.closest('label');if(label)label.hidden=true;}}
  }
  setEditorModeReady(true);
  return true;
 }
 function chooseConfirmationFormat(value:string){const template=frame.current?.contentDocument?.querySelector<HTMLSelectElement>('#template');if(!template)return;template.value=value;template.dispatchEvent(new Event('change',{bubbles:true}));setSelectedFormat(value);}
 useEffect(()=>{
  const initial=embedded?initialQuotationId:(initialQuotationId||new URLSearchParams(location.search).get('quotation')||'');
  if(/^[a-f0-9-]{36}$/.test(initial))setQuotationId(initial);
  const onMessage=(e:MessageEvent)=>{
   if(e.source===frame.current?.contentWindow&&e.data?.type==='tip-digital-editor-ready'){editorBridgeReady.current=true;setEditorFrameReady(true);const queued=queuedApprovedPdf.current;if(queued){queuedApprovedPdf.current='';requestApprovedPdf(queued);}return;}
   if(e.origin===location.origin&&e.source===frame.current?.contentWindow&&e.data?.type==='tip-digital-email-customer'){void emailApprovedCustomer();return;}
   if(e.source===frame.current?.contentWindow&&e.data?.type==='tip-digital-pdf-error'){setNotice('PDF automatik belum berjaya dijana: '+String(e.data.message||'Sila cuba semula.'));return;}
   if(e.origin===location.origin&&e.source===frame.current?.contentWindow&&e.data?.type==='tip-digital-navigation'){
    const id=e.data.quotation;
    if(id===null||typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id)){history.replaceState(history.state,'','/admin/'+(isConfirmation?'confirmation':'quotation')+'-digital'+(id?'?quotation='+encodeURIComponent(id):''));setQuotationId(id||'');}
    return;
   }
   if(e.source!==frame.current?.contentWindow||e.data?.type!=='tip-digital-download'||!(e.data.data instanceof Blob)||e.data.data.size>15000000)return;
   if(autoGeneratingPdf.current&&/\.pdf$/i.test(String(e.data.name||''))){const id=autoPdfTarget.current||pendingCustomerEmail.current||quotationId;autoGeneratingPdf.current=false;if(id)void saveApprovedPdf(id,e.data.data).catch(error=>setNotice('PDF automatik belum berjaya disimpan: '+((error as Error).message||'Sila cuba semula.')));return;}const url=URL.createObjectURL(e.data.data),a=document.createElement('a');a.href=url;a.download=String(e.data.name||'document').replace(/[\\/:*?"<>|]/g,'-');a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
  };
  window.addEventListener('message',onMessage);return()=>window.removeEventListener('message',onMessage);
 },[isConfirmation]);
 useEffect(()=>{
  let alive=true,checkedEventReturn=false,editorLoaded=false;
  async function connect(){try{
   const {data:{session}}=await publicDb().auth.getSession();
   if(!session){location.assign('/admin/login?next='+(isConfirmation?'confirmation-digital':'quotation-digital'));return;}
   const r=await fetch('/api/admin/digital/session',{method:'POST',headers:{authorization:'Bearer '+session.access_token},cache:'no-store'});
   if(!r.ok)throw Error((await r.json()).error||'Akses tidak tersedia.');const identity=await r.json();if(alive)setUserRole(identity.role||'');
   if(!checkedEventReturn){checkedEventReturn=true;try{const raw=localStorage.getItem('tip-event-order-return');if(raw){const target=JSON.parse(raw);localStorage.removeItem('tip-event-order-return');if(target.email===session.user.email?.toLowerCase()&&Date.now()-target.at<3600000&&Date.now()>=target.at&&(!target.id||/^[a-f0-9-]{36}$/.test(target.id))){location.replace('/admin/event-orders'+(target.id?'?order='+encodeURIComponent(target.id):''));return;}}}catch{}}
   if(!editorLoaded){const id=embedded?initialQuotationId:(initialQuotationId||new URLSearchParams(location.search).get('quotation')),query=new URLSearchParams();if(id)query.set('quotation',id);query.set('type',documentType);const editor=await fetch('/api/admin/digital/editor?'+query.toString(),{headers:{authorization:'Bearer '+session.access_token},cache:'no-store'});if(!editor.ok)throw Error('Editor belum dapat dimuatkan.');const html=await editor.text();if(alive){setEditorHtml(html);editorLoaded=true;}}
   if(alive){setReady(true);setError('');}
  }catch(e){if(alive)setError((e as Error).message);}}
  void connect();const timer=setInterval(connect,60000);
  const {data:{subscription}}=publicDb().auth.onAuthStateChange((_event,session)=>{if(!session){setReady(false);void fetch('/api/admin/digital/session',{method:'DELETE',keepalive:true});location.assign('/admin/login');}});
  return()=>{alive=false;clearInterval(timer);subscription.unsubscribe();};
 },[documentType,isConfirmation,initialQuotationId]);
 const page=<main style={{padding:embedded?'0':'18px',maxWidth:'none'}}>
  {!embedded&&<h1 style={{fontSize:24,margin:'0 0 12px'}}>{isConfirmation?'Confirmation':'Quotation'}</h1>}
  {!embedded&&<nav aria-label="Dokumen digital" style={{display:'flex',gap:18,borderBottom:'1px solid #dce3ec',paddingBottom:10,marginBottom:12}}><Link aria-current={!isConfirmation?'page':undefined} href="/admin/quotation-digital">Quotation</Link><Link href="/admin/event-orders">Event Order / Internal</Link></nav>}
  {isConfirmation&&<section aria-label="Format Confirmation" style={{display:'grid',gridTemplateColumns:'minmax(220px,360px) 1fr',alignItems:'end',gap:'8px 16px',padding:'14px 16px',margin:'0 0 12px',border:'1px solid #cbd8d4',borderRadius:8,background:'#f7faf9'}}><label style={{display:'grid',gap:6,fontWeight:600}}>Pilih format Confirmation<select value={selectedFormat} onChange={e=>chooseConfirmationFormat(e.target.value)} disabled={!editorModeReady||!confirmationFormats.length} style={{padding:10,border:'1px solid #cbd8d4',borderRadius:6,background:'#fff'}}><option value="">Pilih jenis majlis…</option>{confirmationFormats.map(format=><option key={format.value} value={format.value}>{format.label}</option>)}</select></label><p style={{margin:0,color:'#51676a',fontSize:14}}>Butiran majlis, kadar, menu dan pakej boleh diedit. Menu boleh terus ditampal; billing tambahan boleh ditambah bila perlu.</p></section>}
  {!embedded&&<p><Link href="/admin/dokumen-pelanggan">{tx('Dokumen pelanggan — Confirmation bertandatangan, e-Invois & bayaran','Customer documents — signed Confirmation, e-Invoice & payment')}</Link></p>}
  {ready&&quotationId&&<SourceFile quotation={quotationId}/>}
  {ready&&quotationId&&<StaffSignatures/>}
  {ready&&quotationRecord?.status==='pending'&&userRole==='director'&&<section aria-label="Semakan Puan Hana" style={{padding:'16px',margin:'0 0 14px',border:'1px solid #cbd8d4',borderRadius:8,background:'#f7faf9'}}><h2 style={{fontSize:18,margin:'0 0 8px',color:'#164e4b'}}>Semakan Puan Hana</h2><label htmlFor="digital-review-comment" style={{display:'block',fontWeight:600,marginBottom:6}}>Komen semakan / pindaan</label><textarea id="digital-review-comment" value={reviewComment} onChange={e=>setReviewComment(e.target.value)} placeholder="Masukkan komen jika perlu pulangkan dokumen untuk pindaan" rows={3} style={{boxSizing:'border-box',width:'100%',padding:10,border:'1px solid #cbd8d4',borderRadius:6,marginBottom:10,font:'inherit'}}/><div style={{display:'flex',gap:10,flexWrap:'wrap'}}><button type="button" disabled={reviewBusy} onClick={()=>void reviewQuotation('approve')} style={{padding:'10px 14px',border:0,borderRadius:6,background:'#164e4b',color:'#fff',fontWeight:700,cursor:reviewBusy?'wait':'pointer'}}>{reviewBusy?'Menyimpan…':'Approve '+(isConfirmation?'Confirmation':'Quotation')}</button><button type="button" disabled={reviewBusy||!reviewComment.trim()} onClick={()=>void reviewQuotation('return')} style={{padding:'10px 14px',border:'1px solid #164e4b',borderRadius:6,background:'#fff',color:'#164e4b',fontWeight:700,cursor:reviewBusy?'wait':'pointer'}}>Return for amendment</button></div></section>}
  {!isConfirmation&&approvedQuotation?.status==='approved'&&<section aria-label="E-mel Quotation diluluskan" style={{display:'flex',alignItems:'center',gap:12,flexWrap:'wrap',padding:'12px 14px',margin:'0 0 12px',border:'1px solid #cbd8d4',borderRadius:8,background:'#f7faf9'}}><button type="button" disabled={sending||!approvedQuotation.payload?.values?.email} onClick={emailApprovedCustomer} style={{padding:'10px 14px',border:0,borderRadius:6,background:'#164e4b',color:'#fff',fontWeight:700,cursor:'pointer'}}>{approvedQuotation.history?.some((item:any)=>item.action==='customer_email_accepted')?'Hantar semula e-mel kepada pelanggan':'E-mel Quotation kepada pelanggan'}</button><span style={{color:'#51676a',fontSize:13}}>{!approvedQuotation.payload?.values?.email?'Isi alamat e-mel pelanggan dalam Quotation.':!approvedQuotation.pdf_ready?'PDF akan dijana automatik; e-mel dihantar selepas siap.':'Quotation PDF yang telah diluluskan akan dihantar kepada pelanggan.'}</span></section>}
  {ready&&quotationId&&<button disabled={sending} onClick={resend}>Hantar semula e-mel kelulusan</button>}
  {notice&&<p role="status">{notice}</p>}{error&&<p role="alert" className="error">{error}</p>}
  {!ready&&!error&&<p role="status">{tx('Menyambungkan sesi admin…','Connecting admin session…')}</p>}
  {ready&&<iframe ref={frame} title={isConfirmation?'Confirmation Digital Drawbridge':'Quotation Digital Drawbridge'} srcDoc={editorHtml} onLoad={()=>{setEditorType();}} style={{width:'100%',height:'calc(100vh - 220px)',minHeight:650,border:'1px solid #dce3ec',borderRadius:8,background:'white',visibility:'visible'}}/>}
 </main>;
 return embedded?page:<AdminShell title={isConfirmation?'Confirmation':'Quotation'}>{page}</AdminShell>;
}
