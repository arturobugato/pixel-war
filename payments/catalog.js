// Shared by Stripe fulfillment, local play and the deterministic map engine.
// Prices are integer US cents. All dates in the ledger are UTC milliseconds.
(function (root) {
  'use strict';
  const DAY=86400000, LIMIT=5;
  // поля: цена в центах, русское и английское имя, дни, бомбы, энергия, навсегда, минуты безлимита, набеги, снят с продажи
  // Снятые с продажи остаются в списке: по ним могли прийти оплаченные раньше заказы. Цену и состав старых товаров не менять, для нового набора нужен новый код.
  const goods={
    start:[99,'Первый поход','Starter pack',0,10,100,0,1,0],
    inf1:[200,'Безлимит на 1 минуту','1 minute unlimited',0,0,0,0,1,0],
    inf2:[350,'Безлимит на 2 минуты','2 minutes unlimited',0,0,0,0,2,0],
    inf3:[500,'Безлимит на 3 минуты','3 minutes unlimited',0,0,0,0,3,0],
    e200:[99,'200 энергии','200 energy',0,0,200],
    b10:[99,'10 бомб','10 bombs',0,10,0],
    b35:[299,'35 бомб','35 bombs',0,35,0],
    raid3:[99,'3 набега ботов','3 bot raids',0,0,0,0,0,3],
    pass:[599,'Сезонный пропуск','Season pass',28,3,0],
    command:[999,'Набор командующего','Commander pack',28,10,0],
    upgrade:[400,'Стать командующим','Upgrade to Commander',0,7,0],
    first:[99,'Первый поход','Starter pack',0,10,100,0,10,0,1],
    inf10:[149,'Безлимит на 10 минут','10 minutes unlimited',0,0,0,0,10,0,1],
    inf30:[299,'Безлимит на 30 минут','30 minutes unlimited',0,0,0,0,30,0,1],
    starter:[99,'Первый поход','Starter pack',0,2,20,0,0,0,1],
    bombs3:[99,'3 бомбы','3 bombs',0,3,0,0,0,0,1],
    bombs10:[299,'10 бомб','10 bombs',0,10,0,0,0,0,1],
    refill:[99,'30 энергии','30 energy',0,0,30,0,0,0,1],
    // донатные звания игры (те же, что выдаёт владелец): 30 дней, бонусы не складываются со званием за игру
    don1:[200,'Сторонник','Supporter',30,0,0],
    don2:[500,'Знаменосец','Standard-bearer',30,0,0],
    don3:[1000,'Покровитель','Patron',30,0,0],
    don4:[2000,'Меценат','Benefactor',30,0,0],
    don5:[5000,'Основатель','Founder',30,0,0],
    // оформление профиля: покупается один раз и навсегда; со званием открыто, пока оно действует
    lookav:[299,'Все аватарки','All avatars',0,0,0,1],
    lookshow:[299,'Витрина наград','Award showcase',0,0,0,1],
    lookmotto:[199,'Девиз под ником','Motto under your name',0,0,0,1],
    lookcard:[399,'Фоны и рамки карточки','Card backgrounds and frames',0,0,0,1],
  };
  const FOREVER=Date.UTC(2100,0,1);
  const catalog=Object.fromEntries(Object.entries(goods).map(([id,[price,ru,en,days,bombs,energy,forever,inf,raids,old]])=>
    [id,Object.freeze({id,price,ru,en,days,bombs,energy,...(forever?{forever:true}:{}),...(inf?{inf}:{}),...(raids?{raids}:{}),...(old?{old:true}:{})})]));
  Object.freeze(catalog);
  const iso=t=>new Date(t).toISOString().slice(0,10);
  const amount=id=>'$'+(catalog[id].price/100).toFixed(2);
  const initial=()=>({bombs:0,energy:0,inf:0,raids:0,once:{},redeemed:{},history:[]});
  const empty=u=>({u,periods:[],drops:[]});
  function perks(book,t){
    // tier — пропуск (1) или набор командующего (2); don — купленное донатное звание (1–5).
    // Запас и заряд дают только звания (их считает игра), пропуск даёт прокачку и бомбы.
    const value={tier:0,don:0,until:0,start:0,founder:false,ends:{}};
    for (const p of book?.periods||[]){
      if (/^don5$/.test(p.k)) value.founder=true;
      if (p.from>t||p.to<=t) continue;
      value.ends[p.k]=Math.max(value.ends[p.k]||0,p.to);
      const m=/^don([1-5])$/.exec(p.k); if(m) value.don=Math.max(value.don,Number(m[1]));
      if (p.k==='pass'||p.k==='command'){
        value.tier=Math.max(value.tier,p.k==='command'?2:1);
        value.start=value.start?Math.min(value.start,p.start||p.from):p.start||p.from;
        value.until=Math.max(value.until,p.to);
      }
    }
    return value;
  }
  function quote(id,wallet,book,t){
    if (!Object.hasOwn(catalog,id)||catalog[id].old) throw Error('unknown');
    const active=perks(book,t);
    if (id==='start'&&(wallet.once?.first||wallet.once?.start)) throw Error('owned');
    if (id==='upgrade'&&active.tier!==1) throw Error('no-pass');
    if ((id==='pass'||id==='command')&&active.tier) throw Error('owned');
    // звание того же уровня можно продлить заранее (новые 30 дней начнутся после текущих), ниже текущего — не нужно
    if (/^don/.test(id)&&active.don>Number(id.slice(3))) throw Error('owned');
    if (catalog[id].forever&&active.ends[id]) throw Error('owned');
    return {...catalog[id],passEnd:id==='upgrade'?active.until:0,passStart:id==='upgrade'?active.start:0};
  }
  // Apply once, inside a transaction keyed by the original order, never by webhook event id.
  function grant(wallet,book,order,t){
    const item=catalog[order.id];
    if (!item||order.price!==item.price) throw Error('price');
    const k=order.id==='upgrade'?'command':order.id;
    if (order.id==='upgrade'&&order.passEnd<=t) throw Error('expired');
    // продление звания: следующий период начинается, когда кончится текущий того же уровня
    let from=t; if(/^don/.test(k)) for(const p of book.periods) if(p.k===k&&p.to>from&&p.from<=from) from=p.to;
    const to=order.id==='upgrade'?order.passEnd:item.forever?FOREVER:item.days?from+item.days*DAY:0;
    if(to) book.periods.push({k,from,to,start:order.passStart||from});
    if (k==='starter'||k==='first'||k==='start') wallet.once[k]=true;
    wallet.bombs+=item.bombs; wallet.energy+=item.energy;
    // у кошельков, созданных раньше, этих двух полей ещё нет
    wallet.inf=(wallet.inf||0)+(item.inf||0); wallet.raids=(wallet.raids||0)+(item.raids||0);
    wallet.history=[{id:order.id,price:order.price,t,to},...wallet.history].slice(0,24);
  }
  const PART={bombs:1,energy:50,inf:3,raids:1};
  function redeem(wallet,book,kind,season,t){
    if (!Number.isSafeInteger(season?.start)||!Number.isInteger(season.n)||t<season.start||t>=season.start+7*DAY) throw Error('season');
    if (!Object.hasOwn(PART,kind)) throw Error('unknown');
    // за одно нажатие: бомба, набег, до 50 энергии или до 3 минут безлимита
    const qty=Math.min(PART[kind],wallet[kind]||0);
    if (!qty) throw Error('empty');
    if (wallet.redeemed.day!==iso(t)) wallet.redeemed={day:iso(t),bombs:0,energy:0};
    wallet.redeemed[kind]=(wallet.redeemed[kind]||0)+1; // только счёт: дневного лимита на перенос купленного нет
    wallet[kind]-=qty;
    // ход игрока отмечен его часами: если они отстают от сервера на несколько секунд, ход сразу после
    // переноса не должен отклоняться при пересчёте карты, поэтому перенос датируется на 30 с раньше
    book.drops.push({kind,qty,at:Math.max(season.start,t-30000),start:season.start,n:season.n});
    return qty;
  }
  // «Принять» после покупки: бомбы и энергия этого заказа сразу попадают в сезон.
  // Безлимит и набеги остаются в резерве: момент и цель игрок выбирает сам.
  function accept(wallet,book,id,season,t){
    if (!Number.isSafeInteger(season?.start)||!Number.isInteger(season.n)||t<season.start||t>=season.start+7*DAY) throw Error('season');
    const item=catalog[id],out={bombs:0,energy:0};
    if (!item) throw Error('unknown');
    for (const kind of ['bombs','energy']) {
      const qty=Math.min(item[kind],wallet[kind]||0); if(!qty) continue;
      wallet[kind]-=qty; out[kind]=qty;
      book.drops.push({kind,qty,at:Math.max(season.start,t-30000),start:season.start,n:season.n});
    }
    return out;
  }
  function drops(book,season,t){
    const v={bombs:0,energy:0,raids:0};
    for(const d of book?.drops||[]) if(d.at<=t&&d.n===season.n&&d.start===season.start&&d.kind in v) v[d.kind]+=d.qty;
    return v;
  }
  // До какого момента действует купленный безлимит (0 — не включён). Включённый поверх идущего продлевает его.
  // Перенос датируется на 30 с раньше настоящего времени (см. redeem), поэтому эти полминуты добавляются к сроку.
  function infEnd(book,season,t){
    let end=0;
    for(const d of book?.drops||[]) if(d.kind==='inf'&&d.at<=t&&d.n===season.n&&d.start===season.start) end=d.at>=end?d.at+30000+d.qty*60000:end+d.qty*60000;
    return end>t?end:0;
  }
  // Break the recharge interval at every start/end, including purchases during an absence.
  function boundaries(book,from,to){
    const times=new Set();
    for(const p of book?.periods||[]) for(const t of [p.from,p.to]) if(t>from&&t<=to)times.add(t);
    return [...times].sort((a,b)=>a-b);
  }
  // old — уровень пройден до 26.12.2026, когда жетонов на бесплатном ряду стало втрое меньше
  function reward(level,paid,old){
    const special={
      1:[['bomb',1],['bomb',3]],3:[['energy',5],['energy',15]],5:[['bomb',1],['frame',1]],
      7:[['energy',5],['bomb',3]],10:[['bomb',2],['blast',1]],15:[['energy',10],['bomb',5]],
      20:[['bomb',2],['name',1]],25:[['energy',10],['bomb',5]],30:[['medal',1],['veteran',1]]
    };
    return special[level]?.[Number(paid)]||['coins',paid?25:old?10:3];
  }
  // очки за удары в день: 30 уровней занимают около 12 дней игры, в самый первый день — втрое больше
  const HIT_DAY=75, HIT_FIRST=225;
  const goals={take:15,back:5,defend:1,hits:30,assist:1};
  // Три задания — про защиту своей земли. Если защищать нечего, их заменяют другие: засчитывается то из двух, что выполнено первым.
  const swaps={back:['more',30],defend:['quiz',1],assist:['crate',1]};
  const goalDone=(d,k)=>(d[k]||0)>=goals[k]||!!swaps[k]&&(d[swaps[k][0]]||0)>=swaps[k][1];
  function track(progress,t,access){
    // Buying partway through a free track keeps earned points and claimed levels.
    if (access.tier && progress.passStart!==access.start) {
      if(!progress.end || progress.end<=access.start) resetTrack(progress,access.start);
      progress.end=access.until; progress.passStart=access.start;
    }
    if (!progress.end||t>=progress.end) resetTrack(progress,t);
    if (progress.day!==iso(t)) {progress.day=iso(t);progress.daily={};progress.hx=0;progress.hm=progress.xp?HIT_DAY:HIT_FIRST;}
    // день, начатый до появления замен: уже взятые клетки засчитываются
    if (progress.daily.take&&progress.daily.more==null) progress.daily.more=progress.daily.take;
    const level=Math.min(30,1+Math.floor(progress.xp/100)+(access.tier===2?5:0));
    if (progress.eco!==3) {progress.eco=3;progress.lg=progress.xp?level:0;}
    return {level,progress};
  }
  function resetTrack(p,t){
    Object.assign(p,{end:t+28*DAY,passStart:0,xp:0,free:0,paid:0,day:'',daily:{},hx:0,hm:HIT_FIRST,lg:0,eco:3});
  }
  // free — ход при безлимите: задания дня засчитываются, а очки за каждый удар нет, иначе уровни можно накрутить
  function advance(p,stats,t,access,free){
    track(p,t,access);
    const d=p.daily;
    for(const [k,target] of Object.entries(goals)){
      const was=goalDone(d,k),alt=swaps[k];
      if(alt){
        const from=d[alt[0]]||0;
        d[alt[0]]=Math.min(alt[1],from+((alt[0]==='more'?stats.take:stats[alt[0]])||0));
      }
      d[k]=Math.min(target,(d[k]||0)+(stats[k]||0));
      if(!was&&goalDone(d,k)) p.xp+=35;
    }
    if(free)p.xp=Math.min(2900,p.xp);
    else {
      const add=Math.max(0,Math.min(10,stats.hits*2+stats.take*3,(p.hm||HIT_DAY)-(p.hx||0)));
      p.hx=(p.hx||0)+add;p.xp=Math.min(2900,p.xp+add);
    }
  }
  function claim(p,t,access){
    const {level}=track(p,t,access),list=[];
    for(const key of access.tier?['free','paid']:['free']){
      while(p[key]<level){const n=++p[key];list.push(reward(n,key==='paid',n<=(p.lg||0)));}
    }
    return list;
  }
  const api=Object.freeze({DAY,LIMIT,FOREVER,catalog,amount,initial,empty,perks,quote,grant,redeem,accept,drops,infEnd,PART,boundaries,reward,goals,swaps,HIT_DAY,goalDone,track,advance,claim,iso});
  if(typeof module==='object'&&module.exports)module.exports=api;else root.PWStore=api;
})(globalThis);
