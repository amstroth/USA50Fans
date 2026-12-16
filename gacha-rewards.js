'use strict';
/* Shared demo-only gacha reward tables. Each draw is ONE reward, not a card plus extra rewards.
   Idol tickets are collectible counters only and never improve free fancall lottery odds. */
const crypto=require('node:crypto');
const {members}=require('./idol-roster.js');
const IDOLS=members.map(m=>[m.id,m.name]);
const PAID_ODDS=Object.freeze({card:65,pullPoints:26,idolTicket:6,merchCoupon:3});
const FREE_ODDS=Object.freeze({card:60,pullPoints:39,idolTicket:1,merchCoupon:0});
const teamIds=team=>members.filter(m=>m.team===team).map(m=>m.id);
const NYC50=teamIds('NYC50');
const LA50=teamIds('LA50');
const ALL_IDOLS=IDOLS.map(x=>x[0]);
function ticketPoolForPack(pack){
 if(!pack||typeof pack!=='object')return [];
 const member=String(pack.member||'').trim().toLowerCase();
 const solo=IDOLS.find(([id,name])=>id===member||name.toLowerCase()===member);
 if(solo)return [solo[0]];
 if(member==='kellie')return []; // An archived solo pack must not grant tickets for a different idol.
 const group=[pack.subgroup,pack.team,pack.member,pack.title].map(x=>String(x||'').toLowerCase());
 if(group.some(x=>/nyc\s*50/.test(x)))return NYC50.slice();
 if(group.some(x=>/la\s*50/.test(x)))return LA50.slice();
 if(group.some(x=>/usa\s*50/.test(x)))return ALL_IDOLS.slice();
 return [];
}
const VIP_THRESHOLDS=require('./vip-program.js').TIERS.map(t=>t.thresholdCents/100);
const VIP_LABELS=VIP_THRESHOLDS.map((_,i)=>'VIP '+i);
function tier(total){const xp=Math.max(0,Number(total)||0);let i=0;while(i<VIP_THRESHOLDS.length-1&&xp>=VIP_THRESHOLDS[i+1])i++;return {level:i,label:VIP_LABELS[i],xp,nextAt:VIP_THRESHOLDS[i+1]??null};}
function choose(weights){
 let n=crypto.randomInt(100);
 for(const [key,p] of Object.entries(weights)){n-=p;if(n<0)return key;}
 return 'card';
}
function rollRewards({u,count,free,drawCard,ticketPool=[]}){
 if(!Number.isInteger(count)||count<1||count>10||typeof drawCard!=='function')throw Error('Invalid draw.');
 u.state||={};u.state.owned||={};u.state.idolTickets||={};u.state.merchCoupons||=[];
 u.state.vipXP=Number(u.state.vipXP||0);u.state.pullPoints=Number(u.state.pullPoints||0);
 const results=[],cards=[],weights=free?FREE_ODDS:PAID_ODDS;
 for(let i=0;i<count;i++){
  let type=choose(weights);
  // A pack without a recognized idol pool never awards an unrelated idol ticket.
  if(type==='idolTicket'&&!ticketPool.length)type='pullPoints';
  let reward;
  if(type==='card'){
   const card=drawCard();
   if(!card||!card.id)throw Error('No published card is available.');
   u.state.owned[card.id]=(u.state.owned[card.id]||0)+1;
   cards.push(card);reward={type,card};
  }else if(type==='pullPoints'){
   const amount=free?[20,30,40][crypto.randomInt(3)]:[75,100,125][crypto.randomInt(3)];
   u.state.pullPoints+=amount;reward={type,amount};
  }else if(type==='idolTicket'){
   const allowed=IDOLS.filter(([id])=>ticketPool.includes(id));
   const idol=allowed[crypto.randomInt(allowed.length)];
   u.state.idolTickets[idol[0]]=Number(u.state.idolTickets[idol[0]]||0)+1;
   // Legacy total remains a read-only combined total for older UI components.
   u.state.fancallTickets=Number(u.state.fancallTickets||0)+1;
   reward={type,idolId:idol[0],idolName:idol[1],amount:1};
  }else{
   const discount=crypto.randomInt(6)===0?20:10;
   const coupon={id:crypto.randomUUID(),discountPercent:discount,status:'DEMO_NOT_REDEEMABLE',createdAt:new Date().toISOString()};
   u.state.merchCoupons.push(coupon);reward={type,discountPercent:discount};
  }
  results.push(reward);
 }
 // At least one photo card in a paid ten-draw batch. Free ten-draw batches use the same guarantee.
 if(count===10&&cards.length===0){
  const card=drawCard();if(!card||!card.id)throw Error('No published card available.');
  const replaced=results[9];
  if(replaced.type==='pullPoints'){u.state.pullPoints-=replaced.amount;}
  if(replaced.type==='idolTicket'){
   u.state.idolTickets[replaced.idolId]-=1;
   u.state.fancallTickets=Math.max(0,Number(u.state.fancallTickets||0)-1);
  }
  if(replaced.type==='merchCoupon')u.state.merchCoupons.pop();
  u.state.owned[card.id]=(u.state.owned[card.id]||0)+1;cards.push(card);
  results[9]={type:'card',card,guaranteed:true};
 }
 const spendVIP=require('./vip-program.js').publicInfo(u);
 return {rewards:results,cards,card:cards[0]||null,vipXP:spendVIP.vipXP,vipLevel:spendVIP.label,
   idolTickets:{...u.state.idolTickets},fancallTickets:Number(u.state.fancallTickets||0),pullPoints:u.state.pullPoints,
   ticketsAwarded:results.filter(r=>r.type==='idolTicket').length,
   fancallTicketsAwarded:results.filter(r=>r.type==='idolTicket').length,
   pullPointsAwarded:results.filter(r=>r.type==='pullPoints').reduce((sum,r)=>sum+r.amount,0),
   vipXPAwarded:results.filter(r=>r.type==='vipXP').reduce((sum,r)=>sum+r.amount,0),
   couponsAwarded:results.filter(r=>r.type==='merchCoupon').length};
}
function publicInfo(u){return {paidOdds:PAID_ODDS,freeOdds:FREE_ODDS,vipThresholds:VIP_THRESHOLDS,vipLevel:require('./vip-program.js').publicInfo(u),idolTickets:u?.state?.idolTickets||{},merchCoupons:u?.state?.merchCoupons||[],notes:'Each pull awards one item. A 10-draw batch guarantees at least one card; the other draws can contain cards or currency. Idol tickets and discount coupons are nonredeemable demo collectibles and do not increase chances in free fancall lotteries.'};}
module.exports={rollRewards,publicInfo,tier,PAID_ODDS,FREE_ODDS,ticketPoolForPack};
