'use strict';
// Логика заказов не зависит от платформы: одна и та же работает в Cloudflare Worker и в тестах Node.
// Хэш считается через WebCrypto (есть и в Worker, и в Node 18+).
const S=require('./catalog');
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
const key=async(uid,nonce)=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(uid+'\0'+nonce)));
const valid=id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id);
function matches(order,session){
  return session.id===order.session && session.client_reference_id===order.key &&
    session.metadata?.order===order.key && session.metadata?.sku===order.id &&
    session.livemode===order.live && session.mode==='payment' &&
    session.currency==='usd' && session.amount_total===order.price;
}
// Какой сезон идёт сейчас. Новый начинается сам через 48 часов после конца прошлого, а запись о нём в базе
// появляется, только когда в игру зайдёт владелец, — поэтому считаем его так же, как игра: по залу славы.
// Час начала может назначить создатель: next.js пишет deploy.sh из config.js сайта, {номер закончившегося сезона: время}.
const BREAK=48*3600000,NEXT=require('./next');
const nextAt=(n,end)=>Number(NEXT[n])>end?Number(NEXT[n]):end+BREAK;
async function seasonAt(tx,db,now){
  let s=(await tx.get(db.doc('game/pixelV2'))).data();
  for(let i=0;s&&i<20;i++){
    const h=await tx.get(db.doc('hallV2/s'+s.n)); if(!h.exists)return s;
    const start=nextAt(s.n,Number(h.data().end));
    if(!(start>s.start)||now<start)return null;
    s={n:s.n+1,start,shopRules:1};
  }
  return s||null;
}
function createService(db,stripe,site,live,clock=Date.now){
  const walletRef=u=>db.collection('shopWalletV1').doc(u);
  const effectRef=u=>db.collection('shopEffectsV1').doc(u);
  const orderRef=k=>db.collection('shopOrdersV1').doc(k);
  const docs=async (tx,u)=>{
    const [w,b]=await Promise.all([tx.get(walletRef(u)),tx.get(effectRef(u))]);
    return [w.data()||S.initial(), b.data()||S.empty(u)];
  };
  async function checkout(u,id,nonce){
    if (!/^[a-f0-9-]{32,40}$/.test(nonce||'')||typeof nonce!=='string') throw Error('request');
    const now=clock(),k=await key(u,nonce);
    const order=await db.runTransaction(async tx=>{
      const previous=(await tx.get(orderRef(k))).data();
      if(previous){
        if(previous.id!==id||previous.status!=='open'||previous.live!==live||previous.expires<=now)throw Error('closed');
        return previous;
      }
      const [w,b]=await docs(tx,u);
      if(w.pending){
        const prior=(await tx.get(orderRef(w.pending))).data();
        if(prior?.status==='open' && prior.expires>now){
          if(prior.id===id && prior.live===live) return prior;
          throw Error('pending');
        }
        // Never allow a second charge when an earlier webhook is delayed.
        if(prior?.status==='open' && prior.session)throw Error('reconcile');
      }
      const product=S.quote(id,w,b,now);
      const expires=Math.floor((now+35*60000)/1000)*1000;
      if(product.passEnd&&product.passEnd<expires+60000)throw Error('expired');
      const order={...product,key:k,u,live,created:now,expires,status:'open'};
      tx.create(orderRef(k),order);
      tx.set(walletRef(u),{...w,pending:k});
      return order;
    });
    if(order.session){
      const existing=await stripe.checkout.sessions.retrieve(order.session);
      if(existing.status!=='open') {await settle(order.key,existing);throw Error('closed');}
      return {url:existing.url};
    }
    const label='Pixel War · '+order.en;
    const base=site+'?order='+order.key;
    let session;
    try {session=await stripe.checkout.sessions.create({
      // Managed Payments: продавец для покупателя — Stripe (Link), он же считает и платит НДС.
      // Способы оплаты и местную валюту выбирает Stripe, поэтому payment_method_types здесь передавать нельзя.
      mode:'payment',managed_payments:{enabled:true},client_reference_id:order.key,
      success_url:base+'&shop=success',cancel_url:base+'&shop=cancel',
      expires_at:order.expires/1000,metadata:{order:order.key,sku:order.id},
      payment_intent_data:{metadata:{order:order.key}},
      line_items:[{quantity:1,price_data:{currency:'usd',unit_amount:order.price,
        // налог уже внутри цены: игрок платит ровно столько, сколько написано в магазине
        tax_behavior:'inclusive',
        // видеоигры в браузере, разовая покупка с ограниченным сроком доступа
        product_data:{name:label,tax_code:'txcd_10201003'}}}]
    },{idempotencyKey:'pw-'+order.key});}
    catch(error){
      // Reusing the order ID retries Stripe with the same idempotency key.
      // An uncertain response must never produce a second Checkout session.
      console.error('Checkout creation needs retry',order.key,error.type);
      throw error;
    }
    await db.runTransaction(async tx=>{
      const ref=orderRef(order.key),saved=(await tx.get(ref)).data();
      if(saved.status!=='open'||(saved.session&&saved.session!==session.id))throw Error('closed');
      tx.update(ref,{session:session.id});
    });
    return {url:session.url};
  }
  async function settle(k,session){
    if(!valid(k))throw Error('request');
    const grantRef=(await key(k,'grant')).slice(0,24);
    return db.runTransaction(async tx=>{
      const order=(await tx.get(orderRef(k))).data();
      if(!order||!matches(order,session)||order.live!==live)throw Error('mismatch');
      if(order.status!=='open')return {status:order.status};
      const paid=session.status==='complete'&&session.payment_status==='paid';
      if(!paid&&session.status!=='expired')return {status:'pending'};
      const [w,b]=await docs(tx,order.u);
      const now=clock();
      if(paid){
        if(order.id==='upgrade'&&order.passEnd<=now) {
          tx.update(orderRef(k),{status:'review',reason:'delayed-upgrade',intent:session.payment_intent});
          if(w.pending===k)delete w.pending;
          tx.set(walletRef(order.u),w);
          return {status:'review'};
        }
        const had=b.periods.length;
        S.grant(w,b,order,now);
        w.inbox=[...(w.inbox||[]),{k,id:order.id}].slice(-20);
        if(b.periods.length>had){ // звание, пропуск или оформление навсегда
          b.periods.at(-1).ref=grantRef;
          tx.set(effectRef(order.u),b);
        }
      }
      if(w.pending===k)delete w.pending;
      const status=paid?'paid':'expired';
      tx.set(walletRef(order.u),w);
      tx.update(orderRef(k),{status,settled:now,intent:session.payment_intent||null});
      return {status};
    });
  }
  async function verify(u,k,cancel){
    if(!valid(k))throw Error('request');
    const order=(await orderRef(k).get()).data();
    if(!order||order.u!==u||order.live!==live)throw Error('request');
    if(order.status!=='open')return {status:order.status};
    if(!order.session){
      if(!cancel)return {status:'pending'};
      await db.runTransaction(async tx=>{
        const saved=(await tx.get(orderRef(k))).data();
        const w=(await tx.get(walletRef(u))).data();
        if(saved.session||saved.status!=='open')throw Error('pending');
        tx.update(orderRef(k),{status:'expired'});
        if(w?.pending===k){delete w.pending;tx.set(walletRef(u),w)}
      });
      return {status:'expired'};
    }
    let session=await stripe.checkout.sessions.retrieve(order.session);
    if(cancel&&session.status==='open')session=await stripe.checkout.sessions.expire(order.session);
    return settle(k,session);
  }
  async function use(u,kind,nonce,expectedStart){
    if(typeof nonce!=='string'||!/^[a-f0-9-]{32,40}$/.test(nonce))throw Error('request');
    if(!['bombs','energy'].includes(kind))throw Error('unknown');
    const ref=db.collection('shopUsesV1').doc(await key(u,nonce));
    return db.runTransaction(async tx=>{
      const used=(await tx.get(ref)).data();
      if(used)return {qty:used.qty};
      const season=await seasonAt(tx,db,clock());
      if(!season||season.start!==expectedStart)throw Error('season');
      const [w,b]=await docs(tx,u),at=clock();
      const qty=S.redeem(w,b,kind,season,at);
      tx.set(walletRef(u),w);
      tx.set(effectRef(u),b);
      tx.create(ref,{qty,u,kind,at});
      return {qty};
    });
  }
  // игрок нажал «Принять» (или «Оставить в запасе», keep) в окне покупки; повтор безопасен
  async function accept(u,k,expectedStart,keep){
    if(!valid(k))throw Error('request');
    return db.runTransaction(async tx=>{
      const order=(await tx.get(orderRef(k))).data();
      if(!order||order.u!==u||order.live!==live||order.status!=='paid')throw Error('request');
      if(order.accepted)return {bombs:0,energy:0};
      let season=null;
      if(!keep){
        season=await seasonAt(tx,db,clock());
        if(!season||season.start!==expectedStart)throw Error('season');
      }
      const [w,b]=await docs(tx,u),at=clock();
      const out=keep?{bombs:0,energy:0}:S.accept(w,b,order.id,season,at);
      w.inbox=(w.inbox||[]).filter(x=>x.k!==k);
      tx.set(walletRef(u),w);
      if(out.bombs||out.energy)tx.set(effectRef(u),b);
      tx.update(orderRef(k),{accepted:at,kept:!!keep});
      return out;
    });
  }
  return {checkout,verify,use,accept,settle};
}
module.exports={createService,matches,valid,seasonAt};
