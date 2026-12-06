// ── dashboard.js ──
// Connects to Supabase, loads user data, calculates scores, renders charts

const SUPABASE_URL = 'https://qxjvvpcnufkdzfruvvyh.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_olFMO0QTLE429AHrgTM9EQ_BeXdrhvy';
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
 
const MOOD_EMOJI = {1:'😫',2:'😔',3:'😐',4:'😊',5:'😄'};
 
// ── Burnout algorithm ──
function calcBurnout({study_hours,stress_level,missed_deadlines,sleep_hours,physical_activity_mins}){
  const sn = Math.min((study_hours||0)/8,1)*10;
  const tn = stress_level||0;
  const mn = Math.min((missed_deadlines||0)/10,1)*10;
  const ln = Math.min((sleep_hours||0)/10,1)*10;
  const an = Math.min((physical_activity_mins||0)/60,1)*10;
  const score = (0.30*sn)+(0.30*tn)+(0.20*mn)-(0.10*ln)-(0.10*an);
  return Math.min(Math.max(Math.round(score*10),0),100);
}
 
function classifyBurnout(score){
  if(score<40) return{level:'low',label:'Low Risk',color:'#06D6A0'};
  if(score<70) return{level:'moderate',label:'Moderate Risk',color:'#FBBF24'};
  return{level:'high',label:'High Risk',color:'#FF6B6B'};
}
 
let currentUser=null, currentProfile=null, todayLogged=false;
let burnoutChart=null, studyChart=null;
 
// ── Init ──
async function init(){
  const{data:{session}}=await sb.auth.getSession();
  if(!session){window.location.href='auth.html';return;}
  currentUser=session.user;
 
  const{data:profile}=await sb.from('profiles').select('*').eq('id',currentUser.id).single();
  currentProfile=profile;
  if(profile){
    document.getElementById('userName').textContent=profile.name;
    document.getElementById('avatarInitials').textContent=(profile.name?.[0]||'')+(profile.surname?.[0]||'');
    const h=new Date().getHours();
    const g=h<12?'Good morning':h<18?'Good afternoon':'Good evening';
    document.getElementById('greeting').textContent=`${g}, ${profile.name} 👋`;
  }
 
  await loadData();
}
 
async function loadData(){
  const today=new Date().toISOString().split('T')[0];
  const d28=new Date(); d28.setDate(d28.getDate()-28);
 
  const{data:logs}=await sb.from('daily_logs').select('*')
    .eq('user_id',currentUser.id)
    .gte('date',d28.toISOString().split('T')[0])
    .order('date',{ascending:true});
 
  const{data:tasks}=await sb.from('tasks').select('*')
    .eq('user_id',currentUser.id).order('deadline',{ascending:true});
 
  const allLogs=logs||[];
  const allTasks=tasks||[];
  const todayLog=allLogs.find(l=>l.date===today);
  const last7=allLogs.filter(l=>{const d=new Date(l.date);const a=new Date();a.setDate(a.getDate()-7);return d>=a;});
 
  todayLogged=!!todayLog;
 
  if(todayLogged){
    document.getElementById('checkedBanner').style.display='flex';
  }
 
  renderBurnout(todayLog);
  renderProductivity(last7,allTasks);
  renderSleep(last7);
  renderMood(todayLog);
  renderBurnoutChart(last7);
  renderMoodCalendar(allLogs);
  renderDeadlines(allTasks);
  renderStudyChart(last7);
  renderChecklist(todayLog,last7);
  renderStreak(allLogs);
}
 
function renderBurnout(todayLog){
  const ring=document.getElementById('burnoutRing');
  const num=document.getElementById('burnoutNum');
  const status=document.getElementById('burnoutStatus');
  const desc=document.getElementById('burnoutDesc');
  if(!todayLog){num.textContent='--';return;}
  const score=todayLog.burnout_score;
  const cls=classifyBurnout(score);
  ring.style.stroke=cls.color;
  setTimeout(()=>{ring.style.strokeDashoffset=201-(score/100)*201;},100);
  num.textContent=score; num.style.color=cls.color;
  status.textContent=cls.label; status.style.color=cls.color;
  const descs={low:"You're doing great! Keep your current habits.",moderate:"Some indicators are elevated. Check the wellness tips.",high:"High risk. Please review the recommendations below."};
  desc.textContent=descs[cls.level];
  if(cls.level==='high'){const p=document.createElement('div');p.className='pulse-ring';p.style.color=cls.color;document.getElementById('burnoutCircle').appendChild(p);}
}
 
function renderProductivity(last7,tasks){
  const el=document.getElementById('prodScore');
  const label=document.getElementById('prodLabel');
  const bar=document.getElementById('prodBar');
  if(last7.length===0){el.textContent='--';label.textContent='Not enough data yet';label.className='mini-change neutral';return;}
  const totalStudy=last7.reduce((s,l)=>s+(l.study_hours||0),0);
  const weeklyGoal=currentProfile?.weekly_study_goal||20;
  const eff=Math.min(totalStudy/weeklyGoal,1);
  const recent=tasks.filter(t=>{const d=new Date(t.deadline);const a=new Date();a.setDate(a.getDate()-7);return d>=a;});
  const cons=last7.length/7;
  // If the student has no tasks due this week, don't penalize them for an unrelated metric.
  // Redistribute the completion-rate weight (0.4) across study efficiency and consistency instead.
  let score;
  let usedFallback=false;
  if(recent.length===0){
    score=Math.round((eff*0.7+cons*0.3)*100);
    usedFallback=true;
  } else {
    const cr=recent.filter(t=>t.status==='completed').length/recent.length;
    score=Math.round((eff*0.4+cr*0.4+cons*0.2)*100);
  }
  el.textContent=score; bar.style.width=`${score}%`;
  if(score>=75){bar.style.background='var(--accent2)';if(!usedFallback){label.textContent='High Productivity';label.className='mini-change down';}}
  else if(score>=50){bar.style.background='var(--accent4)';if(!usedFallback){label.textContent='Moderate Productivity';label.className='mini-change neutral';}}
  else{bar.style.background='var(--accent3)';if(!usedFallback){label.textContent='Low Productivity';label.className='mini-change up';}}
  if(usedFallback){label.textContent='Based on study activity';label.className='mini-change neutral';}
}
 
function renderSleep(last7){
  const el=document.getElementById('avgSleep');
  const label=document.getElementById('sleepLabel');
  const bar=document.getElementById('sleepBar');
  if(last7.length===0){el.textContent='--';return;}
  const avg=last7.reduce((s,l)=>s+(l.sleep_hours||0),0)/last7.length;
  el.textContent=`${avg.toFixed(1)}h`;
  bar.style.width=`${Math.min((avg/10)*100,100)}%`;
  if(avg<7){label.textContent=`↓ ${(7-avg).toFixed(1)}h below target`;label.className='mini-change up';}
  else{label.textContent='✓ Meeting sleep target';label.className='mini-change down';}
}
 
function renderMood(todayLog){
  const el=document.getElementById('moodEmoji');
  const label=document.getElementById('moodLabel');
  if(!todayLog){el.textContent='—';return;}
  el.textContent=MOOD_EMOJI[todayLog.mood]||'😐';
  const labels={1:'Exhausted',2:'Low',3:'Neutral',4:'Good',5:'Great'};
  label.textContent=`${labels[todayLog.mood]} · logged today`;
  label.className='mini-change neutral';
}
 
function renderBurnoutChart(last7){
  const ctx=document.getElementById('burnoutChart');
  const days=[];
  for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);days.push(d.toISOString().split('T')[0]);}
  const map={};last7.forEach(l=>map[l.date]=l.burnout_score);
  const labels=days.map(d=>new Date(d).toLocaleDateString('en-US',{weekday:'short'}));
  const data=days.map(d=>map[d]??null);
  if(burnoutChart)burnoutChart.destroy();
  burnoutChart=new Chart(ctx,{
    type:'line',
    data:{labels,datasets:[{data,borderColor:'#8B5CF6',backgroundColor:'rgba(139,92,246,0.15)',fill:true,tension:0.4,pointBackgroundColor:'#8B5CF6',pointRadius:4,spanGaps:true}]},
    options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{y:{min:0,max:100,grid:{color:'rgba(255,255,255,0.04)'},ticks:{color:'#6B7280',font:{size:10}}},x:{grid:{display:false},ticks:{color:'#6B7280',font:{size:10}}}}}
  });
}
 
function renderStudyChart(last7){
  const ctx=document.getElementById('studyChart');
  const days=[];
  for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);days.push(d.toISOString().split('T')[0]);}
  const map={};last7.forEach(l=>map[l.date]=l.study_hours);
  const labels=days.map(d=>new Date(d).toLocaleDateString('en-US',{weekday:'short'}));
  const data=days.map(d=>map[d]??0);
  if(studyChart)studyChart.destroy();
  studyChart=new Chart(ctx,{
    type:'bar',
    data:{labels,datasets:[{data,backgroundColor:'#06D6A0',borderRadius:4,maxBarThickness:28}]},
    options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{y:{beginAtZero:true,grid:{color:'rgba(255,255,255,0.04)'},ticks:{color:'#6B7280',font:{size:10}}},x:{grid:{display:false},ticks:{color:'#6B7280',font:{size:10}}}}}
  });
}
 
function renderMoodCalendar(allLogs){
  const grid=document.getElementById('moodGrid');
  document.querySelectorAll('.mcell').forEach(c=>c.remove());
  const map={};allLogs.forEach(l=>map[l.date]=l);
  const cells=[];
  for(let i=27;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);cells.push(d.toISOString().split('T')[0]);}
  const firstDay=new Date(cells[0]).getDay();
  const pad=firstDay===0?6:firstDay-1;
  for(let i=0;i<pad;i++){const c=document.createElement('div');c.className='mcell empty';grid.appendChild(c);}
  const colors={1:'rgba(255,107,107,0.18)',2:'rgba(255,107,107,0.1)',3:'rgba(139,92,246,0.1)',4:'rgba(6,214,160,0.1)',5:'rgba(6,214,160,0.18)'};
  const today=new Date().toISOString().split('T')[0];
  cells.forEach(date=>{
    const c=document.createElement('div');c.className='mcell';
    const log=map[date];
    if(log){c.textContent=MOOD_EMOJI[log.mood]||'';c.style.background=colors[log.mood]||'var(--surface2)';}
    else{c.classList.add('empty');}
    if(date===today)c.style.border='2px solid var(--accent)';
    grid.appendChild(c);
  });
}
 
function renderDeadlines(tasks){
  const container=document.getElementById('deadlinesList');
  const today=new Date();today.setHours(0,0,0,0);
  const in14=new Date();in14.setDate(in14.getDate()+14);
  const upcoming=tasks.filter(t=>t.status!=='completed'&&new Date(t.deadline)>=today&&new Date(t.deadline)<=in14).slice(0,5);
  if(upcoming.length===0){container.innerHTML='<div class="empty-state"><span class="ei">📅</span>No upcoming deadlines in the next 14 days.</div>';return;}
  container.innerHTML=upcoming.map(t=>{
    const dl=new Date(t.deadline);
    const days=Math.ceil((dl-today)/(1000*60*60*24));
    const color=days<=2?'#FF6B6B':days<=5?'#FBBF24':'#06D6A0';
    const bg=days<=2?'rgba(255,107,107,0.07)':days<=5?'rgba(251,191,36,0.07)':'rgba(6,214,160,0.06)';
    return`<div class="deadline-item" style="background:${bg}"><div class="deadline-bar" style="background:${color}"></div><div><div class="deadline-title">${t.title}</div><div class="deadline-sub">Due in ${days} day${days!==1?'s':''}</div></div></div>`;
  }).join('');
}
 
function renderChecklist(todayLog,last7){
  const box=document.getElementById('checklistBox');
  const title=document.getElementById('checklistTitle');
  if(!todayLog){return;}
  const score=todayLog.burnout_score;
  const cls=classifyBurnout(score);
  if(cls.level==='low'){
    title.textContent='✅ You\'re doing great!';
    box.innerHTML='<div class="check-item"><span class="ci">✓</span>Your burnout risk is low — keep up your healthy habits.</div><div class="check-item"><span class="ci">✓</span>Keep logging daily check-ins to track your progress.</div>';
    return;
  }
  title.textContent=cls.level==='high'?'⚠️ High Risk':'💡 Wellness Checklist';
  const recs=[];
  if(todayLog.sleep_hours<7)recs.push('Aim for at least 7 hours of sleep tonight.');
  if(todayLog.stress_level>=7)recs.push('Your stress is high. Take short breaks between study sessions.');
  if((todayLog.physical_activity_mins||0)<30)recs.push('Try 30 minutes of physical activity — it reduces stress significantly.');
  const totalStudy=last7.reduce((s,l)=>s+(l.study_hours||0),0);
  if(totalStudy>40)recs.push('Your weekly study hours are high. Schedule a rest day.');
  if(recs.length===0)recs.push('Keep monitoring your habits — small changes make a big difference.');
  box.innerHTML=recs.map(r=>`<div class="check-item"><span class="ci">💡</span>${r}</div>`).join('');
}
 
function renderStreak(allLogs){
  if(!allLogs.length)return;
  const dates=new Set(allLogs.map(l=>l.date));
  let streak=0,cursor=new Date();
  if(!dates.has(cursor.toISOString().split('T')[0]))cursor.setDate(cursor.getDate()-1);
  while(dates.has(cursor.toISOString().split('T')[0])){streak++;cursor.setDate(cursor.getDate()-1);}
  if(streak>=2){document.getElementById('streakBadge').style.display='flex';document.getElementById('streakCount').textContent=streak;}
}
 
// ── CHECK-IN MODAL ──
document.getElementById('openCheckin').addEventListener('click',()=>{
  if(todayLogged){
    alert("You've already completed today's check-in! Come back tomorrow.");
    return;
  }
  document.getElementById('checkinOverlay').classList.add('open');
});
 
document.getElementById('closeCheckin').addEventListener('click',()=>{
  document.getElementById('checkinOverlay').classList.remove('open');
});
 
document.getElementById('cancelCheckin').addEventListener('click',()=>{
  document.getElementById('checkinOverlay').classList.remove('open');
});
 
document.getElementById('checkinOverlay').addEventListener('click',e=>{
  if(e.target===document.getElementById('checkinOverlay'))document.getElementById('checkinOverlay').classList.remove('open');
});
 
document.getElementById('checkinForm').addEventListener('submit',async e=>{
  e.preventDefault();
  const msg=document.getElementById('checkinMsg');
  const btn=document.getElementById('saveCheckin');
 
  const mood=parseInt(document.getElementById('moodSelect').value);
  const sleep_hours=parseFloat(document.getElementById('sleepInput').value);
  const stress_level=parseInt(document.getElementById('stressSelect').value);
  const study_hours=parseFloat(document.getElementById('studyInput').value)||0;
  const physical_activity_mins=parseInt(document.getElementById('activityInput').value)||0;
 
  if(!mood){msg.textContent='Please select your mood.';msg.className='form-msg error';return;}
  if(!sleep_hours&&sleep_hours!==0){msg.textContent='Please enter your sleep hours.';msg.className='form-msg error';return;}
  if(!stress_level){msg.textContent='Please select your stress level.';msg.className='form-msg error';return;}
 
  btn.disabled=true;btn.textContent='Saving...';
 
  const today=new Date().toISOString().split('T')[0];
 
  // Count missed deadlines
  const{data:tasks}=await sb.from('tasks').select('*').eq('user_id',currentUser.id);
  const missed_deadlines=(tasks||[]).filter(t=>t.status==='pending'&&new Date(t.deadline)<new Date(today)).length;
 
  const burnout_score=calcBurnout({study_hours,stress_level,missed_deadlines,sleep_hours,physical_activity_mins});
 
  const{error}=await sb.from('daily_logs').insert([{
    user_id:currentUser.id,date:today,mood,sleep_hours,stress_level,
    study_hours,physical_activity_mins,burnout_score
  }]);
 
  if(error){
    msg.textContent=error.code==='23505'?'Already submitted today.':error.message;
    msg.className='form-msg error';
    btn.disabled=false;btn.textContent='Save Check-in →';
    return;
  }
 
  msg.textContent='✓ Check-in saved! Updating your dashboard...';
  msg.className='form-msg success';
 
  setTimeout(async()=>{
    document.getElementById('checkinOverlay').classList.remove('open');
    await loadData();
    todayLogged=true;
    document.getElementById('checkedBanner').style.display='flex';
    btn.disabled=false;btn.textContent='Save Check-in →';
    msg.className='form-msg';
    document.getElementById('checkinForm').reset();
  },1200);
});
 
// ── LOGOUT ──
document.getElementById('logoutBtn').addEventListener('click',()=>{
  document.getElementById('logoutOverlay').classList.add('open');
});
document.getElementById('cancelLogout').addEventListener('click',()=>{
  document.getElementById('logoutOverlay').classList.remove('open');
});
document.getElementById('confirmLogout').addEventListener('click',async()=>{
  await sb.auth.signOut();localStorage.clear();window.location.href='../index.html';
});
 
init();

// Mobile sidebar drawer
(function () {
  var sidebar = document.querySelector('.sidebar');
  var ov = document.getElementById('sidebarOverlay');
  var btn = document.getElementById('menuBtn');
  if (!sidebar || !ov || !btn) return;

  function toggle(open) {
    sidebar.classList.toggle('open', open);
    ov.classList.toggle('show', open);
  }

  btn.addEventListener('click', function () { toggle(!sidebar.classList.contains('open')); });
  ov.addEventListener('click', function () { toggle(false); });
  sidebar.querySelectorAll('a').forEach(function (a) {
    a.addEventListener('click', function () { toggle(false); });
  });
  window.addEventListener('resize', function () {
    if (window.innerWidth > 768) toggle(false);
  });
})();
