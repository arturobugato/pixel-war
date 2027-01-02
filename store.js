'use strict';
window.createPWStore=function(host){
  const S=window.PWStore, en=host.lang==='en', t=(ru,eng)=>en?eng:ru, esc=host.esc;
  const config=window.PIXWAR_SHOP||{}, endpoint=(config.endpoint||'').replace(/\/+$/,'');
  const params=new URLSearchParams(location.search);
  const demo=(/^(localhost|127\.0\.0\.1)$/.test(location.hostname)&&params.get('demo')==='1')||
    (location.protocol==='file:'&&window.PW_LOCAL_PREVIEW===true);
  const date=ms=>new Date(ms).toLocaleDateString(en?'en-GB':'ru-RU',{day:'numeric',month:'short'});
  const price=S.amount, product=id=>S.catalog[id][en?'en':'ru'];
  const capText=t('Обычных бомб можно взорвать 5 в день, новый день начинается в 00:00 UTC. Купленных — сколько угодно','Normal bombs: 5 a day, a new day starts at 00:00 UTC. Bought ones: as many as you like');
  const demoKey='pw-demo-shop-v1';
  let wallet=S.initial(),books=new Map(),tab='offers',busy=false,notice='';
  let playing=0,readyForPayments=false,effectsReady=false,unsubs=[];const waiters=[];
  // включена ли оплата на сервере (ключи Stripe введены) и можно ли платить этому игроку
  let pay={open:false,live:false},walletOn=false,lastDb=null,lastU=null;
  let probed=0;
  async function probe(u){
    if(!endpoint||demo)return;
    probed=Date.now();
    try{const r=await fetch(endpoint+'/status?u='+encodeURIComponent(u||''),{signal:AbortSignal.timeout(10000)});const j=await r.json();pay={open:j.open===true,live:j.live===true}}
    catch{pay={open:false,live:false}}
    rerender();
  }
  // продажи открываются на сервере вместе с сезоном: пока закрыто, переспрашиваем раз в минуту
  setInterval(()=>{if(lastDb&&!pay.open&&!document.hidden&&Date.now()-probed>55000)probe(lastU)},60000);
  // эффекты покупок нужны каждому, кто пересчитывает карту (в том числе гостям), поэтому их читаем всегда,
  // а кошелёк — только свой и только когда оплата настроена
  const markReady=()=>{if(effectsReady)return;effectsReady=true;while(waiters.length)try{waiters.shift()()}catch{}};
  // самый ранний момент, с которого пересчёт карты должен учесть изменения книги эффектов
  function earliest(a,b){
    const keyP=p=>p.k+'|'+p.from+'|'+p.to,keyD=d=>d.kind+'|'+d.at+'|'+d.n+'|'+d.qty;
    const ap=new Set((a?.periods||[]).map(keyP)),bp=new Set((b?.periods||[]).map(keyP));
    const ad=new Set((a?.drops||[]).map(keyD)),bd=new Set((b?.drops||[]).map(keyD));
    let t=Infinity;
    for(const p of b?.periods||[])if(!ap.has(keyP(p)))t=Math.min(t,p.from);
    for(const p of a?.periods||[])if(!bp.has(keyP(p)))t=Math.min(t,p.from);
    for(const d of b?.drops||[])if(!ad.has(keyD(d)))t=Math.min(t,d.at);
    for(const d of a?.drops||[])if(!bd.has(keyD(d)))t=Math.min(t,d.at);
    return t;
  }
  if(demo)try{
    const state=JSON.parse(localStorage.getItem(demoKey));
    if(state){wallet=state.wallet;books.set('local',state.book)}
  }catch{}
  // в демо-режиме (только localhost) покупки лежат под ключом local и действуют на своего игрока
  const book=u=>books.get(demo&&u&&u===host.uid?.()?'local':u);
  const own=()=>books.get(demo?'local':host.state().uid);
  const perks=()=>S.perks(own(),Date.now());
  const rerender=()=>{if(['sup','prog'].includes(host.state().page))host.rerender()};
  const info={
    pass:t('28 дней · 3 бомбы · задания дня и награды за уровни','28 days · 3 bombs · daily goals and level rewards'),
    command:t('Весь пропуск, 10 бомб, сразу пять уровней, корона, личный таймлапс и боевой отчёт.','Full pass, 10 bombs, five levels at once, a crown, a personal replay and battle report.'),
    upgrade:t('Ещё 7 бомб, пять уровней и всё, что даёт набор командующего, до конца текущего пропуска.','7 more bombs, five levels and everything in the Commander pack until your current pass expires.'),
    inf1:t('Энергия не тратится: крась без остановки','Energy isn\'t spent: paint non-stop'),
    inf2:t('Две минуты подряд. Включишь, когда захочешь','Two minutes in a row, whenever you like'),
    inf3:t('Три минуты подряд. Минута выходит дешевле всего','Three minutes in a row, the lowest price per minute'),
    e200:t('200 ударов. Тратятся, когда закончится обычная энергия','200 hits. Used when your normal energy runs out'),
    b10:t('Каждая берёт до 9 клеток','Each takes up to 9 tiles'),
    b35:t('Каждая берёт до 9 клеток','Each takes up to 9 tiles'),
    raid3:t('Боты отрывают край выбранной страны, до 60 клеток за набег','Bots tear off the edge of a country you choose, up to 60 tiles per raid'),
    lookav:t('22 аватарки, флаги 171 страны и цвет фона · навсегда. Или со званием «Сторонник»','22 avatars, 171 country flags and a background colour · forever. Or with the Supporter rank'),
    lookshow:t('Три награды и любимая цифра в карточке · навсегда. Или со званием «Знаменосец»','Three awards and a favourite stat on your card · forever. Or with the Standard-bearer rank'),
    lookmotto:t('До 40 знаков в карточке и рейтинге · навсегда. Или со званием «Покровитель»','Up to 40 characters on your card and in the ranking · forever. Or with the Patron rank'),
    lookcard:t('50 достопримечательностей, ещё 7 фонов и 5 рамок карточки · навсегда. Или со званием «Меценат»','50 landmarks, 7 more backgrounds and 5 frames for your card · forever. Or with the Benefactor rank'),
  };
  // донатные звания: описание даёт игра (те же бонусы, что в «Бустах»)
  for(let k=1;k<=5;k++)info['don'+k]=(host.donInfo&&host.donInfo(k))||t('30 дней','30 days');
  const labels={free:t('Бесплатно','Free'),paid:t('Пропуск','Pass'),coins:t('жетонов','tokens'),energy:t('энергии','energy'),bomb:t('бомбы','bombs'),frame:t('Рамка','Frame'),blast:t('Вспышка','Blast'),name:t('Золотое имя','Gold name'),medal:t('Медаль','Medal'),veteran:t('Ветеран фронта','Front veteran')};
  const goals={take:t('Взять клетки','Capture tiles'),back:t('Вернуть свои земли','Reclaim tiles'),defend:t('Ударить в зоне своей столицы','Strike in your capital zone'),hits:t('Ударить по клеткам','Hit tiles'),assist:t('Освободить родную клетку','Liberate a home tile'),
    more:t('Взять ещё больше клеток','Capture even more tiles'),quiz:t('Сыграть в «Угадай страну»','Play Guess the Country'),crate:t('Вскрыть ящик дня','Open the daily crate')};
  const errors={login:t('Войди через Google или Discord.','Sign in with Google or Discord.'),empty:t('В резерве столько нет.','You don’t have that many in reserve.'),limit:t('Дневной лимит исчерпан.','Daily limit reached.'),owned:t('Уже получено или есть более сильный бонус.','Already owned or covered by a better bonus.'),pending:t('Заверши или отмени прошлый заказ в разделе «Резерв».','Complete or cancel your previous order in Reserve.'),season:t('Сначала выбери страну, за которую играешь в этом сезоне.','First pick the country you play for this season.'),expired:t('До конца пропуска осталось меньше 36 минут.','Your pass ends in under 36 minutes.'),config:t('Оплата не настроена.','Payments are not configured.'),review:t('Платёж на проверке. Повторно платить не нужно.','Payment under review. Do not pay again.'),failed:t('Оплата ещё не подтвердилась. Проверь заказ в разделе «Резерв».','The payment is not confirmed yet. Check the order in Reserve.')};
  errors.tester=t('Оплата доступна только тестовому аккаунту.','Only the test account can make test payments.');
  errors.reconcile=t('Проверь предыдущий заказ в резерве.','Check your last order in Reserve.');
  errors.closed=t('Этот заказ уже закрыт. Проверь историю покупок.','That order is closed. Check your purchase history.');
  const limitLabel=()=>host.state().noLim?t('Бомбы и энергию можно тратить без дневного лимита','No daily limit on using bombs and energy'):!host.state().limitOn
    ?t('Лимит взрывов скоро включится','The blast limit starts soon'):capText;
  const badge=`<svg viewBox="0 0 96 96" class="pw-crest" aria-hidden="true"><path fill="#927039" d="M22 10h52v10h9v42H73v9H63v9H53v8H43v-8H33v-9H23v-9H13V20h9z"/><path fill="#f3cf81" d="M19 11h58v8h7v36H74v10H64v9H54v7H42v-7H32v-9H22V55H12V19h7z"/><path fill="#163762" d="M24 17h48v8h6v25H68v10H58v8H38v-8H28V50H18V25h6z"/><path fill="#ffdf96" d="M43 24h10v9h9v-6h8v20H26V27h8v6h9zm-17 27h44v5H26z"/></svg>`;
  const button=(act,txt,cls='',off=false)=>`<button type="button" class="pw-btn ${cls}" data-pw="${act}" ${off||busy?'disabled':''}>${txt}</button>`;
  // новое в магазине действует на карте с назначенной минуты: раньше неё не продаём то, что нельзя применить
  const opened=()=>demo||!host.shop2||host.shop2()<=Date.now();
  // за одно нажатие: сколько уйдёт из резерва
  const part=k=>Math.min(S.PART[k],wallet[k]||0);
  const minW=n=>en?n+(n===1?' minute':' minutes'):n+(n===1?' минуту':n<5?' минуты':' минут');
  const infOn=n=>t('Безлимит включён на ','Unlimited energy is on for ')+minW(n),infGo=n=>t('Включить ','Start ')+minW(n);
  const names={offers:t('Магазин','Shop'),reserve:t('Резерв','Reserve'),report:t('Отчёт','Report')};
  function canBuy(id){
    if(!demo&&!(endpoint&&pay.open)||!opened())return false;
    try{S.quote(id,wallet,own(),Date.now());return true}catch{return false}
  }
  function buy(id,cls=''){
    const a=perks(),owned=!!wallet.once[id]||a.ends[id];
    let label=price(id);
    if(owned&&/^don/.test(id)&&canBuy(id))label=t('Продлить · ','Extend · ')+price(id);
    else if(owned&&S.catalog[id].forever)label=t('Навсегда','Forever');
    else if(owned)label=a.ends[id]?t('До ','Until ')+date(a.ends[id]):t('Получено','Owned');
    else if(!canBuy(id)&&(pay.open||demo)&&opened())label=t('Включено','Included');
    return button('buy-'+id,label,cls,!canBuy(id));
  }
  function card(id){
    return `<div class="pw-item"><i>${host.lookIcon(id)}</i><div><b>${product(id)}</b><small>${info[id]}</small></div>${buy(id)}</div>`;
  }
  // плитка «Для боя»: крупно — сколько, мелко — что даёт
  const INF='<svg viewBox="0 0 24 24"><path d="M12 12c-2-3-3.500-4-5.500-4a4 4 0 0 0 0 8c2 0 3.500-1 5.500-4zm0 0c2 3 3.500 4 5.500 4a4 4 0 0 0 0-8c-2 0-3.500 1-5.500 4z"/></svg>';
  const RAID='<svg viewBox="0 0 24 24"><path d="M5 3l11 11M4 15l5 5M3 21l3.500-3.500M19 3L8 14M20 15l-5 5M21 21l-3.500-3.500"/></svg>';
  const iconOf=x=>x.inf?INF:x.raids?RAID:host.icons()[x.bombs?'bomb':'ration'];
  function tile(id){
    const x=S.catalog[id],big=x.inf?x.inf+' '+t('мин','min'):'×'+(x.raids||x.bombs||x.energy),name=x.inf?t('Безлимит','Unlimited'):x.raids?t('Набеги ботов','Bot raids'):x.bombs?t('Бомбы','Bombs'):t('Энергия','Energy');
    return `<div class="pw-tile${x.inf?' inf':''}"><i aria-hidden="true">${iconOf(x)}</i><b>${big}</b><span>${name}</span><small>${info[id]}</small>${buy(id)}</div>`;
  }
  function rank(k){
    const L=host.donPerks(k),top=L.filter(x=>/^\+\d/.test(x)),rest=L.filter(x=>!top.includes(x));
    return `<div class="pw-rank"><div><b>${host.donStar(k)} ${product('don'+k)}</b>${buy('don'+k)}</div><p>${top.map(esc).join('. ')}.</p><small>${rest.map(esc).join(' · ')}</small></div>`;
  }
  // до старта «Битвы за Европу» честно предупреждаем: неиспользованное к её началу ждёт конца турнира
  const EU_GO=Date.UTC(2027,0,3,17),euHold=()=>Date.now()<EU_GO?`<p class="pw-note"><b>${t('Что не применишь до старта Битвы за Европу (','Whatever you have not used before the Battle for Europe starts (')}${new Date(EU_GO).toLocaleString(en?'en-GB':'ru-RU',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})}${t('), будет ждать в резерве до её конца.',') waits in Reserve until it ends.')}</b></p>`:'';
  function offers(a){
    const pack=a.tier===1?'upgrade':'command',first=!wallet.once?.first&&!wallet.once?.start;
    const jump=[['fight',t('Для боя','Battle')],['pass',t('Пропуск','Pass')],['ranks',t('Звания','Ranks')],['look',t('Вид','Style')]];
    return `<div class="pw-jump" role="group" aria-label="${t('Разделы магазина','Shop sections')}">${jump.map(([k,l])=>button('go-'+k,l)).join('')}</div>
    <div id="pws-fight">${first?`<section class="pw-pass pw-first"><small>${t('ОДИН РАЗ НА АККАУНТ','ONCE PER ACCOUNT')}</small><h3>${product('start')}</h3><ul><li><b>10</b> ${t('бомб','bombs')}</li><li><b>100</b> ${t('энергии','energy')}</li><li><b>1</b> ${t('минута безлимита','unlimited minute')}</li></ul>${buy('start','gold')}</section>`:''}
    <h4>${t('Для боя','For battle')}</h4>
    <div class="pw-grid g3">${['inf1','inf2','inf3'].map(tile).join('')}</div>
    <div class="pw-grid">${['e200','raid3','b10','b35'].map(tile).join('')}</div>
    <p class="pw-note">${t('Всё лежит в резерве, пока сам не применишь, и не сгорает между сезонами.','Everything waits in Reserve until you use it and carries over between seasons.')}</p>${euHold()}</div>
    <div id="pws-pass"><h4>${t('Сезонный пропуск','Season pass')}</h4>
    <section class="pw-pass">
      ${badge}<small>PIXEL WAR &nbsp; / &nbsp; ${t('28 ДНЕЙ','28 DAYS')}</small>
      <h3>${product(a.tier===2?'command':'pass')}</h3>
      <p>${a.tier===2?info.command:info.pass}</p>
      <p>${t('30 уровней, золотая рамка и дополнительные награды. Чтобы открыть все уровни, нужно около 12 дней игры.','30 levels, gold frame and extra rewards. Unlocking every level takes about 12 days of play.')}</p>
      ${a.tier?`<button type="button" class="pw-btn gold" data-open="prog">${t('Прогресс и награды · до ','Progress and rewards · until ')+date(a.until)}</button>`:buy('pass','gold')}
    </section>
    ${a.tier===2?'':`<section class="pw-command"><div><b>${product(pack)}</b> ${buy(pack,'ink')}</div><p>${info[pack]} ${a.tier===1?date(a.until):t('Срок 28 дней.','Valid for 28 days.')}</p></section>`}</div>
    <div id="pws-ranks"><h4>${t('Донатные звания · 30 дней','Supporter ranks · 30 days')}</h4>
    <p class="pw-note">${t('Бонусы прибавляются ко всему, что ты заработал игрой, даже если там уже максимум.','The bonuses are added to everything you earned by playing, even if you are already at the maximum.')}</p>
    ${host.eum&&host.eum()?`<p class="pw-note pw-shut">${t('В турнире «Битва за Европу» условия у всех равные: звание не добавляет энергию, скорость и бомбы. Прибавка снова заработает на карте мира.','In the Battle for Europe everyone plays on equal terms: a rank adds no energy, speed or bombs. The bonus works again on the world map.')}</p>`:''}
    ${[1,2,3,4,5].map(rank).join('')}</div>
    <div id="pws-look"><h4>${t('Оформление профиля · навсегда','Profile style · forever')}</h4>
    <p class="pw-note">${t('Меняет только вид карточки, на бой не влияет.','Changes how your card looks. No effect in battle.')} <button type="button" class="linkbtn" data-x="look">${t('Примерить','Try it on')}</button></p>
    ${['lookav','lookshow','lookmotto','lookcard'].map(card).join('')}</div>
    <p class="pw-note">${t('Разовые платежи в USD без автопродления.','One-time USD payments. No automatic renewal.')} ${limitLabel()}.</p>`;
  }
  function rewardText(pair){
    const [k,n]=pair;
    if(k==='bomb')return n+' × '+t('бомба','bomb');
    return (['coins','energy'].includes(k)?'+'+n+' ':'')+labels[k];
  }
  // Прогресс живёт отдельно от магазина: полоса уровня сверху экрана и своё окно
  function levelState(){
    const g=host.state();if(!g.bag||!g.ready)return null;
    const a=perks(),p=g.bag.pass,{level}=S.track(p,Date.now(),a),max=level>=30;
    return {level,max,xp:max?100:p.xp%100,total:p.xp+(a.tier===2?500:0),count:Math.max(0,level-p.free)+(a.tier?Math.max(0,level-p.paid):0),end:p.end};
  }
  const rewardIcon=k=>host.icons()[{bomb:'bomb',energy:'ration',coins:'coins'}[k]]||'<b class="pw-star">★</b>';
  function progress(g,a){
    const v=levelState();if(!v)return t('Загрузка…','Loading…');
    const p=g.bag.pass,{level,count}=v;
    const cell=(i,k)=>{
      const [kind,n]=S.reward(i+1,k==='paid',i+1<=(p.lg||0)),got=i<p[k],open=i<level&&!got&&(k==='free'||a.tier),lock=k==='paid'&&!a.tier;
      return `<span class="${got?'done':open?'ready':lock?'lock':''}">${got?'<b class="pw-ok">✓</b>':rewardIcon(kind)}<em>${rewardText([kind,n])}</em></span>`;
    };
    return `<section class="pw-command pw-lvl"><div><b>${t('Уровень ','Level ')}${level} / 30</b><span>${t('до ','until ')}${date(p.end)}</span></div>
      <div class="pw-bar"><i style="width:${v.xp}%"></i></div>
      <p>${v.max?t('Все уровни открыты','All levels unlocked'):v.xp+' / 100 · '+t('до уровня ','to level ')+(level+1)}</p>
      ${v.max||g.unlim?'':`<p class="pw-note">${t('За удары сегодня: ','From hits today: ')}<b>${Math.min(p.hx||0,p.hm||S.HIT_DAY)} / ${p.hm||S.HIT_DAY}</b>${(p.hx||0)>=(p.hm||S.HIT_DAY)?t(' · на сегодня всё, дальше задания дня',' · done for today, daily missions still count'):''}</p>`}
      ${button('claim',count?t('Забрать награды','Collect rewards')+' · '+count:t('Все награды забраны','All rewards collected'),'wide '+(count?'gold blink':''),!count)}</section>
      ${a.tier?'':`<section class="pw-command"><div><b>${product('pass')}</b> ${button('tab-offers',t('Подробнее','Details'),'ink')}</div><p>${t('Открывает второй ряд наград, в том числе за уже пройденные уровни.','Unlocks the second row of rewards, including for the levels you already passed.')}</p></section>`}
      <h4>${t('Задания дня','Daily missions')} · +35</h4>
      ${Object.keys(S.goals).map(k=>{
        // про защиту — только когда есть что защищать; иначе показываем замену
        const d=p.daily,alt=S.swaps[k],own=[k,S.goals[k]],hit=q=>(d[q[0]]||0)>=q[1],can=k==='defend'?g.capital:g.lost;
        const [id,n]=!alt?own:hit(own)?own:hit(alt)?alt:can?own:alt,ok=(d[id]||0)>=n;
        return `<div class="pw-line${ok?' ok':''}"><span>${id==='quiz'&&!ok?`<button type="button" class="linkbtn" data-qz="open">${goals[id]}</button>`:goals[id]}</span><b>${ok?'✓':(d[id]||0)+' / '+n}</b></div>`;
      }).join('')}
      ${g.lost||g.capital?'':`<p class="pw-note">${t('Твоя земля цела, поэтому заданий на её защиту сегодня нет.','Your home land is whole, so there are no missions to defend it.')}</p>`}
      <p class="pw-note">${g.unlim?`<b>${t('Включён безлимит:','Unlimited mode is on:')}</b> ${t('задания дня засчитываются, а очков за отдельные удары и захваты нет.','daily missions count, but single hits and captures give no progress.')}`:t('За удар по клетке +2 к прогрессу, за захват +3, до 75 в день. Задание дня даёт +35. Все 30 уровней — примерно 12 дней игры.','Each tile hit gives +2 progress and each capture +3, up to 75 a day. A daily mission gives +35. All 30 levels take about 12 days of play.')} ${t('Новые задания появляются в 00:00 UTC. Энергию за награды выдаём сухпайками по 10, лишнее не пропадёт.','New missions appear at 00:00 UTC. Reward energy comes as rations of 10, and nothing is lost.')}</p>
      <h4>${t('Награды за уровни','Level rewards')}</h4>
      <div class="pw-track"><b>№</b><b>${labels.free}</b><b>${labels.paid}</b>
      ${Array.from({length:30},(_,i)=>`<b class="${i<level?'done':''}${i===level-1?' now':''}">${i+1}</b>`+cell(i,'free')+cell(i,'paid')).join('')}</div>`;
  }
  // «Угадай страну» и ящик дня засчитываются сами, даже если сделаны раньше, чем открыт прогресс
  function mark(done){
    const g=host.state();if(!g.bag||!g.ready)return;
    const p=g.bag.pass,a=perks();S.track(p,Date.now(),a);
    // счёт за день берём из послужного списка: всё, что взято сегодня, должно быть и в заданиях
    const d=p.daily,gap=(n,k)=>Math.max(0,Math.min(n,k==='more'?S.swaps.back[1]:S.goals[k])-(d[k]||0));
    const add={take:gap(done.taken,'more'),back:gap(done.back,'back'),hits:gap(done.hits,'hits')};
    for(const k of ['quiz','crate'])if(done[k]&&!d[k])add[k]=1;
    if(Object.values(add).some(Boolean)){S.advance(p,add,Date.now(),a,true);host.save();rerender()}
  }
  function progressView(){
    return `<div class="pw-wrap">${busy||notice?`<div class="pw-status" role="status">${esc(busy?t('Подожди…','Please wait…'):notice)}</div>`:''}${progress(host.state(),perks())}</div>`;
  }
  function inventory(g,a){
    const spent=g.player?.storeDay===S.iso(Date.now())?g.player.storeCount:0,more=button('tab-offers',t('Купить','Buy'));
    return `<section class="pw-command"><b>${t('Резерв аккаунта','Account reserve')}</b>
      <p>${t('Резерв не сгорает между сезонами. То, что ты отправишь на карту, действует до конца сезона. Сначала тратятся обычные энергия и бомбы.','The reserve does not expire between seasons. What you send to the map lasts until the season ends. Normal energy and bombs are used first.')}</p>
      <div class="pw-item"><i>${INF}</i><div><b>${t('Безлимит','Unlimited')} · ${wallet.inf||0} ${t('мин','min')}</b><small>${host.infLeft&&host.infLeft()?t('Идёт, ещё ','Running, ')+Math.ceil(host.infLeft()/60000)+t(' мин',' min left'):t('Начнётся сразу, как включишь','Starts as soon as you switch it on')}</small></div>${wallet.inf?button('use-inf',t('Включить ','Start ')+part('inf')+t(' мин',' min'),'ink',!g.active||!opened()):more}</div>
      <div class="pw-item"><i>${RAID}</i><div><b>${t('Набеги ботов','Bot raids')} × ${(wallet.raids||0)+(g.inventory.raids||0)}</b><small>${t('Выбери страну, и боты нападут через минуту','Pick a country and bots attack in a minute')}</small></div>${(wallet.raids||0)+(g.inventory.raids||0)?button('raid-open',t('Выбрать цель','Pick a target'),'ink',!g.active||!opened()):more}</div>
      ${['bombs','energy'].map(k=>`<div class="pw-item"><i>${host.icons()[k==='bombs'?'bomb':'ration']}</i><div><b>${k==='energy'?t('Энергия','Energy'):t('Бомбы','Bombs')} × ${wallet[k]}</b><small>${t('На карте','On map')} +${g.inventory[k]}</small></div>
      ${wallet[k]?button('use-'+k,t('В бой +','Deploy +')+part(k),'ink',!g.active):more}</div>`).join('')}
      <p>${limitLabel()}${g.limitOn?' · '+spent+'/'+S.LIMIT:''}</p></section>
      ${g.st?`<div class="pw-line">${t('Запас энергии','Energy cap')} <b>${g.max()}</b></div><div class="pw-line">${t('1 энергия копится за','1 energy refills in')} <b>${(g.interval()/1000).toFixed(1)} ${t('с','s')}</b></div>`:''}
      ${Object.entries(a.ends).map(([id,end])=>`<div class="pw-line">${product(id)} <b>${S.catalog[id]?.forever?t('навсегда','forever'):date(end)}</b></div>`).join('')}
      ${wallet.pending?button('verify',t('Проверить заказ','Check order'),'ink')+button('cancel',t('Отменить неоплаченный заказ','Cancel unpaid order')):''}
      <h4>${t('Последние покупки','Recent purchases')}</h4>
      ${wallet.history.map(o=>`<div class="pw-line"><span>${date(o.t)} · ${product(o.id)}</span><b>${demo?'DEMO · ':''}$${(o.price/100).toFixed(2)}</b></div>`).join('')||t('Покупок пока нет.','No purchases yet.')}`;
  }
  function report(g,a){
    const p=g.bag?.pass||{}, stats=g.st?.stats||{};
    const medals=[p.medal&&t('Медаль сезона','Season medal'),p.veteran&&labels.veteran,p.defender&&t('Защитник столицы','Capital defender'),p.counter&&t('Мастер контратаки','Counterattack master'),p.last&&t('Последний рубеж','Last stand'),p.expert&&t('Легенда сезона','Season legend'),p.europe&&t('Завоеватель Европы','Conqueror of Europe')].filter(Boolean);
    return `<section class="pw-pass"><small>PIXEL WAR &nbsp; / &nbsp; ${t('СЕЗОН','SEASON')} ${g.season?.n||1}</small>
      <h3>${esc(g.country?.n||t('Наблюдатель','Spectator'))}</h3>
      <p>${a.tier===2?'♛ '+product('command'):a.tier?product('pass'):t('Боевой отчёт','Battle report')}</p>
      ${['captured','retaken','hits','bombs'].map((k,i)=>`<div class="pw-line"><span>${[t('Захвачено','Captured'),t('Возвращено','Reclaimed'),t('Ударов','Hits'),t('Взрывов','Blasts')][i]}</span><b>${stats[k]||0}</b></div>`).join('')}</section>
      ${a.tier?`<div class="pw-line">${t('Точность захвата','Capture rate')}<b>${Math.round(100*(stats.painted||0)/Math.max(1,stats.hits||0))}%</b></div>
      <div class="pw-line">${t('Рекорд за сутки','Daily record')}<b>${g.bag?.tot?.best||0}</b></div>`:''}
      <h4>${t('Личные знаки','Your badges')}</h4>
      <p>${medals.length?medals.map(m=>'✦ '+m).join(' · '):t('Защити зону столицы, чтобы получить первый знак.','Defend your capital zone to earn a badge.')}</p>
      ${a.tier===2?`<canvas class="pw-map" width="640" height="360" hidden></canvas>
      ${button('replay',t('Мои захваты · таймлапс','My captures · replay'),'wide',!p.cells?.length||p.mapStart!==g.season?.start)}
      ${button('export',t('Скачать отчёт PNG','Save report PNG'),'wide ink')}`:button('tab-offers',t('Личный таймлапс с набором командующего','Get Commander for personal replay'),'wide')}
      ${a.tier===2||a.don>=5?`<h4>${t('Личный флаг','Personal flag')}</h4><div class="pw-flags">${['navy','amber','green'].map((k,i)=>button('flag-'+k,(p.flag||'navy')===k?'✓':'⚑',k)).join('')}</div>`:''}`;
  }
  function view(){
    const a=perks(),g=host.state();
    if(!walletOn&&lastDb&&lastU&&endpoint&&window.PIXWAR_AUTH?.member?.())subscribeWallet();
    const disclaimer=demo?t('Демо · деньги не списываются','Demo · no real charges'):!pay.open?t('Оплата скоро откроется','Payments open soon'):pay.live?t('Stripe Checkout · цены в USD','Stripe Checkout · prices in USD'):t('Тестовый Stripe · без списаний','Stripe test · no real charges');
    return `<div class="pw-wrap">
    <div class="pw-tabs">${Object.entries(names).map(([k,label])=>button('tab-'+k,label,tab===k?'chosen':'')).join('')}</div>
    <div class="pw-status" role="status">${esc(busy?t('Подожди…','Please wait…'):notice||disclaimer)}</div>
    ${tab==='reserve'?inventory(g,a):tab==='report'?report(g,a):offers(a)}
    ${notice?`<small>${disclaimer}</small>`:''}
    <p class="pw-law"><a href="terms/" target="_blank" rel="noopener">${t('Условия и возврат','Terms and refunds')}</a> · <a href="privacy/" target="_blank" rel="noopener">${t('Конфиденциальность','Privacy')}</a> · <a href="mailto:support@pixelwargame.com">support@pixelwargame.com</a></p></div>`;
  }
  function collect(){
    const g=host.state(); if(!g.ready||!g.bag)return;
    const p=g.bag.pass;
    const rewards=S.claim(p,Date.now(),perks()),sum={};
    for(const [k,n] of rewards){
      sum[k]=(sum[k]||0)+n;
      if(k==='coins')g.bag.coins+=n;
      else if(k==='bomb')g.bag.it.bomb+=n;
      else if(k==='energy'){
        p.spare=(p.spare||0)+n;
        g.bag.it.ration+=Math.floor(p.spare/10);p.spare%=10;
      }else p[k]=true;
    }
    host.save();if(!rewards.length)return;
    const got=Object.entries(sum).map(rewardText).join(', ');
    notice=t('Получено: ','Received: ')+got;host.toast(notice,false,5000);if(host.cheer)host.cheer();
  }
  function name(u,label){
    const a=S.perks(book(u),Date.now());
    const ownPass=u&&u===host.state().uid?host.state().bag?.pass:null;
    if(!a.tier&&!ownPass?.name)return '';
    const icon=a.tier===2?'♛':ownPass?.veteran?'✦':'★';
    return `<span class="pw-honor" title="${(ownPass?.veteran?labels.veteran+' · ':'')+product(a.tier===2?'command':'pass')}">${icon} ${label}</span>`;
  }
  function move(stats,res,op,free){
    const g=host.state(),p=g.bag.pass,a=perks();
    S.advance(p,stats,Date.now(),a,free);
    if(free)return;
    if(stats.defend)p.defender=true;
    if(p.daily.back>=5)p.counter=true;
    if(g.territory<=10&&stats.take)p.last=true;
    if(g.st.stats.painted>=1000)p.expert=true;
    if(p.mapStart!==g.season.start){p.cells=[];p.mapStart=g.season.start;p.euro=0}
    for(const i of res.taken){
      const lat=Math.floor(i/g.cols),lon=i%g.cols;
      if(lon>=590&&lon<=765&&lat>=70&&lat<=244&&g.isCapital(i))p.euro=(p.euro||0)+1;
      p.cells.push(i);
    }
    if(p.euro>=3)p.europe=true;
    if(p.cells.length>3000)p.cells.splice(0,p.cells.length-3000);
    if((a.tier||p.blast)&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
      const [x,y]=host.point(res.list[0]);
      const el=document.createElement('span');
      el.className='pw-flash'+(op==='area'?' blast':'')+(a.tier===2?' royal':'');
      el.style.left=x+'px';el.style.top=y+'px';
      document.body.appendChild(el);setTimeout(()=>el.remove(),850);
    }
  }
  function replay(){
    const cv=document.querySelector('.pw-map'),g=host.state(),p=g.bag.pass;
    if(!cv||!p.cells?.length||p.mapStart!==g.season.start)return;
    const ctx=cv.getContext('2d'),cells=p.cells.slice(),n=g.cols;
    const xs=cells.map(i=>i%n),ys=cells.map(i=>Math.floor(i/n)),x0=Math.min(...xs),y0=Math.min(...ys);
    const x1=Math.max(...xs),y1=Math.max(...ys);
    const step=Math.min(22,590/(x1-x0+4),308/(y1-y0+4)),w=cv.width,h=cv.height;
    const ox=w/2-(x0+x1+1)*step/2,oy=h/2-(y0+y1+1)*step/2;
    cv.hidden=false;
    ctx.fillStyle='#bad8e5';ctx.fillRect(0,0,w,h);
    for(let y=Math.max(0,Math.floor(-oy/step));y<Math.min(g.rows,(h-oy)/step);y++){
      for(let x=Math.max(0,Math.floor(-ox/step));x<Math.min(n,(w-ox)/step);x++){
        const id=g.orig[y*n+x];if(!id||id===255)continue;
        ctx.fillStyle=['#e6e5d6','#dee6dc','#ebe0d0'][id%3];
        ctx.fillRect(ox+x*step,oy+y*step,Math.max(1,step-.4),Math.max(1,step-.4));
      }
    }
    const start=performance.now(),run=++playing;let index=0;
    function frame(ms){
      if(run!==playing||!cv.isConnected)return;
      const count=Math.ceil(Math.min(1,(ms-start)/4200)*cells.length);
      while(index<count){const i=cells[index++];ctx.fillStyle='#1956a2';ctx.fillRect(ox+i%n*step,oy+Math.floor(i/n)*step,Math.max(2,step-.4),Math.max(2,step-.4))}
      ctx.fillStyle='#182a42';ctx.fillRect(10,10,166,35);ctx.fillStyle='#fff';ctx.font='bold 18px sans-serif';ctx.fillText(index+' / '+cells.length,24,34);
      if(index<cells.length)requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  function download(){
    const g=host.state(),cv=document.createElement('canvas'),ctx=cv.getContext('2d'),p=g.bag.pass;
    cv.width=1080;cv.height=1350;
    ctx.fillStyle='#f6f5ee';ctx.fillRect(0,0,1080,1350);
    ctx.fillStyle='#153865';ctx.fillRect(0,0,1080,510);
    ctx.fillStyle='#ffd885';ctx.font='bold 40px sans-serif';ctx.fillText('PIXEL WAR    /    '+t('СЕЗОН ','SEASON ')+g.season.n,72,102);
    ctx.fillStyle='#fff';ctx.font='bold 86px sans-serif';ctx.fillText(g.country.n,70,260,935);
    ctx.font='bold 52px sans-serif';ctx.fillText('♛ '+(window.PIXWAR_AUTH?.name?.()||t('Командующий','Commander')),72,370,940);
    ctx.fillStyle={navy:'#5d9ade',green:'#50b997',amber:'#eeb451'}[p.flag||'navy'];ctx.fillRect(72,431,936,16);
    ctx.fillStyle='#153865';ctx.font='bold 52px sans-serif';
    for(const [i,k] of ['captured','retaken','hits','bombs'].entries()){
      const y=658+i*144;ctx.textAlign='left';ctx.fillText([t('Захвачено','Captured'),t('Возвращено','Reclaimed'),t('Ударов','Hits'),t('Бомб','Bombs')][i],72,y);
      ctx.textAlign='right';ctx.fillText(g.st.stats[k]||0,1008,y);ctx.fillRect(72,y+34,936,2);
    }
    ctx.font='bold 34px monospace';ctx.fillText(S.iso(Date.now()),1008,1270);
    const a=document.createElement('a');a.download='Pixel-War-'+g.season.n+'.png';a.href=cv.toDataURL();a.click();
  }
  // один и тот же запрос после обрыва связи отправляется с тем же номером — сервер не выполнит его дважды
  function retryId(k){try{const m=JSON.parse(sessionStorage.getItem('pw-retry')||'{}');if(!m[k]){m[k]=crypto.randomUUID();sessionStorage.setItem('pw-retry',JSON.stringify(m))}return m[k]}catch{return crypto.randomUUID()}}
  function dropRetry(k){try{const m=JSON.parse(sessionStorage.getItem('pw-retry')||'{}');delete m[k];sessionStorage.setItem('pw-retry',JSON.stringify(m))}catch{}}
  async function request(route,body){
    if(!endpoint||new URL(endpoint).protocol!=='https:')throw Error('config');
    if(!window.PIXWAR_AUTH?.member()){window.PIXWAR_AUTH?.gate({reason:'pay'});throw Error('login')}
    const token=await window.PIXWAR_AUTH.checkoutToken();
    const res=await fetch(endpoint+'/'+route,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(25000)});
    const result=await res.json();
    if(!res.ok)throw Error(result.error||'failed');
    return result;
  }
  async function verify(order,cancel){
    if(!order)return;
    const result=await request('verify',{order,cancel});
    tab='reserve';
    notice=({paid:t('Оплата прошла, всё начислено.','Payment received, everything has been added.'),pending:t('Ждём, пока Stripe подтвердит оплату.','Waiting for Stripe to confirm the payment.'),expired:t('Заказ отменён или истёк.','Order cancelled or expired.'),review:errors.review})[result.status]||errors.failed;
  }
  function updateDemo(change){
    const w=structuredClone(wallet),b=structuredClone(book('local')||S.empty('local'));
    change(w,b);
    localStorage.setItem(demoKey,JSON.stringify({wallet:w,book:b}));
    wallet=w;books.set('local',b);host.changed();
  }
  async function action(act){
    const [verb,k]=act.split('-'),g=host.state();
    if(verb==='tab'){tab=k;if(host.state().page!=='sup')host.open();const body=document.querySelector('#sbody');if(body)body.scrollTop=0;return}
    if(verb==='go'){document.querySelector('#pws-'+k)?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});return}
    if(act==='raid-open'){host.raid();return}
    if(act==='claim')return collect();
    if(verb==='flag'&&g.bag?.pass&&(perks().tier===2||perks().don>=5)&&['navy','amber','green'].includes(k)){g.bag.pass.flag=k;host.save();return}
    if(verb==='buy'){
      if(!canBuy(k)){host.toast(!opened()?t('Новый магазин вот-вот откроется','The new shop opens very soon'):pay.open?t('Сейчас это купить нельзя','This can’t be bought right now'):t('Оплата скоро откроется','Payments open soon'),true,4000);return}
      if(demo){
        updateDemo((w,b)=>{const now=Date.now();S.grant(w,b,S.quote(k,w,b,now),now)});
        notice=t('Демо · получено · ','Demo · received · ')+product(k);
        const x=S.catalog[k];if(x.bombs||x.energy||x.inf||x.raids)tab='reserve';
        return;
      }
      if(!g.live||!window.PIXWAR_AUTH?.member()){window.PIXWAR_AUTH?.gate({reason:'pay'});throw Error('login')}
      if(!readyForPayments)throw Error('config');
      host.toast(t('Открываю страницу оплаты…','Opening the payment page…'),false,6000);
      if(wallet.pending){
        // ушёл со страницы Stripe без оплаты: прежний заказ закрываем и сразу открываем новый (оплаченный сервер не отменит)
        const status=await request('verify',{order:wallet.pending,cancel:true});
        if(status.status==='paid'||status.status==='review'){
          tab='reserve';
          notice=status.status==='paid'?t('Предыдущий заказ оплачен.','Previous order paid.'):errors.review;
          return;
        }
      }
      const order=()=>request('checkout',{id:k,nonce:retryId('buy-'+k),live:pay.live});
      let result;
      // прежний заказ отменён или истёк: его номер больше не годится, берём новый
      try{result=await order()}catch(e){if(e.message!=='closed')throw e;dropRetry('buy-'+k);result=await order()}
      dropRetry('buy-'+k);
      if(new URL(result.url).origin!=='https://checkout.stripe.com')throw Error('failed');
      location.assign(result.url);return;
    }
    if(verb==='use'){
      await deploy(k);
      if(k==='inf')host.close?.(); // панель убираем: время уже идёт, пора красить
      notice=k==='inf'?t('Безлимит включён.','Unlimited energy is on.'):t('Готово, всё уже на карте.','Done, everything is on the map.');
    }
    if(act==='cancel'||act==='verify')await verify(wallet.pending,act==='cancel');
    if(act==='export'&&perks().tier===2)download();
  }
  // передать порцию резерва в идущий сезон
  async function deploy(k){
    const g=host.state();if(!g.active)throw Error('season');
    if(demo){updateDemo((w,b)=>S.redeem(w,b,k,g.season,Date.now()));return}
    const n='use-'+k+'-'+g.season.start;
    await request('use',{kind:k,start:g.season.start,nonce:retryId(n)});dropRetry(n);
  }
  async function perform(task){
    if(busy)return;
    busy=true;notice='';rerender();
    try{await task()}catch(e){notice=errors[e.message]||errors.failed;host.toast(notice,true,6000)}
    finally{busy=false;rerender()}
  }
  document.addEventListener('click',e=>{
    const btn=e.target.closest('[data-pw]');
    if(!btn||btn.disabled||busy)return;
    e.preventDefault();
    if(btn.dataset.pw==='replay'){replay();return}
    perform(()=>action(btn.dataset.pw));
  });
  function watch(db,u){
    for(const off of unsubs)try{off()}catch{}
    unsubs=[];
    if(demo||!db){markReady();return}
    const timer=setTimeout(markReady,8000);
    try{unsubs.push(db.collection('shopEffectsV1').onSnapshot(snapshot=>{
      let from=Infinity;
      for(const row of snapshot.docChanges()){
        if(row.type==='removed'){if(books.has(row.doc.id)){from=Math.min(from,earliest(books.get(row.doc.id),null));books.delete(row.doc.id)}continue}
        const d=row.doc.data();
        if(d?.u!==row.doc.id||!Array.isArray(d.periods)||!Array.isArray(d.drops))continue;
        const old=books.get(d.u);
        if(JSON.stringify(old)!==JSON.stringify(d)){from=Math.min(from,earliest(old,d));books.set(d.u,d)}
      }
      const first=!effectsReady;clearTimeout(timer);markReady();
      if(!first&&from<Infinity)host.changed(from);else if(first&&books.size)host.changed(-Infinity);
    },()=>{clearTimeout(timer);markReady()}))}catch{clearTimeout(timer);markReady()}
    lastDb=db;lastU=u;walletOn=false;probe(u);
    if(!u||!endpoint||!window.PIXWAR_AUTH?.member?.())return;
    subscribeWallet();
  }
  function subscribeWallet(){
    walletOn=true;
    try{unsubs.push(lastDb.doc('shopWalletV1/'+lastU).onSnapshot(doc=>{
      wallet=doc.exists?doc.data():S.initial();readyForPayments=true;rerender();inboxTick();
    },()=>{readyForPayments=false;rerender()}))}catch{}
  }
  // отпечаток всех покупок, которые успели подействовать к моменту t: снимок карты годится, только если он тот же
  const sig=t=>{const L=[];for(const [u,b] of books){for(const p of b?.periods||[])if(p.from<t)L.push(u+'|'+p.k+'|'+p.from+'|'+Math.min(p.to,t));for(const d of b?.drops||[])if(d.at<t)L.push(u+'|'+[d.kind,d.qty,d.at,d.start,d.n].join('|'))}return L};
  const whenReady=fn=>{if(effectsReady)fn();else waiters.push(fn)};
  // для проверок: подложить книгу эффектов игрока
  function inject(u,b){const old=books.get(u);if(b)books.set(u,b);else books.delete(u);host.changed(earliest(old,b))}
  // ---------- окно «Ты купил…»: появляется, пока покупка не принята, даже если вкладку закрыли сразу после оплаты ----------
  let box=null,boxT=0,boxSince=0;const boxDone=new Set();
  const bombsTxt=n=>n+' '+t(n%10===1&&n%100!==11?'бомба':n%10>1&&n%10<5&&(n%100<10||n%100>20)?'бомбы':'бомб',n===1?'bomb':'bombs');
  const nextBuy=()=>(wallet.inbox||[]).find(x=>x&&S.catalog[x.id]&&!boxDone.has(x.k));
  function inboxTick(){
    clearTimeout(boxT);if(box||demo)return;
    const it=nextBuy();if(!it){boxSince=0;return}
    boxSince=boxSince||Date.now();
    // ждём, пока загрузится карта и закроются викторина, ящик и вход
    if((!host.state().active&&Date.now()-boxSince<12000)||document.querySelector('#quiz,#namebox,#chestov:not([hidden])')){boxT=setTimeout(inboxTick,700);return}
    showBuy(it);
  }
  function showBuy(it){
    const item=S.catalog[it.id],g=host.state(),now=item.bombs||item.energy,later=!now&&(item.inf||item.raids),stuff=now||later,icon=/^look/.test(it.id)?host.lookIcon(it.id):/^don/.test(it.id)?(host.donStar?host.donStar(Number(it.id.slice(3))):'★'):stuff?iconOf(item):'★';
    const got=[item.bombs?'+'+bombsTxt(item.bombs):'',item.energy?'+'+item.energy+' '+t('энергии','energy'):'',item.inf?t('безлимит на ','unlimited for ')+item.inf+t(' мин',' min'):''].filter(Boolean).join(' · ');
    const el=box=document.createElement('div');el.id='pwbuy';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-labelledby','pwbuyh');
    el.innerHTML=`<div class="pwb"><small>${t('Оплата прошла','Payment received')}</small><i>${icon||'★'}</i><h2 id="pwbuyh">${t('Ты купил: ','You bought: ')}${product(it.id)}</h2>${got&&(it.id==='first'||it.id==='start')?`<b class="pwn">${got}</b>`:''}
      <p>${!stuff?t('Уже действует. Спасибо за поддержку!','Already active. Thank you for the support!'):!g.active?t('Сезон сейчас не идёт. Покупка подождёт в резерве.','No season is running. Your purchase will wait in Reserve.'):item.inf&&later?t('Включи, когда будешь готов. Пока он идёт, энергия не тратится. Время идёт, даже если выйти из игры.','Switch it on when you are ready. While it runs, your energy isn’t spent. The clock keeps going even if you leave the game.'):item.raids?t('Выбери страну, и через минуту боты отрежут у неё край. Можно и позже, из резерва.','Pick a country and in a minute bots will cut into it. You can also do it later from Reserve.'):item.inf?t('Бомбы и энергия сразу появятся на карте, а безлимит подождёт в резерве.','Bombs and energy appear on the map right away; the unlimited time waits in Reserve.'):t('Прими, и они сразу появятся на карте. Действуют до конца сезона.','Accept and they appear on the map right away. Valid until the season ends.')}</p>
      <p class="pwe" role="alert"></p><button type="button" class="btn gold" data-pwb="ok">${!later||!g.active?t('Принять','Accept'):item.inf?infGo(Math.min(item.inf,S.PART.inf)):t('Выбрать цель','Pick a target')}</button>${stuff&&g.active?`<button type="button" class="btn" data-pwb="keep">${t('Оставить в резерве','Keep in Reserve')}</button>`:''}</div>`;
    document.body.append(el);setTimeout(()=>el.querySelector('[data-pwb=ok]')?.focus({preventScroll:true}),50);
    el.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Tab'){const f=[...el.querySelectorAll('button')],i=f.indexOf(document.activeElement);e.preventDefault();f[(i+(e.shiftKey?-1:1)+f.length)%f.length].focus()}});
    el.addEventListener('click',async e=>{
      const b=e.target.closest('[data-pwb]');if(!b||b.disabled)return;
      const keep=b.dataset.pwb==='keep'||!now||!g.active,go=later&&g.active&&b.dataset.pwb==='ok',all=el.querySelectorAll('button');all.forEach(x=>x.disabled=true);el.querySelector('.pwe').textContent='';
      try{
        const r=await request('accept',{order:it.k,start:host.state().season?.start||0,keep});
        boxDone.add(it.k);el.remove();box=null;boxSince=0;
        if(host.cheer)host.cheer();
        const n=[r.bombs?bombsTxt(r.bombs):'',r.energy?r.energy+' '+t('энергии','energy'):''].filter(Boolean).join(' · ');
        host.toast(n?t('На карте: +','On the map: +')+n:stuff?t('Покупка лежит в резерве','Your purchase is in Reserve'):product(it.id)+t(' — действует',' is active'),false,5000);
        rerender();inboxTick();
        // безлимит включаем сразу, для набега открываем выбор страны
        if(go){if(item.raids)host.raid();else perform(async()=>{const m=part('inf');await action('use-inf');host.toast(infOn(m),false,4000)})}
        // купил оформление — сразу открываем редактор с тем, что примерял
        if(/^look|^don/.test(it.id)&&!box&&host.openLook)host.openLook();
      }catch(x){all.forEach(y=>y.disabled=false);el.querySelector('.pwe').textContent=(x.message!=='failed'&&errors[x.message])||t('Не получилось. Проверь связь и нажми ещё раз — покупка не пропадёт.','That didn’t work. Check your connection and try again — your purchase is safe.')}
    });
  }
  let started=false; // возврат со страницы Stripe разбираем один раз за загрузку
  function start(){
    if(started||!endpoint||demo||!params.has('order')||!['success','cancel'].includes(params.get('shop')))return;
    started=true;
    const next=new URL(location.href);
    next.searchParams.delete('order');next.searchParams.delete('shop');
    history.replaceState(null,'',next.href);
    window.PIXWAR_AUTH?.ready.then(async()=>{
      if(params.get('shop')==='cancel'){tab='reserve';host.open();perform(()=>verify(params.get('order'),true));return}
      host.toast(t('Проверяю оплату…','Checking your payment…'),false,8000);
      // оплачено — откроется окно «Ты купил…»; Stripe ещё думает — показываем резерв с заказом
      for(let i=0;i<4;i++){
        try{const r=await request('verify',{order:params.get('order'),cancel:false});if(r.status==='paid'){inboxTick();return}if(r.status!=='pending')break}catch(e){if(i===3)break}
        await new Promise(r=>setTimeout(r,2500));
      }
      tab='reserve';host.open();perform(()=>verify(params.get('order'),false));
    });
  }
  function link(){
    return `<button type="button" class="btn" data-open="sup">${t('Пропуск и снабжение','Pass and supplies')}<small>${t('Магазин, резерв и боевой отчёт','Shop, reserve and battle report')}</small></button>`;
  }
  // запасы и покупка с нижней панели
  const canUse=k=>!demo&&walletOn&&readyForPayments&&!busy&&(wallet[k]||0)>0&&(opened()||k!=='inf'&&k!=='raids');
  const useKind=k=>perform(async()=>{const m=part(k);await action('use-'+k);host.toast(k==='bombs'?t('+1 бомба из резерва','+1 bomb from Reserve'):k==='inf'?infOn(m):t('Энергия из резерва добавлена','Energy added from Reserve'),false,3000)});
  const buyNow=id=>perform(()=>action('buy-'+id));
  return {sig,canUse,useKind,buyNow,deploy,part,opened,payOpen:()=>pay.open,price,have:k=>wallet[k]||0,dc:()=>walletOn&&readyForPayments?wallet.dc||{}:null,_wallet:w=>{wallet=w;inboxTick()},post:request,sec:()=>walletOn&&readyForPayments?wallet.sec||[]:[],ml:()=>walletOn&&readyForPayments?wallet.ml||[]:[],so:()=>walletOn&&readyForPayments?wallet.so||[]:[],watch,start,book,view,progressView,levelState,mark,link,move,name,whenReady,ready:()=>effectsReady,inject,limitText:capText};
};
