import { basekit, FieldType, field, FieldComponent, FieldCode, NumberFormatter } from '@lark-base-open/faas-sdk';
import { calculate } from './quantity';

const { t } = field;

basekit.addField({
  i18n: {
    messages: {
      'zh-CN': { source: '计算式（选择文本字段）' },
      'en-US': { source: 'Expression (select a text field)' },
      'ja-JP': { source: '計算式（テキスト列を選択）' }
    }
  },
  formItems: [{
    key: 'expression',
    label: t('source'),
    component: FieldComponent.FieldSelect,
    props: { supportType: [FieldType.Text] },
    // Allow an empty source to reach execute so it can invalidate an old number.
    validator: { required: false }
  }],
  resultType: {
    type: FieldType.Number,
    extra: { formatter: NumberFormatter.DIGITAL_ROUNDED_4 }
  },
  execute: async params => ({
    // A successful null write explicitly clears a previously valid value.
    code: FieldCode.Success,
    data: calculate(params?.expression)
  })
});

export default basekit;
