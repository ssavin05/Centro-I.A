import {escapeHTML as e,arrivalState} from './loyalty-rules.js';
import {challengeProgress} from './studio-rules.js';
import {createCustomerMotion} from './customer-motion.js';
import {chooseReward,rewardProgress,levelProgress,customerActivity,filterCustomerRewards,customerReturnReason} from './customer-rules.js';
const $=id=>document.getElementById(id);
const icon=name=>'<svg class="app-icon" aria-hidden="true"><use href="assets/icons/workspace.svg#'+name+'"></use></svg>';
const number=n=>new Intl.NumberFormat('es-MX').format(Number(n)||0);
const date=value=>new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(new Date(value));
const go=(label,view,primary=false)=>'<button type="button" class="button '+(primary?'button-primary':'button-outline')+'" data-go="'+view+'">'+label+'</button>';
const meter=(percent,label)=>'<div class="customer-meter" role="progressbar" aria-label="'+e(label)+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.round(percent)+'"><span style="width:'+percent.toFixed(2)+'%"></span></div>';
export function mountCustomer({navigate,onFilter}){
 let context=null,studio=null,selected='',preferred='',kind='all',rewardClub='',lastPoints=new Map(),gain=null,gainTimer,epoch=0,motionView='';
 const motion=createCustomerMotion();
 const active=()=>context?.identity.profile.account_type==='user';
 const club=()=>context?.snapshot.clubs.find(c=>c.id===selected);
 document.querySelector('[data-panel="home"]').insertAdjacentHTML('afterbegin','<div id="customer-hero" hidden></div>');
 $('club-list').insertAdjacentHTML('afterend','<div id="customer-more" hidden></div>');
 $('reward-search').closest('label').insertAdjacentHTML('afterend','<div id="customer-reward-filters" class="customer-reward-filters" hidden><div role="group" aria-label="Filtrar premios"><button type="button" data-customer="filter" data-id="all" aria-pressed="true">Todos</button><button type="button" data-customer="filter" data-id="ready" aria-pressed="false">Puedo canjear</button><button type="button" data-customer="filter" data-id="progress" aria-pressed="false">Por alcanzar</button></div><label>Negocio<select id="customer-reward-club" aria-label="Premios del negocio"></select></label></div>');
 function stopMotion(){motion.stop();}
 function clear(){epoch++;motionView='';stopMotion();clearTimeout(gainTimer);context=null;studio=null;selected='';preferred='';kind='all';rewardClub='';lastPoints.clear();gain=null;document.body.classList.remove('is-customer','customer-no-programs');for(const id of ['customer-hero','customer-more']){$(id).textContent='';$(id).hidden=true;}$('customer-reward-filters').hidden=true;}
 function update(value){if(value.identity.profile.account_type!=='user'){clear();return;}if(context?.identity.user.id!==value.identity.user.id)clear();context=value;let gained=false;const list=context.snapshot.clubs;if(!list.some(c=>c.id===selected)){selected=list[0]?.id||'';preferred='';}if(rewardClub&&!list.some(c=>c.id===rewardClub))rewardClub='';
  for(const c of list){const points=Number(c.points),old=lastPoints.get(c.id);if(c.id===selected&&Number.isFinite(old)&&points>old){gained=true;gain={club:c.id,amount:points-old};const version=epoch;clearTimeout(gainTimer);gainTimer=setTimeout(()=>{if(version===epoch){gain=null;$('customer-gain')?.remove();}},8000);}lastPoints.set(c.id,points);}
  document.body.classList.add('is-customer');document.body.classList.toggle('customer-no-programs',!list.length);$('customer-hero').hidden=false;$('customer-more').hidden=false;$('customer-reward-filters').hidden=false;render();syncFilters();if(gained)motion.gain();
 }
 function updateStudio(value){if(!active()||value.userId!==context.identity.user.id)return;studio=value.state;render();}
 function render({animate=false}={}){if(!active())return;const focused=document.activeElement,restore=focused?.closest?.('#customer-hero,#customer-more')&&Object.keys(focused.dataset).length?{...focused.dataset}:null,restoreHeading=focused?.matches?.('#customer-hero h2');const c=club(),snapshot=context.snapshot;
  if(!c){$('customer-hero').innerHTML='<section class="customer-feature customer-first"><div><h2>Tu próximo lugar favorito te espera.</h2><p>Encuentra un negocio, vuelve por lo que te gusta y convierte tus visitas en recompensas.</p>'+go('Encontrar un negocio','explore',true)+'</div><span class="customer-emblem" aria-hidden="true">'+icon('compass')+'</span></section>';$('customer-more').innerHTML='<section class="customer-start"><h2>Así empieza tu historia.</h2><ol><li><strong>Elige un lugar</strong><p>Únete con su código o desde Explorar.</p></li><li><strong>Registra tu visita</strong><p>El negocio la confirma para sumar puntos.</p></li><li><strong>Disfruta tus premios</strong><p>Cada negocio tiene sus beneficios y su saldo.</p></li></ol></section>';return;}
  const reward=chooseReward(snapshot.rewards,c,snapshot.server_time,preferred),p=reward?rewardProgress(reward,c,snapshot.server_time):null,config=studio?.settings.find(s=>s.club_id===c.id),logo=/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(config?.logo_data||'')?'<img src="'+e(config.logo_data)+'" alt="">':icon('store');
  const places=snapshot.clubs.length>1?'<div class="customer-places" role="group" aria-label="Elegir tu negocio">'+snapshot.clubs.map(place=>'<button type="button" data-customer="place" data-id="'+e(place.id)+'" aria-pressed="'+String(place.id===selected)+'">'+e(place.name)+'</button>').join('')+'</div>':'';
  const activities = customerActivities(c);
  const scrollLeft = $('customer-hero').querySelector('.customer-places')?.scrollLeft || 0;
  $('customer-hero').innerHTML=places+'<div class="customer-feature-grid">'+rewardFeature(c,reward,p,logo)+nextStep(c,activities)+'</div><nav class="customer-shortcuts" aria-label="Accesos personales"><button type="button" data-customer="open-rewards">'+icon('gift')+'<span>Mis premios</span></button><button type="button" data-go="calendar">'+icon('calendar')+'<span>Mis citas</span></button><button type="button" data-go="explore">'+icon('compass')+'<span>Descubrir lugares</span></button></nav>'+goalPicker(c);
  const rail = $('customer-hero').querySelector('.customer-places');
  if (rail) rail.scrollLeft = scrollLeft;
  if (animate) alignSelectedPlace();
  renderMore(c,activities);if(restore){const target=[...$('customer-hero').querySelectorAll('button'),...$('customer-more').querySelectorAll('button')].find(n=>Object.entries(restore).every(([key,value])=>n.dataset[key]===value));target?.focus({preventScroll:true});}else if(restoreHeading){const heading=$('customer-hero').querySelector('h2');heading?.setAttribute('tabindex','-1');heading?.focus({preventScroll:true});}if(animate)reveal();
 }
 function rewardFeature(c, reward, progress, logo) {
  const oneVisitAway = progress && !progress.ready && progress.remaining <= Number(c.points_per_visit);
  const state = progress?.ready ? 'ready' : oneVisitAway || progress?.percent >= 75 ? 'near' : 'progress';
  const heading = progress?.ready ? 'Tus puntos ya tienen premio.' : oneVisitAway ? 'A una visita de tu meta.' : 'Cada regreso te acerca.';
  const status = progress?.ready ? icon('check')+' Premio a tu alcance' : state === 'near' ? 'Tu meta está cerca' : 'Tu siguiente objetivo';
  const credit = gain?.club === c.id
   ? '<span id="customer-gain" class="customer-gain" role="status">+'+number(gain.amount)+' puntos en tu saldo</span>'
   : '';
  const distance = progress?.ready
   ? 'El negocio confirma la entrega de tu premio.'
   : progress ? 'Te faltan <strong>'+number(progress.remaining)+' puntos</strong> para este premio.' : 'Tus puntos se conservan en este negocio.';
  const action = progress?.ready
   ? '<button type="button" class="button button-primary" data-action="redeem" data-id="'+e(reward.id)+'">Canjear este premio '+icon('arrow')+'</button>'
   : '<button type="button" class="button button-primary" data-customer="open-rewards">Ver mis premios '+icon('arrow')+'</button>';
  return '<section class="customer-feature" data-reward-state="'+state+'"><span class="customer-orbit" aria-hidden="true"></span>'+
   '<div class="customer-feature-heading"><div><h2>'+heading+'</h2><p>'+e(c.name)+'</p></div><span class="customer-emblem" aria-hidden="true">'+logo+'</span></div>'+
   '<div class="customer-reward-focus"><span class="customer-gift" aria-hidden="true">'+icon('gift')+icon('spark')+'</span><div><h3>'+e(reward?.title||'Tu saldo sigue sumando.')+'</h3>'+
   '<p>'+(progress?number(progress.cost)+' puntos en este negocio':'El negocio todavía no tiene un premio disponible.')+'</p>'+
   (progress?'<span class="customer-goal-state">'+status+'</span>':'')+'</div></div>'+
   '<div class="customer-balance"><span><strong>'+number(c.points)+'</strong> puntos guardados</span>'+credit+'</div>'+
   (progress?meter(progress.percent,progress.ready?'Tienes puntos suficientes para '+reward.title:number(progress.points)+' de '+number(progress.cost)+' puntos para '+reward.title):'')+
   '<p class="customer-distance">'+distance+(oneVisitAway?' Una visita confirmada sumaría lo necesario.':'')+'</p>'+
   '<div class="customer-feature-actions">'+action+'<span>'+e(levelProgress(c.visits_count).label)+'</span></div></section>';
 }
 function nextCard(kind, glyph, heading, content, action, visit) {
  return '<aside class="customer-next" data-next="'+kind+'"><span class="customer-next-mark" aria-hidden="true">'+icon(glyph)+'</span>'+
   '<div class="customer-next-copy"><h2>'+heading+'</h2>'+content+'</div>'+
   '<div class="customer-next-actions">'+action+(visit?'<div class="customer-next-visit">'+visit+'</div>':'')+'</div></aside>';
 }
 function nextStep(c, activities) {
  const {snapshot} = context;
  const {time, challenges, promos} = activities;
  const pending = snapshot.redemptions.find(r => r.club_id === c.id && r.state === 'requested');
  const appointment = (studio?.appointments || [])
   .filter(a => a.club_id === c.id && ['requested', 'confirmed'].includes(a.state) && Date.parse(a.starts_at) >= Date.parse(time))
   .sort((a,b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))[0];
  const reason = customerReturnReason({club:c, serverTime:time, pending, appointment, challenges, promotions:promos});
  const arrival = arrivalState(snapshot.visits,c.id,snapshot.server_time);
  const visit = arrival.openVisit;
  const visitButton = '<button type="button" class="button button-outline" data-action="'+(visit?'depart':'arrive')+
   '" data-club="'+e(c.id)+'" data-id="'+e(visit?.id||'')+'" '+(!visit&&!arrival.canArrive?'disabled':'')+'>'+
   (visit?'Registrar mi salida':arrival.canArrive?'Estoy aquí':'Visita ya registrada')+'</button>';
  const nextArrival = !visit && !arrival.canArrive ? '<small>Puedes registrar otra llegada desde el '+e(date(arrival.nextAllowedAt))+'</small>' : '';
  if (reason?.kind === 'pickup') {
   return nextCard('pickup','ticket','Tu premio te espera.', '<h3>'+e(reason.redemption.reward_title)+'</h3><p>Ten a mano tu comprobante para coordinar la entrega.</p>',
    go('Ver mi canje','rewards'),visitButton+nextArrival);
  }
  if (reason?.kind === 'appointment') {
   const item = reason.appointment;
   const state = item.state === 'confirmed' ? 'Cita confirmada' : 'Solicitud por confirmar';
   return nextCard('appointment','calendar','Tu próxima visita.', '<h3>'+e(item.title)+'</h3><p class="customer-appointment-date">'+e(date(item.starts_at))+
    '</p><p>'+state+' · Hora de tu dispositivo</p>',go('Ver mis citas','calendar'),visitButton+nextArrival);
  }
  if (reason?.kind === 'challenge-ready' || reason?.kind === 'challenge-near') {
   const ready = reason.kind === 'challenge-ready';
   const challenge = reason.challenge;
   const heading = ready ? 'Tu reto tiene un bono.' : 'Una visita más para tu reto.';
   const detail = ready ? 'Puedes reclamar el bono de este reto.' : 'Falta una visita confirmada dentro de la vigencia del reto.';
   return nextCard(reason.kind,'star',heading,'<h3>'+e(challenge.title)+'</h3><p class="customer-next-value">+'+number(challenge.bonus_points)+
    ' puntos</p><p>'+detail+'</p><small>Hasta '+e(date(challenge.ends_at))+'</small>',go(ready?'Ver mi bono':'Ver mis retos','promotions'),visitButton+nextArrival);
  }
  if (reason?.kind === 'promotion') {
   const offer = reason.promotion;
   const discount = Number(offer.value);
   const value = offer.promotion_kind === 'discount' && discount > 0 && discount <= 100
    ? '<p class="customer-next-value">'+number(discount)+'% de descuento</p>'
    : '';
   return nextCard('promotion','spark','Hay una promoción para ti.', '<h3>'+e(offer.title)+'</h3>'+value+
    '<p>Vigente hasta '+e(date(offer.ends_at))+'</p>',go('Ver promociones','promotions'),visitButton+nextArrival);
  }
  const heading = visit ? 'Tu llegada quedó registrada.' : reason?.kind === 'visit' ? 'Tu próxima visita suma.' : '¿Ya estás en tu lugar?';
  const detail = visit
   ? (visit.confirmed_at ? 'El negocio confirmó tu visita. Registra tu salida cuando te retires.' : 'El negocio confirma tu visita antes de sumar puntos.')
   : 'Registra tu llegada cuando estés en el negocio.';
  const amount = !visit && reason?.kind === 'visit'
   ? '<p class="customer-next-value">+'+number(reason.points)+' puntos</p><p>Por cada visita que confirme el negocio.</p>'
   : '';
  return nextCard('visit','visit',heading,amount+'<p>'+detail+'</p>',visitButton+(nextArrival||''),'');
 }
 function customerActivities(c) {
  const time = studio?.server_time || context.snapshot.server_time;
  const challenges = (studio?.challenges || []).filter(challenge => challenge.club_id === c.id)
   .map(challenge => ({challenge,progress:challengeProgress(challenge,context.snapshot.visits,studio.claims,context.identity.user.id,time)}))
   .filter(({progress}) => progress.active);
  const now = Date.parse(time);
  const promos = (studio?.promotions || []).filter(p => p.club_id === c.id && p.active && Date.parse(p.starts_at) <= now && now <= Date.parse(p.ends_at));
  return {time,challenges,promos};
 }
 function alignSelectedPlace() {
  const rail = $('customer-hero').querySelector('.customer-places');
  const button = rail?.querySelector('[aria-pressed=true]');
  if (!button) return;
  const container = rail.getBoundingClientRect();
  const chip = button.getBoundingClientRect();
  if (chip.left < container.left) rail.scrollLeft += chip.left-container.left-2;
  else if (chip.right > container.right) rail.scrollLeft += chip.right-container.right+2;
 }
 function goalPicker(c){
  const time=context.snapshot.server_time,selectedReward=chooseReward(context.snapshot.rewards,c,time,preferred);
  const list=context.snapshot.rewards.filter(r=>r.club_id===c.id&&rewardProgress(r,c,time).known&&rewardProgress(r,c,time).available).sort((a,b)=>a.points_cost-b.points_cost||String(a.id).localeCompare(String(b.id)));
  if(list.length<2)return '';const choices=list.slice(0,3);if(selectedReward&&!choices.some(r=>r.id===selectedReward.id))choices[choices.length-1]=selectedReward;
  return '<section class="customer-goal-picker"><div class="customer-section-heading"><h2 id="customer-goal-title">¿Cuál será tu próximo premio?</h2><button type="button" class="text-button" data-customer="open-rewards">Ver todos '+icon('arrow')+'</button></div><div class="customer-goal-options" role="group" aria-labelledby="customer-goal-title">'+choices.map(r=>{const p=rewardProgress(r,c,time);return '<button type="button" data-customer="choose-goal" data-id="'+e(r.id)+'" aria-pressed="'+String(r.id===selectedReward?.id)+'"><span class="customer-option-icon" aria-hidden="true">'+icon('gift')+'</span><span><strong>'+e(r.title)+'</strong><small>'+number(p.cost)+' puntos · '+(p.ready?'Puedes canjearlo':'Faltan '+number(p.remaining))+'</small></span><span class="customer-option-state" aria-hidden="true">'+icon(r.id===selectedReward?.id?'check':'arrow')+'</span></button>';}).join('')+'</div></section>';
 }
 function renderMore(c,activities){const snapshot=context.snapshot,level=levelProgress(c.visits_count);
  const challenges = activities.challenges.slice(0,2), promos = activities.promos.slice(0,3);
  const entries=customerActivity(snapshot,studio,c.id);
  $('customer-more').innerHTML='<section class="customer-journey"><div class="customer-section-heading"><h2>Tu constancia se nota.</h2><span>'+e(c.name)+'</span></div><div class="customer-journey-grid"><article class="customer-level">'+icon('star')+'<h3>'+e(level.label)+'</h3><p>'+number(level.count)+(level.count===1?' visita confirmada':' visitas confirmadas')+'</p>'+meter(level.percent,level.next?number(level.count)+' de '+level.target+' visitas para '+level.next:'Nivel Preferente alcanzado')+'<p>'+(level.next?'<strong>'+number(level.remaining)+(level.remaining===1?' visita':' visitas')+'</strong> para ser '+e(level.next)+'.':'Gracias por seguir volviendo.')+'</p><small>El nivel reconoce visitas. Los beneficios los define el negocio.</small></article>'+challenges.map(({challenge:ch,progress:p})=>{return '<article class="customer-challenge"><div class="customer-bonus">'+icon('spark')+'<strong>+'+number(ch.bonus_points)+' puntos</strong></div><h3>'+e(ch.title)+'</h3><p>'+number(p.count)+' de '+number(ch.target_visits)+' visitas confirmadas</p>'+meter(Math.min(100,p.count/ch.target_visits*100),'Avance de '+ch.title)+'<p>'+(p.claimed?'Bono recibido. Gracias por volver.':p.canClaim?'Tu reto está completo. Solicita tu bono.':number(p.remaining)+(p.remaining===1?' visita':' visitas')+' para completar este reto.')+'</p><button type="button" class="button button-outline" data-studio-action="claim-challenge" data-id="'+e(ch.id)+'" '+(!p.canClaim?'disabled':'')+'>'+(p.claimed?'Bono recibido':'Recibir mi bono')+'</button></article>';}).join('')+'</div></section>'+
   (promos.length?'<section class="customer-offers"><div class="customer-section-heading"><h2>Algo para tu próxima visita.</h2><button type="button" class="text-button" data-go="promotions">Ver promociones '+icon('arrow')+'</button></div><div class="customer-promo-rail">'+promos.map(p=>'<article data-kind="'+e(p.promotion_kind)+'"><h3>'+e(p.title)+'</h3>'+(p.promotion_kind==='discount'?'<strong>'+number(p.value)+'% de descuento</strong>':'')+'<p>'+e(p.description)+'</p><small>Hasta '+e(date(p.ends_at))+'</small><button type="button" class="text-button" data-go="promotions">Ver condiciones '+icon('arrow')+'</button></article>').join('')+'</div></section>':'')+
   '<section class="customer-history"><div class="customer-section-heading"><h2>Tu historia más reciente.</h2><button type="button" class="text-button" data-go="visits">Ver mis visitas '+icon('arrow')+'</button></div>'+(entries.length?'<ol class="customer-timeline">'+entries.map(r=>'<li><span class="customer-event-icon" aria-hidden="true">'+icon(r.icon)+'</span><div><h3>'+e(r.title)+'</h3><p>'+e(r.detail)+'</p><time datetime="'+e(r.at)+'">'+e(date(r.at))+'</time></div><button type="button" class="text-button" data-go="'+r.view+'">Ver '+icon('arrow')+'</button></li>').join('')+'</ol>':'<p class="customer-empty-note">Las visitas confirmadas, tus canjes y tus movimientos aparecerán aquí.</p>')+'</section>';
 }
 function syncFilters(){$('customer-reward-club').innerHTML='<option value="">Todos mis negocios</option>'+context.snapshot.clubs.map(c=>'<option value="'+e(c.id)+'" '+(rewardClub===c.id?'selected':'')+'>'+e(c.name)+'</option>').join('');for(const b of $('customer-reward-filters').querySelectorAll('[data-customer="filter"]'))b.setAttribute('aria-pressed',String(b.dataset.id===kind));}
 function rewardDetails(reward,c,serverTime){if(!active())return '';const p=rewardProgress(reward,c,serverTime);if(!p.known||!p.available)return '';return '<div class="customer-reward-detail" data-ready="'+p.ready+'">'+meter(p.percent,p.ready?'Puntos suficientes para '+reward.title:number(p.points)+' de '+number(p.cost)+' puntos')+'<p>'+(p.ready?icon('check')+' Ya tienes los puntos':number(p.points)+' / '+number(p.cost)+' puntos · Faltan '+number(p.remaining))+'</p>'+(!p.ready?'<button type="button" class="text-button" data-customer="focus-reward" data-id="'+e(reward.id)+'">Ver mi avance '+icon('arrow')+'</button>':'')+'</div>';}
 function filterRewards(list){return active()?filterCustomerRewards(list,context.snapshot.clubs,{kind,clubId:rewardClub,serverTime:context.snapshot.server_time}):list;}
 function reveal(){motion.hero();}
 function onNavigate(next){if(!active()||next===motionView)return;motionView=next;if(next==='home'){alignSelectedPlace();motion.hero();}else if(next==='rewards')motion.rewards();else motion.view(next);}
 document.addEventListener('click',event=>{const b=event.target.closest('[data-customer]');if(!b||!active())return;const {customer:action,id}=b.dataset;if(action==='place'){if(!context.snapshot.clubs.some(c=>c.id===id))return;selected=id;preferred='';render({animate:true});Array.from($('customer-hero').querySelectorAll('[data-customer="place"]')).find(n=>n.dataset.id===id)?.focus({preventScroll:true});}if(action==='open-rewards'){rewardClub=selected;kind='all';syncFilters();onFilter();navigate('rewards');}if(action==='filter'){kind=id;syncFilters();onFilter();motion.rewards();}if(action==='choose-goal'){const r=context.snapshot.rewards.find(r=>r.id===id&&r.club_id===selected);if(!r)return;const p=rewardProgress(r,club(),context.snapshot.server_time);if(!p.known||!p.available)return;preferred=r.id;render({animate:true});const heading=$('customer-hero').querySelector('h2');heading?.setAttribute('tabindex','-1');heading?.focus();}if(action==='focus-reward'){const r=context.snapshot.rewards.find(r=>r.id===id);if(!r||!context.snapshot.clubs.some(c=>c.id===r.club_id))return;selected=r.club_id;preferred=r.id;render();navigate('home');reveal();}});
 $('customer-reward-club').addEventListener('change',event=>{if(!active())return;rewardClub=event.target.value;onFilter();motion.rewards();});
 return {update,updateStudio,clear,rewardDetails,filterRewards,onNavigate,hasFilter:()=>active()&&(kind!=='all'||!!rewardClub)};
}
