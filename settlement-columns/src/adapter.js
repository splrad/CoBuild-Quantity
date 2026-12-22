'use strict';
const {sync}=require('./columns');
class ApiError extends Error {}
function ok(x,msg){if(!x)throw new ApiError(msg);}
async function makeClient(context, bound) {
 const base=context.baseToken;
 ok(/^[a-zA-Z0-9]{20,38}$/.test(base),'缺少当前库标识');
 ok(bound===base,'未绑定当前项目，复制后须重新核对');
 const root='https://open.feishu.cn/open-apis/base/v3/bases/'+base+'/tables';
 // 飞书代理只向官方令牌端点附加 Basic，应用密钥不进入节点参数。
 let access;
 try {
   const res=await context.fetch('https://accounts.feishu.cn/oauth/v3/token',{
     method:'POST',redirect:'error',headers:{'Content-Type':'application/x-www-form-urlencoded'},
     body:'grant_type=client_credentials'
   },'settlementApp');
   if(res.status===200) access=(await res.json()).access_token;
 } catch {}
 ok(typeof access==='string'&&access.length>0,'未取得应用授权，请检查飞书连接');
 async function request(path,method='GET',body){
   for(let attempt=0;attempt<3;attempt++){
     const retry=method==='GET' && attempt<2;
     try{
       const init={method,redirect:'error',headers:{'Content-Type':'application/json',Authorization:'Bearer '+access}};
       if(body)init.body=JSON.stringify(body);
       const res=await context.fetch(root+path,init);
       if(retry&&(res.status===429||res.status>=500)){await new Promise(resolve=>setTimeout(resolve,600*(attempt+1)));continue;}
       const d=await res.json();
       const code=Number.isInteger(d.code)?d.code:'未知';
       ok(res.status>=200&&res.status<300&&d.code===0,'飞书接口未通过，HTTP '+Number(res.status)+'，业务码 '+code);
       return d.data;
     }catch(e){
       if(e instanceof ApiError)throw e;
       if(!retry)throw new ApiError(method==='GET'?'无法读取，请核查单库授权及 API 版本':'写入结果待核对，请先回读再重试');
     }
   }
 }
 const id=(s,re)=>{ok(re.test(s),'标识异常');return s};
 async function list(path,key){
   const v=await request(path);
   ok(v && Array.isArray(v[key]) && v.total===v[key].length && !v.has_more,'结果不完整，暂停处理');
   return v[key];
 }
 {
   // 当前项目有 21 张表，默认分页仅 20 张。超出单页时仍须拒绝不完整结果。
   const ts=await list('?limit=200&offset=0','tables');
   const table=name=>{const t=ts.filter(t=>t.name===name);ok(t.length===1,'目标表不唯一');return id(t[0].id,/^tbl[a-zA-Z0-9]+$/)};
   ok(table('单位信息表')===context.tableID,'触发器应绑定当前库的单位信息表');
   const q='/'+table('工程量计算明细表');
   table('分包结算明细');
   const visible=v=>q+'/views/'+id(v,/^vew[a-zA-Z0-9]+$/)+'/visible_fields';
   return {
     fields:()=>list(q+'/fields?limit=300&offset=0','fields'),
     views:()=>list(q+'/views?limit=200&offset=0','views'),
     visible:async v=>{const r=await request(visible(v));const cols=Array.isArray(r)?r:r&&r.visible_fields;
       ok(Array.isArray(cols)&&cols.every(x=>typeof x==='string'),'无法读出列序');return cols},
     setVisible:(v,cols)=>request(visible(v),'PUT',{visible_fields:cols}),
     write:a=>a.op==='create'?request(q+'/fields','POST',a.def):request(q+'/fields/'+id(a.id,/^fld[a-zA-Z0-9]+$/),'PUT',a.def)
   };
 };
}
async function execute(params,context){
 try{
   const api=await makeClient(context,params.bound);
   const data=await sync(params.roster,api,params.mode==='执行');
   return {code:0,data:{...data,detail:'名单 '+data.units+' 家，涉及 '+data.writes+' 列、'+data.views+' 个视图'},msg:'success'};
 }catch(e){
   // 错误作为业务状态交下一节点，禁止泄露授权信息及业务数据。
   const msg = e instanceof ApiError || /^(名单|同一|存在|累计|重复|归属|请核对|对照|未找到|建列|公式|原字段|有其他|视图)/.test(e.message)
     ? e.message
     : '请复核字段和视图';
   return {code:0,data:{status:'检查失败',detail:msg,units:0,writes:0,views:0},msg:'success'};
 }
}
module.exports={execute,makeClient};
