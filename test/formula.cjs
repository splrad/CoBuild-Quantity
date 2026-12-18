const assert = require('node:assert/strict');
const pkg = require('../formula/effective-quantity.json');

// Check the actual upload artifact. Feishu evaluates the formula on the server.
// Keep plain field names here: unexpanded template variables can silently give blanks.
assert.equal(pkg.fields.length, 1);
const spec = pkg.fields[0];
assert.equal(spec.name, '工程量');
assert.equal(spec.customFieldId, 'CoBuild_Effective_Quantity');
assert.equal(spec.fieldType, 20);
assert.equal(spec.presetFieldConfig.fieldProperty.dataType.type, 2);
assert.equal(spec.showNativeFieldEditor, false);
assert.equal(spec.disableNativeCellOperate, true);
assert.deepEqual(spec.uiSchema.fieldsConfigEditor.props.schema.items, []);

const expression = '[计算式]';
const receipt = '[工程量计算]';
const split = `FIND("|",${receipt})`;
const source = `MID(${receipt},${split}+1,LEN(${receipt}))`;
const quantity = `VALUE(MID(${receipt},2,${split}-2))`;
const matches = `AND(NOT(ISBLANK(${expression})),LEFT(${receipt},1)="Q",${source}=${expression})`;
assert.equal(spec.externalData.formulaTemplate, `IFERROR(IF(${matches},${quantity},""),"")`);
console.log('Formula package passed: fixed field names, input check, numeric value, blank fallback');
