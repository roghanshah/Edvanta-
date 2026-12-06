type Token =
  | { type: 'number'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: string }
  | { type: 'lparen' }
  | { type: 'rparen' };

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
};

const FUNCTIONS: Record<string, (v: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  sqrt: (v) => (v < 0 ? Number.NaN : Math.sqrt(v)),
  abs: Math.abs,
  log: (v) => (v <= 0 ? Number.NaN : Math.log10(v)),
  ln: (v) => (v <= 0 ? Number.NaN : Math.log(v)),
  exp: Math.exp,
  floor: Math.floor,
  ceil: Math.ceil,
};

export function normalizeMathExpression(raw: string): string {
  return raw
    .replace(/^\s*(?:y|f\s*\(\s*x\s*\))\s*=\s*/i, '')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/[−–—]/g, '-')
    .replace(/[×·]/g, '*')
    .replace(/÷/g, '/')
    .replace(/\s+/g, '');
}

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];

    if (/[0-9.]/.test(ch)) {
      let numStr = ch;
      i += 1;
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        numStr += expr[i];
        i += 1;
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) {
        throw new Error(`Invalid number "${numStr}"`);
      }
      tokens.push({ type: 'number', value: val });
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      let id = ch;
      i += 1;
      while (i < expr.length && /[a-zA-Z_0-9]/.test(expr[i])) {
        id += expr[i];
        i += 1;
      }
      tokens.push({ type: 'ident', value: id.toLowerCase() });
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i += 1;
      continue;
    }
    if ('+-*/^'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }

    throw new Error(`Unsupported character "${ch}" in expression`);
  }

  // Insert implicit multiplication tokens (e.g. 2x -> 2*x, 2(x+1) -> 2*(x+1), x(x+1) -> x*(x+1), 2sin(x) -> 2*sin(x))
  const withImplicit: Token[] = [];
  for (let idx = 0; idx < tokens.length; idx += 1) {
    const cur = tokens[idx];
    const prev = withImplicit[withImplicit.length - 1];
    if (prev) {
      const prevIsValue =
        prev.type === 'number' ||
        prev.type === 'rparen' ||
        (prev.type === 'ident' && !(prev.value in FUNCTIONS));
      const curStartsFactor =
        cur.type === 'number' || cur.type === 'ident' || cur.type === 'lparen';
      if (prevIsValue && curStartsFactor) {
        withImplicit.push({ type: 'op', value: '*' });
      }
    }
    withImplicit.push(cur);
  }

  return withImplicit;
}

class Parser {
  private pos = 0;
  private tokens: Token[];
  private vars: Record<string, number>;

  constructor(tokens: Token[], vars: Record<string, number>) {
    this.tokens = tokens;
    this.vars = vars;
  }

  parse(): number {
    const val = this.parseAddSub();
    if (this.pos < this.tokens.length) {
      throw new Error('Unexpected trailing token in math expression');
    }
    return val;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private consume(): Token {
    const t = this.tokens[this.pos];
    this.pos += 1;
    return t;
  }

  private parseAddSub(): number {
    let left = this.parseMulDiv();
    while (true) {
      const t = this.peek();
      if (t?.type === 'op' && (t.value === '+' || t.value === '-')) {
        this.consume();
        const right = this.parseMulDiv();
        left = t.value === '+' ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  }

  private parseMulDiv(): number {
    let left = this.parseUnary();
    while (true) {
      const t = this.peek();
      if (t?.type === 'op' && (t.value === '*' || t.value === '/')) {
        this.consume();
        const right = this.parseUnary();
        left = t.value === '*' ? left * right : right === 0 ? Number.NaN : left / right;
      } else {
        break;
      }
    }
    return left;
  }

  private parseUnary(): number {
    const t = this.peek();
    if (t?.type === 'op' && (t.value === '+' || t.value === '-')) {
      this.consume();
      const val = this.parseUnary();
      return t.value === '-' ? -val : val;
    }
    return this.parsePower();
  }

  private parsePower(): number {
    const base = this.parsePrimary();
    const t = this.peek();
    if (t?.type === 'op' && t.value === '^') {
      this.consume();
      const exp = this.parseUnary();
      return Math.pow(base, exp);
    }
    return base;
  }

  private parsePrimary(): number {
    const t = this.peek();
    if (!t) {
      throw new Error('Unexpected end of math expression');
    }

    if (t.type === 'number') {
      this.consume();
      return t.value;
    }

    if (t.type === 'lparen') {
      this.consume();
      const val = this.parseAddSub();
      const closing = this.peek();
      if (closing?.type !== 'rparen') {
        throw new Error('Missing closing parenthesis');
      }
      this.consume();
      return val;
    }

    if (t.type === 'ident') {
      this.consume();
      if (t.value in FUNCTIONS) {
        const next = this.peek();
        if (next?.type !== 'lparen') {
          throw new Error(`Function "${t.value}" must be followed by parentheses`);
        }
        this.consume();
        const arg = this.parseAddSub();
        const closing = this.peek();
        if (closing?.type !== 'rparen') {
          throw new Error(`Missing closing parenthesis for "${t.value}"`);
        }
        this.consume();
        return FUNCTIONS[t.value](arg);
      }

      if (t.value in CONSTANTS) {
        return CONSTANTS[t.value];
      }

      if (t.value in this.vars) {
        return this.vars[t.value];
      }

      throw new Error(`Unknown variable "${t.value}"`);
    }

    throw new Error('Invalid syntax in math expression');
  }
}

export function validateMathExpression(
  raw: string,
  allowedParams: string[] = ['a', 'b', 'c', 'm', 'k']
): { valid: boolean; normalized?: string; error?: string } {
  try {
    const normalized = normalizeMathExpression(raw);
    if (!normalized) {
      return { valid: false, error: 'Empty mathematical expression.' };
    }
    const tokens = tokenize(normalized);
    const vars: Record<string, number> = { x: 1 };
    for (const p of allowedParams) {
      vars[p.toLowerCase()] = 1;
    }
    const parser = new Parser(tokens, vars);
    parser.parse();
    return { valid: true, normalized };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Invalid mathematical expression.',
    };
  }
}

export function evaluateMathExpression(
  raw: string,
  x: number,
  params: Record<string, number> = {}
): number {
  const normalized = normalizeMathExpression(raw);
  const tokens = tokenize(normalized);
  const vars: Record<string, number> = {
    a: 1,
    b: 0,
    c: 0,
    m: 1,
    k: 1,
  };
  for (const [k, v] of Object.entries(params)) {
    vars[k.toLowerCase()] = v;
  }
  vars.x = x;
  const parser = new Parser(tokens, vars);
  return parser.parse();
}
