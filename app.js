const $=id=>document.getElementById(id);
const seed=[
 ['s1',1,'\\int (3x^2-4x+1)\\,dx','項別に積分する。\\[x^3-2x^2+x+C\\]'],
 ['s2',2,'\\int xe^{x^2}\\,dx','\\(u=x^2\\) とおけば \\(du=2x\\,dx\\)。\\[\\frac12e^{x^2}+C\\]'],
 ['s3',3,'\\int x\\log x\\,dx\\quad(x>0)','部分積分を用いる。\\[\\frac{x^2}{2}\\log x-\\frac{x^2}{4}+C\\]'],
 ['s4',4,'\\int_0^{\\pi/2}\\sin^4 x\\,dx','半角公式より \\(\\sin^4x=(3-4\\cos 2x+\\cos4x)/8\\)。余弦項の積分が消えるので \\[\\frac{3\\pi}{16}\\]'],
 ['s5',5,'\\int_0^1\\frac{\\log(1+x)}{1+x^2}\\,dx','\\(x=\\tan t\\) とおく。積分を \\(I\\) とし、さらに \\(t\\mapsto\\pi/4-t\\) とすると、\\((1+\\tan t)(1+\\tan(\\pi/4-t))=2\\)。よって \\(2I=(\\pi/4)\\log2\\)。\\[I=\\frac\\pi8\\log2\\]']
].map(([id,level,problem,answer])=>({id,level,problem,answer}));
let questions=seed.slice(), history={}, current=null, guest=false,user=null,auth,db,A,F,admin=false,epoch=0,adminStatus='未確認',favorites=new Set(),deletedSamples=new Set(),favoritesReady=false,markersReady=false,accountReady=false,favBusy=false,deleteBusy=false;
const error=e=>{$('error').textContent=e?.message||String(e);};
const clear=()=>{$('error').textContent='';};
const typeset=async(el,content)=>{try{if(window.MathJax?.startup?.promise)await MathJax.startup.promise;window.MathJax?.typesetClear?.([el]);}catch{} el.textContent=content;try{await window.MathJax?.typesetPromise?.([el]);}catch{}};
const category=id=>history[id]?.status||'new';
function setupExtras(){
 const option=new Option('お気に入り','favorite');$('status').append(option);
 const fav=document.createElement('button');fav.type='button';fav.id='favoriteToggle';fav.className='full';$('reveal').before(fav);
 const panel=document.createElement('div');panel.className='panel';panel.id='favoritePanel';
 const heading=document.createElement('h2');heading.textContent='お気に入り問題';
 const hint=document.createElement('p');hint.className='muted';hint.id='favoriteHint';
 const list=document.createElement('div');list.id='favoriteList';
 panel.append(heading,hint,list);$('questionPanel').after(panel);
 const del=document.createElement('button');del.type='button';del.id='deleteQuestion';del.textContent='選択した問題を削除';del.style.cssText='margin-left:8px;color:#a41d2a;border-color:#e3aeb4';del.disabled=true;$('addForm').append(del);
 const hint2=document.createElement('p');hint2.className='muted';hint2.textContent='削除は全ユーザーの出題範囲に反映されます。既存の解答履歴は保持されます。';$('addForm').append(hint2);
 fav.onclick=()=>{if(current)toggleFavorite(current.id);};
 del.onclick=deleteQuestion;
}
function updateFavoriteButton(){const b=$('favoriteToggle');b.textContent=current&&favorites.has(current.id)?'★ お気に入りから外す':'☆ お気に入りに追加';b.disabled=!current||!favoritesReady||favBusy;}
function renderFavorites(){
 const list=$('favoriteList');const hint=$('favoriteHint');list.replaceChildren();
 const items=questions.filter(q=>favorites.has(q.id));
 hint.textContent=!favoritesReady?(guest?'読み込み中':'利用するにはFirebaseのお気に入りルールを有効にしてください。'):items.length+' 問'+(guest?'（この端末に保存）':'');
 if(favoritesReady&&!items.length){const p=document.createElement('p');p.className='muted';p.textContent='問題画面の☆ボタンで登録できます。';list.append(p);}
 for(const q of items){const row=document.createElement('div');row.style.cssText='border-top:1px solid #e2e8f0;padding:12px 0';
 const title=document.createElement('div');title.className='muted';title.textContent='★'.repeat(q.level)+'☆'.repeat(5-q.level);
 const formula=document.createElement('div');formula.className='math';formula.textContent='\\['+q.problem+'\\]';
 const controls=document.createElement('div');controls.className='row';const open=document.createElement('button');open.type='button';open.textContent='この問題を解く';open.onclick=()=>showQuestion(q);
 const remove=document.createElement('button');remove.type='button';remove.textContent='お気に入り解除';remove.disabled=favBusy||!favoritesReady;remove.onclick=()=>toggleFavorite(q.id);controls.append(open,remove);row.append(title,formula,controls);list.append(row);}
 try{window.MathJax?.typesetPromise?.([list])?.catch(()=>{});}catch{}
 updateFavoriteButton();
}
async function toggleFavorite(id){
 if(!favoritesReady||favBusy||!questions.some(q=>q.id===id))return;
 const token=epoch,uid=user?.uid,remove=favorites.has(id),isGuest=guest;favBusy=true;clear();updateFavoriteButton();renderFavorites();
 try{
  if(isGuest){const next=new Set(favorites);remove?next.delete(id):next.add(id);localStorage.setItem('integral-favorites-v1',JSON.stringify([...next]));}
  else if(uid){const ref=F.doc(db,'users',uid,'favorites',id);if(remove)await F.deleteDoc(ref);else await F.setDoc(ref,{createdAt:F.serverTimestamp()});}
  else throw Error('ログインしてください。');
  if(token!==epoch)return;remove?favorites.delete(id):favorites.add(id);
 }catch(e){if(token===epoch)error(e);}finally{if(token===epoch){favBusy=false;renderFavorites();}}
}
function mergeQuestions(remote=[]){const merged=new Map(seed.map(q=>[q.id,q]));for(const q of remote)merged.set(q.id,q);return [...merged.values()].filter(q=>!deletedSamples.has(q.id));}
function updateDeleteButton(){const id=$('editSelect').value;$('deleteQuestion').disabled=!accountReady||!admin||!id||deleteBusy||(seed.some(q=>q.id===id)&&!markersReady);}
async function deleteQuestion(){
 const id=$('editSelect').value;if(!admin||!user||!accountReady||!id||deleteBusy)return;
 const q=questions.find(x=>x.id===id);if(!q)return;
 if(!window.confirm('この問題を全ユーザーの出題範囲から削除しますか？'))return;
 const token=epoch;deleteBusy=true;updateDeleteButton();clear();
 try{
  if(seed.some(x=>x.id===id)){
   if(!markersReady)throw Error('サンプル問題を削除するには新しいFirestoreルールが必要です。');
   const batch=F.writeBatch(db);batch.set(F.doc(db,'deletedSamples',id),{deletedAt:F.serverTimestamp()});batch.delete(F.doc(db,'questions',id));await batch.commit();
  }else await F.deleteDoc(F.doc(db,'questions',id));
  if(token!==epoch)return;if(seed.some(x=>x.id===id))deletedSamples.add(id);
  questions=questions.filter(x=>x.id!==id);if(current?.id===id)closeQuestion();
  editOptions();$('addForm').reset();stats();$('notice').textContent='問題を削除しました。';
 }catch(e){if(token===epoch)error(e);}finally{if(token===epoch){deleteBusy=false;updateDeleteButton();}}
}
function stats(){for(const [key,id] of [['new','newCount'],['correct','okCount'],['incorrect','badCount']])$(id).textContent=questions.filter(q=>category(q.id)===key).length;renderFavorites();}
function closeQuestion(){current=null;$('questionPanel').hidden=true;}
function showStudy(){ $('authPanel').hidden=true;$('study').hidden=false;$('logout').hidden=false;$('admin').hidden=!admin;const identity=$('identity');identity.textContent=guest?'お試しモード':(user?.email||'ログイン中')+(admin?' ｜管理者':' ｜'+adminStatus);if(!guest&&user){const info=document.createElement('small');info.style.display='block';info.textContent='ユーザーUID：'+user.uid;const copy=document.createElement('button');copy.type='button';copy.textContent='UIDをコピー';copy.style.marginTop='6px';const uid=user.uid;copy.onclick=async()=>{try{await navigator.clipboard.writeText(uid);copy.textContent='コピーしました';}catch{window.prompt('UIDをコピーしてください',uid);}};const recheck=document.createElement('button');recheck.type='button';recheck.textContent='管理者権限を再確認';recheck.style.marginLeft='6px';recheck.onclick=async()=>{clear();await loadAccount(auth.currentUser);};identity.append(info,copy,recheck);}stats(); }
function showLogin(){ $('authPanel').hidden=false;$('study').hidden=true;$('logout').hidden=true;$('admin').hidden=true;closeQuestion(); }
function enableAuth(enabled){for(const id of ['google','register','reset'])$(id).disabled=!enabled;$('loginForm').querySelector('button[type=submit]').disabled=!enabled;}
function editOptions(){const select=$('editSelect');select.replaceChildren(new Option('新しい問題',''));for(const q of questions)select.append(new Option('★'.repeat(q.level)+' '+q.problem.slice(0,55),q.id));updateDeleteButton();}
async function loadAccount(u){
 const token=++epoch;user=u;guest=false;admin=false;adminStatus='確認中';history={};favorites=new Set();deletedSamples=new Set();favoritesReady=false;markersReady=false;accountReady=false;favBusy=false;deleteBusy=false;questions=seed.slice();closeQuestion();
 if(!u){showLogin();return;}
 $('draw').disabled=true;showStudy();updateDeleteButton();
 try{
  const [ad,qs,hs,fs,ds]=await Promise.allSettled([F.getDocFromServer(F.doc(db,'admins',u.uid)),F.getDocs(F.collection(db,'questions')),F.getDocs(F.collection(db,'users',u.uid,'progress')),F.getDocs(F.collection(db,'users',u.uid,'favorites')),F.getDocs(F.collection(db,'deletedSamples'))]);
  if(token!==epoch)return;
  if(ad.status==='fulfilled'){admin=ad.value.exists();adminStatus=admin?'管理者':'一般ユーザー（admins に一致するUIDなし）';}else{adminStatus='管理者判定エラー（'+(ad.reason?.code||'unknown')+'）';}
  if(qs.status==='rejected')throw qs.reason;if(hs.status==='rejected')throw hs.reason;
  markersReady=ds.status==='fulfilled';if(markersReady)deletedSamples=new Set(ds.value.docs.map(d=>d.id));
  questions=mergeQuestions(qs.value.docs.map(d=>({id:d.id,...d.data()})));history=Object.fromEntries(hs.value.docs.map(d=>[d.id,d.data()]));
  favoritesReady=fs.status==='fulfilled';if(favoritesReady)favorites=new Set(fs.value.docs.map(d=>d.id));
  accountReady=true;editOptions();showStudy();$('draw').disabled=false;
 }catch(e){if(token===epoch){showStudy();$('draw').disabled=true;error(e);}}
}
$('guest').onclick=async()=>{
 const token=++epoch;clear();guest=true;user=null;admin=false;accountReady=true;favBusy=false;deleteBusy=false;favoritesReady=true;markersReady=false;deletedSamples=new Set();questions=seed.slice();
 try{history=JSON.parse(localStorage.getItem('integral-guest-v1')||'{}');}catch{history={};}
 try{favorites=new Set(JSON.parse(localStorage.getItem('integral-favorites-v1')||'[]'));}catch{favorites=new Set();}
 closeQuestion();$('draw').disabled=false;showStudy();
 if(db&&F){try{const ds=await F.getDocs(F.collection(db,'deletedSamples'));if(token!==epoch)return;deletedSamples=new Set(ds.docs.map(d=>d.id));questions=mergeQuestions();if(current&&deletedSamples.has(current.id))closeQuestion();stats();}catch{}}
};
$('logout').onclick=async()=>{clear();++epoch;guest=false;user=null;admin=false;showLogin();try{if(auth?.currentUser)await A.signOut(auth);}catch(e){error(e);}};
async function showQuestion(q){
 if(!questions.some(x=>x.id===q.id))return;current=q;$('notice').textContent='';$('qlevel').textContent='★'.repeat(q.level)+'☆'.repeat(5-q.level);$('questionPanel').hidden=false;$('solution').hidden=true;$('reveal').hidden=false;$('saved').textContent='';$('correct').disabled=false;$('incorrect').disabled=false;updateFavoriteButton();await typeset($('problem'),'\\['+q.problem+'\\]');$('questionPanel').scrollIntoView({behavior:'smooth',block:'start'});
}
$('draw').onclick=async()=>{clear();const status=$('status').value;if(status==='favorite'&&!favoritesReady){$('notice').textContent='お気に入りの保存設定がまだ有効になっていません。';return;}const pool=questions.filter(q=>q.level===Number($('level').value)&&(status==='favorite'?favorites.has(q.id):category(q.id)===status));if(!pool.length){closeQuestion();$('notice').textContent='条件に合う問題がありません。';return;}const others=pool.filter(q=>q.id!==current?.id);const source=others.length?others:pool;await showQuestion(source[Math.floor(Math.random()*source.length)]);};
$('reveal').onclick=async()=>{if(!current)return;$('solution').hidden=false;$('reveal').hidden=true;await typeset($('answer'),current.answer);};
async function grade(status){if(!current)return;clear();const id=current.id,token=epoch,record={status};$('correct').disabled=true;$('incorrect').disabled=true;try{if(guest){const next={...history,[id]:record};localStorage.setItem('integral-guest-v1',JSON.stringify(next));}else if(user){await F.setDoc(F.doc(db,'users',user.uid,'progress',id),{...record,updatedAt:F.serverTimestamp()});}else throw Error('ログインしてください。');if(token!==epoch)return;history[id]=record;stats();if(current?.id===id)$('saved').textContent='保存しました：'+(status==='correct'?'正解済':'誤答済');}catch(e){error(e);if(token===epoch&&current?.id===id){$('correct').disabled=false;$('incorrect').disabled=false;}}}
$('correct').onclick=()=>grade('correct');$('incorrect').onclick=()=>grade('incorrect');
$('editSelect').onchange=()=>{const q=questions.find(q=>q.id===$('editSelect').value);$('addLevel').value=q?.level||1;$('addProblem').value=q?.problem||'';$('addAnswer').value=q?.answer||'';updateDeleteButton();};
$('addForm').onsubmit=async e=>{e.preventDefault();if(!admin||!user||!accountReady||deleteBusy)return;clear();const data={level:Number($('addLevel').value),problem:$('addProblem').value.trim(),answer:$('addAnswer').value.trim()};if(!data.problem||!data.answer)return;const id=$('editSelect').value;try{if(id){await F.setDoc(F.doc(db,'questions',id),data);questions=questions.map(q=>q.id===id?{id,...data}:q);}else{const ref=await F.addDoc(F.collection(db,'questions'),data);questions.push({id:ref.id,...data});}editOptions();$('addForm').reset();stats();$('notice').textContent='問題を保存しました。';}catch(e){error(e);}};
async function init(){if(!window.firebaseConfig?.projectId){enableAuth(false);$('notice').textContent='Firebase未設定：お試しモードは利用できます。';return;}try{const base='https://www.gstatic.com/firebasejs/11.10.0/';const [I,aa,ff]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);A=aa;F=ff;const app=I.initializeApp(window.firebaseConfig);auth=A.getAuth(app);db=F.getFirestore(app);enableAuth(true);A.onAuthStateChanged(auth,u=>{if(guest&&!u)return;loadAccount(u);},error);$('google').onclick=async()=>{clear();try{await A.signInWithPopup(auth,new A.GoogleAuthProvider());}catch(e){error(e);}};$('loginForm').onsubmit=async e=>{e.preventDefault();clear();try{await A.signInWithEmailAndPassword(auth,$('email').value,$('password').value);}catch(e){error(e);}};$('register').onclick=async()=>{if(!$('loginForm').reportValidity())return;clear();try{await A.createUserWithEmailAndPassword(auth,$('email').value,$('password').value);}catch(e){error(e);}};$('reset').onclick=async()=>{if(!$('email').reportValidity())return;clear();try{await A.sendPasswordResetEmail(auth,$('email').value);$('notice').textContent='再設定メールの送信を受け付けました。';}catch(e){error(e);}};}catch(e){enableAuth(false);error(e);}}
setupExtras();enableAuth(false);init();
