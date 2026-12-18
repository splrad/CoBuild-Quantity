// 每条记录独立计算。只解析限定的数学文法，不执行输入中的代码。
import Decimal from 'decimal.js';

const LIMIT = 4096;
const MAX = 1e15;
// 不改变同一 FaaS 进程内其他模块的 Decimal 设置。MOD 的符号跟随除数。
const PRECISION = 48;
const GUARD_DIGITS = 16;
const D = Decimal.clone({
  precision: PRECISION + GUARD_DIGITS,
  rounding: Decimal.ROUND_HALF_UP,
  modulo: Decimal.ROUND_FLOOR
});
const PI = D.acos(-1);
export class InputError extends Error {}
function fail(message: string): never { throw new InputError(message); }

function stable(x: Decimal): Decimal {
  // 循环小数或开方的末位误差会跨过取整边界，例如 1/3*3 和 SQRT(2)^2。
  // 48 位有效数字内不做收敛。额外计算 16 位，只有最后 4 个保护位
  // 出现偏差且前 12 个保护位与 48 位结果一致时，才使用该结果。
  if (x.sd() <= PRECISION) return x;
  const candidate = x.toSD(PRECISION);
  return x.toSD(D.precision - 4).eq(candidate) ? candidate : x;
}

function checked(x: Decimal): Decimal {
  if (!x.isFinite() || x.abs().gte(MAX) || x.e < -324) fail('数值超出范围或无定义');
  return stable(x);
}

function normalized(input: string): string {
  if (input.length > LIMIT) fail('算式超过4096字符');
  // 以空格分隔注释两侧，禁止把 1[注]2 拼成 12。
  let depth = 0, expression = '';
  for (const c of input) {
    if ('[［【'.includes(c)) { depth++; expression += ' '; }
    else if (']］】'.includes(c)) { if (!depth) fail('注释缺少左方括号'); depth--; }
    else if (!depth) expression += c;
  }
  if (depth) fail('注释缺少右方括号');
  return expression.replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 65248))
    .replace(/[×·⋅]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-')
    .replace(/[πΠ]/g, ' PI ').trim().replace(/^=/, '').trim().toUpperCase();
}

function rounded(x: Decimal, digits: Decimal, mode: Decimal.Rounding): Decimal {
  if (!digits.isInt() || digits.abs().gt(12)) fail('位数须为 -12 至 12 的整数');
  return x.toNearest(new D(10).pow(digits.neg()), mode);
}

function powerOf(a: Decimal, b: Decimal): Decimal {
  if (b.abs().gt(1000) || (a.isZero() && b.lte(0))) fail('幂运算超出范围');
  return checked(a.pow(b));
}

function radians(degrees: Decimal): Decimal {
  return degrees.mul(PI).div(180);
}

function trig(name: string, x: Decimal): Decimal {
  // 仅对整倍数的特殊角消除 π 换算尾差，不把普通小量或接近零的角度截为零。
  const steps = stable(x.mul(12).div(PI));
  if (steps.isInt()) {
    const k = steps.mod(24).toNumber(); // 每步 15°，负角归入同一周期
    if (k % 6 === 0) {
      if (name === 'SIN') return new D([0, 1, 0, -1][k / 6]);
      if (name === 'COS') return new D([1, 0, -1, 0][k / 6]);
      if (k % 12 !== 0) fail('正切无定义');
      return new D(0);
    }
    if (name === 'TAN' && k % 3 === 0) return new D(k % 12 === 3 ? 1 : -1);
    if (name === 'SIN' && k % 4 === 2) return new D(k < 12 ? 0.5 : -0.5);
    if (name === 'COS' && k % 4 === 0) return new D(k === 4 || k === 20 ? 0.5 : -0.5);
  }
  if (name === 'SIN') return x.sin();
  if (name === 'COS') return x.cos();
  return x.sin().div(x.cos());
}

function fn(name: string, args: Decimal[]): Decimal {
  const [x, y] = args;
  if (name === 'PI' && args.length === 0) return PI;
  if (!args.length) fail('缺少参数');
  switch (name) {
    case 'MIN': return D.min(...args);
    case 'MAX': return D.max(...args);
    case 'SUM':
    case 'AVERAGE': {
      // 与逐项相加使用相同的尾差处理，平均值只在除以项数后检查范围。
      const total = args.reduce((a, b) => stable(a.add(b)));
      return name === 'SUM' ? total : total.div(args.length);
    }
  }
  if (args.length === 2) {
    switch (name) {
      case 'POWER': return powerOf(x, y);
      case 'ROUND': return rounded(x, y, D.ROUND_HALF_UP);
      case 'ROUNDUP': return rounded(x, y, D.ROUND_UP);
      case 'ROUNDDOWN':
      case 'TRUNC': return rounded(x, y, D.ROUND_DOWN);
      case 'LOG': return x.log(y);
      case 'MOD':
      case 'CEILING':
      case 'FLOOR': {
        if (y.isZero() || (name !== 'MOD' && y.isNeg())) fail('步长或除数无效');
        // 先消除循环小数造成的整倍数尾差，避免取整时跨过整个步长。
        // 商过大时小数位可能已丢失，交由原生取余和取整算法处理。
        const quotient = stable(x.div(y));
        if (quotient.e < PRECISION && quotient.isInt()) return name === 'MOD' ? new D(0) : x;
        return name === 'MOD' ? x.mod(y)
          : x.toNearest(y, name === 'CEILING' ? D.ROUND_CEIL : D.ROUND_FLOOR);
      }
    }
  }
  if (args.length !== 1) fail('函数名或参数数量有误');
  switch (name) {
    case 'ABS': return x.abs();
    case 'SQRT': return x.sqrt();
    case 'INT':
    case 'FLOOR': return x.floor();
    case 'CEILING': return x.ceil();
    case 'TRUNC': return x.trunc();
    case 'RADIANS': return radians(x);
    case 'DEGREES': return x.mul(180).div(PI);
    case 'SIN':
    case 'COS':
    case 'TAN': return trig(name, x);
    case 'ASIN': return x.asin();
    case 'ACOS': return x.acos();
    case 'ATAN': return x.atan();
    case 'LN': return x.ln();
    case 'LOG':
    case 'LOG10': return x.log();
    case 'EXP':
      if (x.lt(-746) || x.gt(35)) fail('指数超出范围');
      return x.exp();
    default: fail('未知函数');
  }
}

export function measure(input: string): number {
  const expr = normalized(input);
  if (!expr) fail('缺少算式');
  // 单独识别运算符 X，保留 MAX、EXP 等函数名，也允许 PIx2 和 2xMAX(...)。
  const tokens = expr.match(/(?:[0-9]+(?:[.][0-9]*)?|[.][0-9]+)|PI(?=X)|X|LOG10|[A-Z]+|\S/g) || [];
  if (tokens.length > 1600) fail('算式过长，请拆分');
  let i = 0, depth = 0;
  function take(s: string) {
    if (tokens[i] !== s) return false;
    i++;
    return true;
  }
  function close() { if (!take(')')) fail('括号不匹配或缺少运算符'); }
  function primary(): Decimal {
    if (take('(')) {
      const n = sum();
      close();
      return n;
    }
    const token = tokens[i++];
    if (!token) fail('算式不完整');
    if (/^(?:[0-9]|\.[0-9])/.test(token)) {
      if (token.replace('.', '').replace(/^0+/, '').length > 15) fail('单个数超过15位有效数字');
      return checked(new D(token));
    }
    if (!/^[A-Z]/.test(token)) fail('括号、数字或运算符有误');
    if (!take('(')) {
      if (token === 'PI') return PI;
      fail('不支持的变量或缺少函数括号');
    }
    const args: Decimal[] = [];
    if (!take(')')) {
      do { args.push(sum()); } while (take(','));
      close();
    }
    return checked(fn(token, args));
  }
  function unary(): Decimal {
    if (++depth > 64) fail('嵌套过深');
    const negative = take('-');
    if (!negative) take('+');
    let v = primary();
    if (take('°')) v = checked(radians(v));
    else if (take('%')) v = checked(v.div(100));
    if (take('^') || take('²') || take('³')) {
      if (negative) fail('负号与乘方请用括号明确顺序');
      const op = tokens[i - 1];
      v = powerOf(v, op === '^' ? unary() : new D(op === '²' ? 2 : 3));
    }
    depth--;
    return checked(negative ? v.neg() : v);
  }
  function product(): Decimal {
    let a = unary();
    while (i < tokens.length) {
      if (take('*') || take('X')) a = checked(a.mul(unary()));
      else if (take('/')) a = checked(a.div(unary()));
      else break;
    }
    return a;
  }
  function sum(): Decimal {
    let a = product();
    while (i < tokens.length) {
      if (take('+')) a = checked(a.add(product()));
      else if (take('-')) a = checked(a.sub(product()));
      else break;
    }
    return a;
  }
  const result = sum();
  if (i !== tokens.length) fail('多余字符、缺少运算符或括号不匹配');
  // 只有最终结果才按回执的 15 位有效数字转回 number。
  const value = checked(result.toSD(15)).toNumber();
  if (value === 0 && !result.isZero()) fail('结果过小');
  return value === 0 ? 0 : value;
}

export function unpack(source: unknown): string {
  if(typeof source==='string')return source;
  if(source==null)return '';
  if(!Array.isArray(source))fail('请选择纯文本字段');
  return source.map(p=>{
    if (typeof p==='string')return p;
    if(!p||typeof p.text!=='string'||(p.type&&p.type!=='text'))fail('请使用纯文本，不要带链接或提及');
    return p.text;
  }).join('');
}

export function calculate(value: unknown): number | null {
  try {
    return measure(unpack(value));
  } catch (error) {
    if (error instanceof InputError) return null;
    throw error;
  }
}
