import { initializeTestEnvironment, assertSucceeds as ok, assertFails as no } from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { doc, getDoc, setDoc, deleteDoc, collection, query, where, getDocs, serverTimestamp } from 'firebase/firestore';

const env = await initializeTestEnvironment({ projectId: 'demo-parcial',
  firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url),'utf8'), host:'127.0.0.1', port:8080 } });
const as = (uid,email)=>env.authenticatedContext(uid,{email}).firestore();
const kv = (db,id)=>doc(db,'kv',id);
const V = o=>JSON.stringify(o);
let pass=0, fail=0;
async function t(name, p){ try{ await p; pass++; console.log('ok  ',name) }catch(e){ fail++; console.log('FAIL',name,'—',e.message.split('\n')[0]) } }

await env.withSecurityRulesDisabled(async c=>{ await setDoc(doc(c.firestore(),'segredos','pro'),{codigo:'SEGREDO'}) });

const tec = as('uTec','tec@a3.com'), atl = as('uAtl','atl@a3.com'), pro = as('uPro','pro@a3.com');
const out = as('uOut','out@x.com'), anon = env.unauthenticatedContext().firestore();
const user=(uid,email,perfil,equipe,cpf='')=>({v:V({}),at:serverTimestamp(),tipo:'u',uid,email,equipe,perfil,cpf,ativo:true});

// --- cadastro técnico: cria equipe e perfil
await t('tec cria equipe', ok(setDoc(kv(tec,'eq_a3'),{v:'{}',equipe:'a3',tecnico:'tec@a3.com'})));
await t('tec cria perfil tecnico', ok(setDoc(kv(tec,'u_tec@a3.com'),user('uTec','tec@a3.com','tecnico','a3'))));
await t('tec cria treino', ok(setDoc(kv(tec,'eq_a3_tr_1'),{v:'{}',equipe:'a3'})));
await t('tec cria indice', ok(setDoc(kv(tec,'eq_a3_tridx'),{v:'[]',equipe:'a3'})));
await t('tec libera CPF', ok(setDoc(kv(tec,'eq_a3_lib_12345678901'),{v:'{}',equipeLib:'a3',usado:false,email:null})));
// --- cadastro atleta
await t('atleta vê equipe', ok(getDoc(kv(atl,'eq_a3'))));
await t('atleta lê a liberação do CPF', ok(getDoc(kv(atl,'eq_a3_lib_12345678901'))));
await t('atleta NÃO cria perfil sem usar a liberação', no(setDoc(kv(atl,'u_atl@a3.com'),user('uAtl','atl@a3.com','atleta','a3','12345678901'))));
await t('atleta usa a liberação', ok(setDoc(kv(atl,'eq_a3_lib_12345678901'),{v:'{}',equipeLib:'a3',usado:true,email:'atl@a3.com'})));
await t('atleta cria perfil', ok(setDoc(kv(atl,'u_atl@a3.com'),user('uAtl','atl@a3.com','atleta','a3','12345678901'))));
await t('atleta lança tempo no treino', ok(setDoc(kv(atl,'eq_a3_tr_1'),{v:'{"x":1}',equipe:'a3'})));
await t('atleta lista a equipe', ok(getDocs(query(collection(atl,'kv'),where('equipe','==','a3')))));
await t('atleta lê perfil do técnico', ok(getDoc(kv(atl,'u_tec@a3.com'))));
await t('atleta NÃO lista liberações (CPFs)', no(getDocs(query(collection(atl,'kv'),where('equipeLib','==','a3')))));
await t('atleta NÃO lê liberação alheia depois de cadastrado', ok(setDoc(kv(tec,'eq_a3_lib_98765432100'),{v:'{}',equipeLib:'a3',usado:false,email:null})).then(()=>no(getDoc(kv(atl,'eq_a3_lib_98765432100')))));
await t('atleta NÃO vira técnico', no(setDoc(kv(atl,'u_atl@a3.com'),{...user('uAtl','atl@a3.com','tecnico','a3','12345678901')})));
await t('atleta NÃO se reativa', no(setDoc(kv(atl,'u_atl@a3.com'),{...user('uAtl','atl@a3.com','atleta','a3','12345678901'),ativo:false})).then(()=>0));
await t('atleta NÃO mexe na ficha da equipe', no(setDoc(kv(atl,'eq_a3'),{v:'{}',equipe:'a3',tecnico:'atl@a3.com'})));
await t('atleta NÃO apaga treino', no(deleteDoc(kv(atl,'eq_a3_tr_1'))));
await t('atleta NÃO lê o código PRO', no(getDoc(doc(atl,'segredos','pro'))));
await t('tec lista liberações', ok(getDocs(query(collection(tec,'kv'),where('equipeLib','==','a3')))));
await t('tec muda nível/ativo do atleta', ok(setDoc(kv(tec,'u_atl@a3.com'),{...user('uAtl','atl@a3.com','atleta','a3','12345678901'),ativo:false})));
await t('atleta desativado NÃO lê treino', no(getDoc(kv(atl,'eq_a3_tr_1'))));
await t('atleta desativado lê o próprio perfil (login)', ok(getDoc(kv(atl,'u_atl@a3.com'))));
await t('tec reativa atleta', ok(setDoc(kv(tec,'u_atl@a3.com'),user('uAtl','atl@a3.com','atleta','a3','12345678901'))));
// --- PRO
await t('PRO com código errado NÃO ganha convite', no(setDoc(doc(pro,'convites','uPro'),{codigo:'CHUTE',equipe:'a3'})));
await t('PRO NÃO cria perfil sem convite', no(setDoc(kv(pro,'u_pro@a3.com'),user('uPro','pro@a3.com','pro','a3'))));
await t('PRO com código certo ganha convite', ok(setDoc(doc(pro,'convites','uPro'),{codigo:'SEGREDO',equipe:'a3'})));
await t('ninguém lê convites', no(getDoc(doc(pro,'convites','uPro'))));
await t('PRO cria perfil', ok(setDoc(kv(pro,'u_pro@a3.com'),user('uPro','pro@a3.com','pro','a3'))));
await t('PRO cria dados PRO', ok(setDoc(kv(pro,'pro_uPro'),{v:'{}',equipePro:'a3'})));
await t('PRO lê os próprios dados', ok(getDoc(kv(pro,'pro_uPro'))));
await t('atleta NÃO lê dados PRO de outro', no(getDoc(kv(atl,'pro_uPro'))));
await t('tec grava resultado no PRO', ok(setDoc(kv(tec,'pro_uPro'),{v:'{"r":1}',equipePro:'a3'})));
await t('dados PRO não aparecem na lista da equipe', ok(getDocs(query(collection(atl,'kv'),where('equipe','==','a3'))).then(s=>{ if(s.docs.some(d=>d.id.startsWith('pro_')))throw new Error('vazou') })));
// --- outra equipe / estranhos
await t('anônimo NÃO lê nada', no(getDoc(kv(anon,'eq_a3'))));
await t('estranho NÃO lê perfil', no(getDoc(kv(out,'u_atl@a3.com'))));
await t('estranho NÃO lê treino', no(getDoc(kv(out,'eq_a3_tr_1'))));
await t('estranho NÃO lista a equipe', no(getDocs(query(collection(out,'kv'),where('equipe','==','a3')))));
await t('estranho NÃO lista tudo', no(getDocs(collection(out,'kv'))));
await t('estranho NÃO se põe na equipe como atleta', no(setDoc(kv(out,'u_out@x.com'),user('uOut','out@x.com','atleta','a3','12345678901'))));
await t('estranho NÃO se põe como técnico', no(setDoc(kv(out,'u_out@x.com'),user('uOut','out@x.com','tecnico','a3'))));
await t('estranho NÃO cria perfil no e-mail de outro', no(setDoc(kv(out,'u_vitima@a3.com'),user('uOut','vitima@a3.com','tecnico','a3'))));
await t('estranho NÃO usa CPF já usado', no(setDoc(kv(out,'eq_a3_lib_12345678901'),{v:'{}',equipeLib:'a3',usado:true,email:'out@x.com'})));
await t('estranho NÃO escreve tok_', no(setDoc(kv(out,'tok_abc'),{v:'{}'})));
await t('estranho cria equipe própria', ok(setDoc(kv(out,'eq_outra'),{v:'{}',equipe:'outra',tecnico:'out@x.com'})));
await t('técnico de outra equipe NÃO lê a3', ok(setDoc(kv(out,'u_out@x.com'),user('uOut','out@x.com','tecnico','outra'))).then(()=>no(getDoc(kv(out,'eq_a3_tr_1')))));
await t('técnico de outra equipe NÃO desativa atleta da a3', no(setDoc(kv(out,'u_atl@a3.com'),{...user('uAtl','atl@a3.com','atleta','a3','12345678901'),ativo:false})));
// --- saída
await t('atleta lê a própria liberação', ok(getDoc(kv(atl,'eq_a3_lib_12345678901'))));
await t('atleta devolve CPF ao sair', ok(setDoc(kv(atl,'eq_a3_lib_12345678901'),{v:'{}',equipeLib:'a3',usado:false,email:null})));
await t('atleta apaga a própria conta', ok(deleteDoc(kv(atl,'u_atl@a3.com'))));
await t('tec apaga perfil do PRO', ok(deleteDoc(kv(tec,'u_pro@a3.com'))));
console.log(`\n${pass} ok, ${fail} falhas`);
await env.cleanup(); process.exit(fail?1:0);
