// 飞书云端节点业务逻辑。api 只允许访问当前库工程量计算明细表的三个接口。
'use strict';
const target = '分包结算对照';
const exclude = ',CurrentValue.[计量类型]!="特殊调整",NOT(CONTAINTEXT(CurrentValue.[生成标识],"|调整冲回|"))';
const source = 'IF([结算口径核对]!="口径或单位异常",[分包结算明细].FILTER(AND(CurrentValue.[算量编号]=[算量文本],CurrentValue.[计量口径]="同图纸口径",CurrentValue.[算量单位]=[单位],CurrentValue.[结算单位]=[单位]'+exclude+')).[已结增减量].LISTCOMBINE().SUM(),"")';
const demand = (test,msg)=>{if(!test)throw new Error(msg)};
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function roster(raw) {
  const list=String(raw||'').replace(/｜检查\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/,'');
  if (!list) return [];
  const seen=new Map();
  for (const part of list.split('；')){
    const m=/^(DW-\d+)｜([^｜；\r\n]+)$/.exec(part);
    demand(m&&m[2].trim()===m[2]&&m[2].length,'名单格式异常，请核对单位简称、编号');
    demand(!seen.has(m[1])||seen.get(m[1])===m[2],'同一单位编号对应多个简称');
    seen.set(m[1],m[2]);
  }
  const result=Array.from(seen).sort(([x],[y])=>x.localeCompare(y));
  demand(new Set(result.map(([,s])=>s.toLowerCase())).size===result.length,'存在相同单位简称，暂停建列');
  return result;
}
function plan(raw, fields) {
  const people = roster(raw);
  const reserved=fields.filter(f=>f.name==='累计已结');
  demand(reserved.length===1 && reserved[0].expression===source,'累计已结公式已变，请核对口径');
  const actions=[], names=[], original=new Map(),rename=new Map(),managed=[];
  for (const [uid,title] of people) {
    const predicate=',CurrentValue.[分包单位编号]="'+uid+'"';
    for (const [role,suffix] of [['普通','·已结'],['调整','·含调整已结']]) {
      const name=title+suffix, mark='筑联结算列 '+uid+' '+role;
      const expression=source.replace(exclude,predicate+(role==='普通'?exclude:''));
      const owned=fields.filter(f=>{
        const marked=(f.description||'').split('\n')[0]===mark;
        const match=(f.expression||'').includes(predicate.slice(1));
        return marked || (!/^筑联结算列 /.test(f.description||'') && f.name.endsWith(suffix) && match);
      });
      const byName=fields.find(f=>f.name===name);
      demand(owned.length<=1&&(!byName||owned[0]===byName),'重复列或列归属不明 '+uid+' '+role);
      const f=owned[0];
      const def={name,type:'formula',expression,description:mark};
      if(!f){actions.push({op:'create',def});managed.push(name);}
      else {
        const ids=[...(f.expression||'').matchAll(/DW-\d+/g),...(f.description||'').matchAll(/DW-\d+/g)].map(x=>x[0]);
        demand(f.type==='formula'&&ids.every(x=>x===uid)&&!original.has(f.id),'归属冲突 '+uid);
        original.set(f.id,name); rename.set(f.name,name);
        if(f.description)def.description=f.description;
        if(def.description===mark)managed.push(name);
        if(f.style)def.style=f.style;
        if(f.name!==name||f.expression!==expression)actions.push({op:'update',id:f.id,def});
      }
      names.push(name);
    }
  }
  return {actions,names,original,rename,managed};
}
function layout(before,p) {
  const expected={}, active=new Set(p.names);
  for(const [view,list] of Object.entries(before)){
    let cols=list.map(c=>p.rename.get(c)||c);
    if(view===target) {
      cols=cols.filter(c=>!active.has(c));
      const pos=cols.indexOf('工程量'), end=cols.indexOf('累计已结');
      demand(pos>=0&&end===pos+1,'对照区夹有其他字段，停止调整');
      cols.splice(end,0,...p.names);
    } else if (['日常算量','算量汇总','设计变更','算量核查','全部记录','本期结算录入','结算异常与清理','特殊调整录入'].includes(view)) {
      cols=cols.filter(c=>!p.managed.includes(c));
    }
    expected[view]=cols;
  }
  demand(expected[target],'未找到分包结算对照');
  return expected;
}
async function sync(raw,api,apply=false) {
  if(!roster(raw).length)return {units:0,writes:0,views:0,status:'名单为空'};
  const fields=await api.fields(), p=plan(raw,fields), views=await api.views();
  demand(views.length>0&&new Set(views.map(v=>v.name)).size===views.length&&views.every(v=>v.type==='grid'),'请核对算量视图类型');
  async function read(){
    const pairs=[];
    for (let i=0;i<views.length;i+=3) pairs.push(...await Promise.all(views.slice(i,i+3).map(async v=>[v.name,await api.visible(v.id)])));
    return Object.fromEntries(pairs);
  }
  const before=await read(), goal=layout(before,p);
  const result={units:p.names.length/2,writes:p.actions.length,views:0,status:apply?'检查通过':'只读核对'};
  if(!apply)return {...result,views:views.filter(v=>!eq(before[v.name],goal[v.name])).length};
  const sig=fs=>fs.map(f=>[f.id,f.name,f.expression,f.type,f.description]).sort((a,b)=>a[0].localeCompare(b[0]));
  if(p.actions.length){
    demand(eq(sig(fields),sig(await api.fields())),'建列前字段变化，请重试');
    for(const a of p.actions)await api.write(a);
  }
  const check=async()=>{
    const now=await api.fields();
    demand(!plan(raw,now).actions.length,'公式或名称未通过回读');
    for(const [id,name] of p.original)demand(now.some(f=>f.id===id&&f.name===name),'原字段编号变化');
    demand(now.length===fields.length+p.actions.filter(a=>a.op==='create').length,'有其他字段变更');
  };
  await check();
  const active=new Set(p.names);
  const current=await read();
  for(const v of views) {
    const a=current[v.name], b=goal[v.name];
    demand(eq(a.filter(c=>!active.has(c)),b.filter(c=>!active.has(c))),'视图有其他变动，请重试');
    if(!eq(a,b)){
      demand(eq(await api.visible(v.id),a),'视图列序已变化');
      await api.setVisible(v.id,b);
      result.views++;
    }
  }
  const final=await read();
  demand(views.every(v=>eq(final[v.name],goal[v.name])),'视图列序未通过回读');
  await check();
  return result;
}
module.exports={source,roster,plan,layout,sync};
