const plain = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const code = x => typeof x === 'string' && /^[\w.-]{0,140}$/.test(x);
const list = (x,n) => Array.isArray(x) && x.length <= n && x.every(s=>typeof s==='string'&&s.length<=240);
export function validProfile(p) {
  return plain(p) && typeof p.displayName==='string' && p.displayName.length<=60 &&
    ['az','en','ka','tr'].includes(p.language) && ['navy','teal','plum','orange'].includes(p.avatar) &&
    ['','9','10','11','12','graduate'].includes(p.grade) && /^(20\d\d)?$/.test(p.examYear) &&
    code(p.university) && code(p.program) && (!p.program||!!p.university) &&
    list(p.days,7) && p.days.every(x=>/^[0-6]$/.test(x)) && list(p.subjects,40) && p.subjects.every(code) &&
    Number.isInteger(p.weeklyTests) && p.weeklyTests>=0 && p.weeklyTests<=50 && JSON.stringify(p).length<=8192;
}

export function validRecord(key,value){
  if(typeof key!=='string'||key.length>240||!key||value==null||new TextEncoder().encode(JSON.stringify(value)).length>512000)return false;
  if(key.startsWith('topic:'))return typeof value==='boolean';
  if(/^done-topics(-v2)?$/.test(key)||(key.startsWith('practice:')&&key.includes(':seen:')))return list(value,6000);
  if(key.startsWith('quiz-history:'))return plain(value)&&code(value.quiz)&&code(value.track)&&
    typeof value.title==='string'&&value.title.length<=1000&&Number.isFinite(Date.parse(value.at))&&
    Number.isFinite(value.score)&&Number.isFinite(value.total)&&value.score>=0&&value.total>=value.score&&value.total<=10000;
  if(!key.startsWith('practice:'))return false;
  if(key.startsWith('practice:saved:'))return value===false||typeof value==='string'&&value.length<=1000;
  if(key.includes(':quiz:'))return plain(value)&&list(value.order,1000)&&plain(value.answers)&&plain(value.options)&&
    (value.deadline==null||Number.isSafeInteger(value.deadline));
  if(key.includes(':sheet:'))return list(value,1000)||plain(value)&&Array.isArray(value.answers)&&value.answers.length<=1000&&
    value.answers.every(s=>s===null||typeof s==='string'&&s.length<=10000);
  return plain(value)||Array.isArray(value);
}

// Import only absent keys. Explicit false (a removal) is a real value.
export function mergeGuest(server,guest){
  const merged=new Map(server),conflicts=[];
  for(const [key,local] of guest){
    if(!validRecord(key,local))continue;
    const value=key.startsWith('quiz-history:')?{...local,verified:false}:local;
    if(!merged.has(key))merged.set(key,value);
    else if(key.startsWith('done-topics')||key.includes(':seen:')){
      const before=merged.get(key);
      if(Array.isArray(before))merged.set(key,[...new Set([...before,...value])]);
    }else if(JSON.stringify(value)!==JSON.stringify(merged.get(key)))conflicts.push(key);
  }
  return {merged,conflicts};
}
