'use strict';
const {basekit,ActionResultType,ActionComponent,AuthorizationType}=require('@lark-base-open/faas-sdk');
const {execute}=require('./adapter');
basekit.addDomainList(['accounts.feishu.cn','open.feishu.cn']);
function input(key,label,allowReference){
  return {key,label,component:ActionComponent.Input,props:{mode:'input',allowReference},validator:{required:true}};
}
basekit.addAction({
 id:'settlementColumns', name:'核对与补建结算列',
 desc:'限当前项目。按单位编号核对普通与含调整净量、修复列序，返回结果供工作流分支判断。',
 authorizations:[{
  id:'settlementApp',label:'飞书自建应用授权',platform:'base',required:true,type:AuthorizationType.Basic,
  params:{usernamePlaceholder:'App ID',passwordPlaceholder:'App Secret'},
  instructionsUrl:'https://open.feishu.cn/document/uAjLw4CM/ukTMukTMukTM/authentication-management/access-token/tenant_access_token',
  icon:{light:'',dark:''}
 }],
 formItems:[
  input('bound','当前项目多维表格 ID（复制后重新绑定）',false),
  input('roster','引用单位信息表的结算列同步名单',true),
  input('mode','仅填“执行”时写入，其他值只读',false)
 ],
 resultType:{type:ActionResultType.Object,extra:{properties:[
  {key:'status',label:'检查结果',type:ActionResultType.String},
  {key:'detail',label:'检查说明',type:ActionResultType.String},
  {key:'units',label:'单位数',type:ActionResultType.Number},
  {key:'writes',label:'涉及列数',type:ActionResultType.Number},
  {key:'views',label:'涉及视图数',type:ActionResultType.Number}
 ]}},execute
});
module.exports=basekit;
