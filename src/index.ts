import { basekit, FieldType, field, FieldComponent, FieldCode, NumberFormatter } from '@lark-base-open/faas-sdk';
import { calculate } from './quantity';
const { t } = field;
basekit.addField({
  i18n: { messages: {
    'zh-CN': {source:'计算式（文本）',display:'算量结果',quantity:'工程量数值',expression:'计算时的原式',state:'计算状态',version:'规则版本',group:'校验分类'},
    'en-US': {source:'Expression (text)',display:'Result',quantity:'Quantity',expression:'Expression used',state:'Status',version:'Version',group:'Validation'},
    'ja-JP': {source:'計算式（テキスト）',display:'計算結果',quantity:'数量',expression:'計算時の式',state:'計算状態',version:'バージョン',group:'判定'}
  }},
  formItems: [{key:'expression',label:t('source'),component:FieldComponent.FieldSelect,
    props:{supportType:[FieldType.Text]},validator:{required:true}}],
  resultType: {type:FieldType.Object,extra:{
    icon:{light:'https://lf3-static.bytednsdoc.com/obj/eden-cn/eqgeh7upeubqnulog/chatbot.svg'},
    properties:[
      {key:'id',type:FieldType.Text,label:t('group'),isGroupByKey:true,hidden:true},
      {key:'display',type:FieldType.Text,label:t('display'),primary:true},
      {key:'quantity',type:FieldType.Number,label:t('quantity'),extra:{formatter:NumberFormatter.DIGITAL_ROUNDED_4}},
      {key:'expression',type:FieldType.Text,label:t('expression')},
      {key:'state',type:FieldType.Text,label:t('state')},
      {key:'version',type:FieldType.Text,label:t('version')}
    ]
  }},
  execute: async params => ({ code:FieldCode.Success, data:calculate(params.expression) })
});
export default basekit;
