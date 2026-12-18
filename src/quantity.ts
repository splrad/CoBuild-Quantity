// 每条记录独立计算。只识别下列数学文法，绝不执行用户输入的代码。
export const VERSION = '1.0.0';
const LIMIT = 4096;
const MAX = 1e15;
export class InputError extends Error {}
function fail(message: string): never { throw new InputError(message); }
function checked(x: number): number {
  if (!Number.isFinite(x)) fail('结果无定义或溢出');
  if (Math.abs(x) >= MAX) fail('数值超出范围');
  return x;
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
  return expression.replace(/[！-～]/g, c=>String.fromCharCode(c.charCodeAt(0)-65248))
    .replace(/[×·⋅]/g,'*').replace(/÷/g,'/').replace(/[−–]/g,'-')
    .replace(/[πΠ]/g,' PI ').replace(/²/g,'^2 ').replace(/³/g,'^3 ')
    .trim().replace(/^=/,'').trim().toUpperCase();
}
function rounded(x:number, d:number) {
  if(!Number.isInteger(d) || Math.abs(d)>12) fail('ROUND 位数须为 -12 至 12 的整数');
  const shift=(v:number,k:number)=>{ const [a,b]=String(v).split('e'); return Number(a+'e'+(Number(b||0)+k)); };
  return Math.sign(x)*shift(Math.round(shift(Math.abs(x),d)),-d);
}
function powerOf(a:number,b:number) {
  if(Math.abs(b)>1000 || (a===0 && b<=0)) fail('幂运算超出范围');
  return checked(Math.pow(a,b));
}
function fn(name:string,args:number[]):number {
  const [x,y]=args;
  if (name==='PI' && args.length===0) return Math.PI;
  if (name==='ROUND' && args.length===2) return rounded(x,y);
  if (name==='POWER' && args.length===2) return powerOf(x,y);
  if (args.length!==1) fail('函数名或参数数量有误');
  switch(name) {
    case 'ABS':return Math.abs(x);
    case 'SQRT':if(x<0) fail('负数不能开平方');return Math.sqrt(x);
    case 'RADIANS':return x*Math.PI/180;
    case 'DEGREES':return x*180/Math.PI;
    case 'SIN':return Math.sin(x);
    case 'COS':return Math.cos(x);
    case 'TAN':if(Math.abs(Math.cos(x))<1e-14) fail('正切无定义');return Math.tan(x);
    default:fail('未知函数，仅支持规定的数学函数');
  }
}
export function measure(input:string):number {
  const expr = normalized(input);
  if(!expr) fail('缺少算式');
  const tokens=expr.match(/(?:[0-9]+(?:[.][0-9]*)?|[.][0-9]+)|[A-Z]+|\S/g) || [];
  if(tokens.length>1600) fail('算式过长，请拆分');
  let i=0, depth=0;
  function take(s:string) { if(tokens[i]!==s)return false; i++;return true; }
  function close(){ if(!take(')'))fail('括号不匹配或缺少运算符'); }
  function primary():number {
    if(take('(')){const n=sum();close();return n;}
    const token=tokens[i++];
    if(!token)fail('算式不完整');
    if(/^[0-9.]/.test(token)){
      if(token.replace('.','').replace(/^0+/,'').length>15)fail('单个数超过15位有效数字');
      return checked(Number(token));
    }
    if(!/^[A-Z]+$/.test(token))fail('括号、数字或运算符有误');
    if(!take('(')){
      if(token==='PI')return Math.PI;
      fail('不支持的变量或缺少函数括号');
    }
    const args:number[]=[];
    if(!take(')')){
      args.push(sum()); if(take(','))args.push(sum()); close();
    }
    return checked(fn(token,args));
  }
  function unary():number {
    if(++depth>64)fail('嵌套过深');
    let sign=1;
    if(take('-'))sign=-1;else take('+');
    let v=primary();
    if(take('°'))v=v*Math.PI/180;
    if(take('^')){
      if(sign<0)fail('负号与乘方请用括号明确顺序');
      v=powerOf(v,unary());
    }
    depth--;
    return checked(sign*v);
  }
  function product():number {
    let a=unary();
    while(i<tokens.length){
      if(take('*'))a=checked(a*unary());
      else if(take('/')){const b=unary();if(b===0)fail('除数为零');a=checked(a/b);}
      else break;
    }
    return a;
  }
  function sum():number {
    let a=product();
    while(i<tokens.length){
      if(take('+'))a=checked(a+product());
      else if(take('-'))a=checked(a-product());
      else break;
    }
    return a;
  }
  const result=sum();
  if(i!==tokens.length)fail('多余字符、缺少运算符或括号不匹配');
  return Number(checked(result).toPrecision(15));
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
export function calculate(value:unknown) {
  let expression='';
  try {
    expression=unpack(value);
    const quantity=measure(expression);
    return { id:'ok', display:String(quantity), quantity, expression, state:'计算成功', version:VERSION };
  } catch (e) {
    const message=e instanceof InputError?e.message:'计算出错';
    return {id:'review', display:'待核 · '+message, quantity:null, expression:expression.length<=LIMIT?expression:'', state:message, version:VERSION};
  }
}
