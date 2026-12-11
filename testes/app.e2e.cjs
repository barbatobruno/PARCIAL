/* Testa o index.html de verdade (Firebase compat + emulador) com as regras novas.
   Fase 1: dados no formato antigo + migrarParaRegras() com regras abertas.
   Fase 2: regras novas; cadastros, gestão, sincronia e exclusões. */
const { chromium } = require('playwright');
const fs = require('fs');
const P='demo-parcial', FS='http://127.0.0.1:8080', AU='http://127.0.0.1:9099';
const RULES=fs.readFileSync(require('path').join(__dirname,'..','firestore.rules'),'utf8');
const OPEN=`rules_version='2';service cloud.firestore{match /databases/{d}/documents{match /{p=**}{allow read,write:if true;}}}`;
let html=fs.readFileSync(require('path').join(__dirname,'..','index.html'),'utf8')
  .replace("projectId:'parcial-cdb0e'","projectId:'"+P+"'")
  .replace("fdb=firebase.firestore(); fauth=firebase.auth();",
   "fdb=firebase.firestore(); fauth=firebase.auth(); fdb.useEmulator('127.0.0.1',8080); fauth.useEmulator('"+AU+"',{disableWarnings:true});");
const NM=require('path').join(__dirname,'node_modules','firebase')+'/';
async function setRules(c){ const r=await fetch(`${FS}/emulator/v1/projects/${P}:securityRules`,{method:'PUT',body:JSON.stringify({rules:{files:[{content:c}]}})}); if(!r.ok)throw new Error('rules '+await r.text()); }
async function signUp(email,pw){ const r=await (await fetch(`${AU}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=x`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password:pw,returnSecureToken:true})})).json(); return r.localId; }
async function adminSet(id,fields){ // escreve com bypass de regras
  const conv=v=>v===null?{nullValue:null}:typeof v==='boolean'?{booleanValue:v}:{stringValue:String(v)};
  const body={fields:Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,conv(v)]))};
  const r=await fetch(`${FS}/v1/projects/${P}/databases/(default)/documents/${id}`,{method:'PATCH',headers:{'content-type':'application/json',Authorization:'Bearer owner'},body:JSON.stringify(body)});
  if(!r.ok)throw new Error(await r.text());
}
async function adminList(){ const r=await (await fetch(`${FS}/v1/projects/${P}/databases/(default)/documents/kv?pageSize=300`,{headers:{Authorization:'Bearer owner'}})).json(); return (r.documents||[]).map(d=>({id:d.name.split('/').pop(),f:d.fields})); }
function cpfGen(base){ const n=base.split('').map(Number); for(const L of [9,10]){let s=0;for(let i=0;i<L;i++)s+=n[i]*(L+1-i);let d=(s*10)%11;if(d===10)d=0;n.push(d)} return n.join(''); }

let ok=0, bad=0; const check=(c,msg)=>{ if(c){ok++;console.log('ok  ',msg)}else{bad++;console.log('FAIL',msg)} };

(async()=>{
  await fetch(`${FS}/emulator/v1/projects/${P}/databases/(default)/documents`,{method:'DELETE'});
  await fetch(`${AU}/emulator/v1/projects/${P}/accounts`,{method:'DELETE'});
  const browser=await chromium.launch({args:['--no-proxy-server','--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessSendPreflights,PrivateNetworkAccessRespectPreflightResults,BlockInsecurePrivateNetworkRequests']});
  async function nova(nome){
    const ctx=await browser.newContext(); const page=await ctx.newPage();
    page.errs=[]; page.toasts=[];
    page.on('console',m=>{const t=m.text(); if(/permission|insufficient|Falha|DB\.|LIB|MEMBROS/i.test(t))page.errs.push(t)});
    await page.route('https://www.gstatic.com/firebasejs/**',r=>{const f=r.request().url().split('/').pop(); r.fulfill({contentType:'application/javascript',body:fs.readFileSync(NM+f)})});
    await page.route('http://127.0.0.1:5555/**',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:html}));
    await page.route(/fonts\.(googleapis|gstatic)/,r=>r.abort());
    await page.goto('http://127.0.0.1:5555/index.html'); await page.waitForTimeout(800);
    await page.evaluate(()=>{ const o=window.toast; window.__t=[]; window.toast=m=>{window.__t.push(m);o(m)} });
    page.nome=nome; return page;
  }
  const ev=(p,f,a)=>p.evaluate(f,a);
  const toasts=p=>ev(p,()=>window.__t.splice(0));

  /* ---------- FASE 1: dados no formato antigo + migração (regras abertas) ---------- */
  await setRules(OPEN);
  const cpfVelho=cpfGen('111444777');
  const uTecV=await signUp('velho.tec@x.com','senha123'), uAtlV=await signUp('velho.atl@x.com','senha123'), uProV=await signUp('velho.pro@x.com','senha123');
  const U=(id,perfil,email,cpf='')=>JSON.stringify({id,perfil,equipe:'antiga',equipeNome:'Antiga',nome:'Fulano '+perfil,email,cpf,nivel:perfil==='tecnico'?null:'Master',ativo:true,criadoEm:1});
  await adminSet('kv/eq_antiga',{v:JSON.stringify({slug:'antiga',nome:'Antiga',tecnicoEmail:'velho.tec@x.com',codigoPro:'BARBATO-PRO-2026'}),dono:null,equipe:'antiga'});
  await adminSet('kv/u_velho.tec@x.com',{v:U(uTecV,'tecnico','velho.tec@x.com'),dono:null,equipe:null});
  await adminSet('kv/u_velho.atl@x.com',{v:U(uAtlV,'atleta','velho.atl@x.com',cpfVelho),dono:null,equipe:null});
  await adminSet('kv/u_velho.pro@x.com',{v:U(uProV,'pro','velho.pro@x.com'),dono:null,equipe:null});
  await adminSet('kv/pro_'+uProV,{v:JSON.stringify({pbs:{a:1},garmin:[],seco:[],resultados:[]}),dono:uProV,equipe:null});
  await adminSet('kv/eq_antiga_users',{v:JSON.stringify(['velho.tec@x.com','velho.atl@x.com','velho.pro@x.com']),dono:null,equipe:'antiga'});
  await adminSet('kv/eq_antiga_libs',{v:JSON.stringify([{cpf:cpfVelho,nome:'Fulano atleta',nivel:'Master',usado:true,email:'velho.atl@x.com'},{cpf:cpfGen('222555888'),nome:'Pendente',nivel:'Master',usado:false}]),dono:null,equipe:'antiga'});
  await adminSet('kv/eq_antiga_tridx',{v:JSON.stringify([{id:'t1',para:[uAtlV]}]),dono:null,equipe:'antiga'});
  await adminSet('kv/eq_antiga_tr_t1',{v:JSON.stringify({id:'t1',titulo:'T',para:[uAtlV]}),dono:null,equipe:'antiga'});
  await adminSet('kv/tok_abc',{v:'{}',dono:null,equipe:null});
  const m=await nova('migrador');
  await ev(m,()=>autenticar('velho.tec@x.com','senha123')); await m.waitForTimeout(800);
  const res=await ev(m,()=>migrarParaRegras()); console.log('migração:',res);
  const docs=await adminList(); const ids=docs.map(d=>d.id);
  check(!ids.includes('eq_antiga_users')&&!ids.includes('eq_antiga_libs')&&!ids.includes('tok_abc'),'migração apagou listas antigas e tok_');
  check(ids.includes('eq_antiga_lib_'+cpfVelho)&&ids.includes('eq_antiga_lib_'+cpfGen('222555888')),'migração criou um doc por CPF');
  const pd=docs.find(d=>d.id==='pro_'+uProV); check(pd&&pd.f.equipePro?.stringValue==='antiga'&&!pd.f.equipe,'pro_ ganhou equipePro');
  const ud=docs.find(d=>d.id==='u_velho.atl@x.com'); check(ud&&ud.f.uid?.stringValue===uAtlV&&ud.f.equipe?.stringValue==='antiga'&&ud.f.ativo?.booleanValue===true,'u_ ganhou campos abertos');
  const ed=docs.find(d=>d.id==='eq_antiga'); check(ed&&!ed.f.dono&&!JSON.parse(ed.f.v.stringValue).codigoPro&&ed.f.tecnico?.stringValue==='velho.tec@x.com','ficha da equipe sem codigoPro, com tecnico');
  await m.context().close();

  /* ---------- FASE 2: regras novas ---------- */
  await setRules(RULES);
  await adminSet('segredos/pro',{codigo:'NOVO-SEGREDO'});
  const vt=await nova('velho técnico'); await ev(vt,()=>autenticar('velho.tec@x.com','senha123')); await vt.waitForTimeout(1000);
  let st=await ev(vt,()=>({u:S.u?.email,el:S.elenco.length,libs:S.libs.length,tr:S.tridx.length}));
  check(st.u==='velho.tec@x.com'&&st.el===2&&st.libs===2&&st.tr===1,'usuário antigo (técnico) entra e vê elenco/liberações/treinos '+JSON.stringify(st));
  const va=await nova('velho atleta'); await ev(va,()=>autenticar('velho.atl@x.com','senha123')); await va.waitForTimeout(1000);
  st=await ev(va,()=>({u:S.u?.email,el:S.elenco.length,libs:S.libs.length,treino:!!S.treino}));
  check(st.u==='velho.atl@x.com'&&st.el===2&&st.libs===0&&st.treino,'usuário antigo (atleta) entra, vê treino, não vê CPFs '+JSON.stringify(st));
  const vp=await nova('velho pro'); await ev(vp,()=>autenticar('velho.pro@x.com','senha123')); await vp.waitForTimeout(1000);
  st=await ev(vp,()=>({u:S.u?.email,pbs:S.pro?.pbs}));
  check(st.u==='velho.pro@x.com'&&st.pbs?.a===1,'usuário antigo (PRO) lê os próprios dados PRO');

  // cadastro técnico novo
  const base={nome:'Ana Souza',nascimento:'1990-01-01',telefone:'67999998888',senha:'senha123',senha2:'senha123',tipo:'piscina'};
  const tec=await nova('técnico novo');
  await ev(tec,b=>cadastrar({...b,perfil:'tecnico',equipe:'Nova Equipe',email:'tec@nova.com'}),base); await tec.waitForTimeout(800);
  check(await ev(tec,()=>S.u?.perfil==='tecnico'&&S.vista==='app'),'técnico novo se cadastra e cria equipe '+JSON.stringify(await toasts(tec)));
  const cpfA=cpfGen('123456789');
  await ev(tec,c=>{document.body.insertAdjacentHTML('beforeend',`<input id="lbNome" value="Beto Lima"><input id="lbCpf" value="${c}"><select id="lbNivel"><option>Master</option></select>`); return salvarLib()},cpfA);
  check((await ev(tec,()=>S.libs.length))===1,'técnico libera CPF '+JSON.stringify(await toasts(tec)));
  // intruso: técnico na mesma equipe
  const intr=await nova('intruso');
  await ev(intr,b=>cadastrar({...b,perfil:'tecnico',equipe:'Nova Equipe',email:'intruso@x.com'}),base); await intr.waitForTimeout(500);
  check(!(await ev(intr,()=>!!S.u)),'segundo técnico é barrado: '+JSON.stringify(await toasts(intr)));
  // atleta
  const atl=await nova('atleta novo');
  await ev(atl,([b,c])=>cadastrar({...b,perfil:'atleta',equipe:'Nova Equipe',email:'beto@nova.com',cpf:c}),[base,cpfA]); await atl.waitForTimeout(800);
  check(await ev(atl,()=>S.u?.perfil==='atleta'),'atleta se cadastra com CPF liberado '+JSON.stringify(await toasts(atl)));
  const atl2=await nova('atleta repetido');
  await ev(atl2,([b,c])=>cadastrar({...b,perfil:'atleta',equipe:'Nova Equipe',email:'outro@nova.com',cpf:c}),[base,cpfA]); await atl2.waitForTimeout(500);
  check(!(await ev(atl2,()=>!!S.u)),'CPF já usado é barrado: '+JSON.stringify(await toasts(atl2)));
  // PRO
  const pro=await nova('pro novo');
  await ev(pro,b=>cadastrar({...b,perfil:'pro',equipe:'Nova Equipe',email:'pro@nova.com',codigoPro:'BARBATO-PRO-2026'}),base); await pro.waitForTimeout(500);
  check(!(await ev(pro,()=>!!S.u)),'código PRO antigo é recusado: '+JSON.stringify(await toasts(pro)));
  await ev(pro,b=>cadastrar({...b,perfil:'pro',equipe:'Nova Equipe',email:'pro2@nova.com',codigoPro:'novo-segredo'}),base); await pro.waitForTimeout(1000);
  check(await ev(pro,()=>S.u?.perfil==='pro'&&!!S.pro),'PRO com código novo se cadastra '+JSON.stringify(await toasts(pro)));
  const pro3=await nova('pro equipe nova');
  await ev(pro3,b=>cadastrar({...b,perfil:'pro',equipe:'Equipe do Pro',email:'pro3@x.com',codigoPro:'NOVO-SEGREDO'}),base); await pro3.waitForTimeout(1000);
  check(await ev(pro3,()=>S.u?.perfil==='pro'&&S.u.equipe==='equipe-do-pro'),'PRO cria equipe sem técnico '+JSON.stringify(await toasts(pro3)));
  const tec3=await nova('técnico assume');
  await ev(tec3,b=>cadastrar({...b,perfil:'tecnico',equipe:'Equipe do Pro',email:'tec3@x.com'}),base); await tec3.waitForTimeout(800);
  check(await ev(tec3,()=>S.u?.perfil==='tecnico'&&S.elenco.length===1),'técnico assume equipe sem técnico '+JSON.stringify(await toasts(tec3)));

  // técnico gerencia
  await ev(tec,()=>sincronizar(true)); await tec.waitForTimeout(500);
  st=await ev(tec,()=>({el:S.elenco.map(a=>a.email),libs:S.libs.map(l=>l.usado)}));
  check(st.el.length===2&&st.libs[0]===true,'técnico vê atleta e PRO no elenco '+JSON.stringify(st));
  const atlId=await ev(atl,()=>S.u.id), proId=await ev(pro,()=>S.u.id);
  await ev(tec,id=>mudarNivel(id,'Infantil'),atlId);
  await ev(tec,id=>alternarAtivo(id),atlId); await ev(tec,id=>alternarAtivo(id),atlId);
  check(!(await toasts(tec)).includes('Falha ao salvar'),'técnico muda nível e ativa/desativa');
  // treino criado pelo técnico, tempo lançado pelo atleta
  await ev(tec,id=>{const t={id:'tA',titulo:'Teste',para:[id],itens:[],criadoEm:Date.now()};return DB.set(kTr(S.u.equipe,'tA'),t).then(()=>DB.set(kTrIdx(S.u.equipe),[{id:'tA',titulo:'Teste',para:[id]}]))},atlId);
  check(!(await toasts(tec)).includes('Falha ao salvar'),'técnico cria treino');
  await atl.waitForTimeout(1500);
  check(await ev(atl,()=>S.tridx.length===1),'atleta recebe o treino pela sincronia');
  const okT=await ev(atl,async()=>{const t=await DB.get(kTr(S.u.equipe,'tA'));t.registros={[S.u.id]:{x:{tempos:[30]}}};return DB.set(kTr(S.u.equipe,'tA'),t)});
  check(okT,'atleta lança tempo no treino');
  // técnico grava resultado no PRO
  const okP=await ev(tec,async id=>{const p=await DB.get(kPro(id));p.resultados.push({chave:'c1'});return DB.set(kPro(id),p)},proId);
  check(okP,'técnico grava resultado de competição no PRO');
  // atleta não vê PRO nem CPFs
  check(await ev(atl,async id=>(await DB.get(kPro(id)))===null,proId),'atleta não lê dados PRO do colega');
  check(await ev(atl,async()=>(await LIB.todas(S.u.equipe)).length===0),'atleta não lista CPFs');
  // técnico de outra equipe não vê a Nova Equipe
  check(await ev(vt,async()=>(await DB.get(kTr('nova-equipe','tA')))===null),'técnico de outra equipe não lê treino alheio');
  // atleta apaga a própria conta
  await ev(atl,()=>{apagarMinhaConta();document.getElementById('delPwd').value='senha123';return confirmarApagarMinhaConta()}); await atl.waitForTimeout(800);
  check((await toasts(atl)).includes('Conta apagada'),'atleta apaga a própria conta');
  await ev(tec,()=>sincronizar(true)); await tec.waitForTimeout(400);
  st=await ev(tec,()=>({el:S.elenco.length,libs:S.libs.map(l=>l.usado)}));
  check(st.el===1&&st.libs[0]===false,'CPF volta a ficar livre '+JSON.stringify(st));
  // técnico apaga PRO e remove liberação
  await ev(tec,id=>confirmarApagarAtleta(id),proId); await ev(tec,c=>removerLib(c),cpfA); await tec.waitForTimeout(400);
  st=await ev(tec,()=>({el:S.elenco.length,libs:S.libs.length}));
  check(st.el===0&&st.libs===0,'técnico apaga atleta PRO e remove liberação '+JSON.stringify(st));

  for(const p of [vt,va,vp,tec,atl,pro,pro3,tec3]){ const e=p.errs.filter(x=>!/apagar login/.test(x)); if(e.length)console.log('  avisos em',p.nome+':',[...new Set(e)].slice(0,6)); }
  console.log(`\n${ok} ok, ${bad} falhas`);
  await browser.close(); process.exit(bad?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
