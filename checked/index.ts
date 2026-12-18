import { basekit, FieldType, field, FieldComponent, FieldCode } from '@lark-base-open/faas-sdk';
import { calculate, unpack } from './quantity';

// Feishu may retain an earlier numeric cell on a null write. Bind the result to
// its exact source, so a formula can reject stale responses, including clears.
// The only delimiter that matters is the first one. Remarks may contain pipes.
export function receipt(value: unknown): string {
  const quantity = calculate(value);
  if (quantity === null) return '!';
  // Keep tiny values in decimal notation for VALUE() across locales.
  const [digits, exponent] = Math.abs(quantity).toString().split('e-');
  const number = exponent === undefined ? String(quantity)
    : (quantity < 0 ? '-' : '') + '0.' + '0'.repeat(Number(exponent) - 1) + digits.replace('.', '');
  return 'Q' + number + '|' + unpack(value);
}

const { t } = field;
basekit.addField({
  i18n: { messages: {
    'zh-CN': { source: '计算式（文本）' },
    'en-US': { source: 'Expression (text)' },
    'ja-JP': { source: '計算式（テキスト）' }
  } },
  formItems: [{
    key: 'expression',
    label: t('source'),
    component: FieldComponent.FieldSelect,
    props: { supportType: [FieldType.Text] },
    validator: { required: true }
  }],
  resultType: { type: FieldType.Text },
  execute: async params => ({
    code: FieldCode.Success,
    data: receipt(params?.expression)
  })
});

export default basekit;
