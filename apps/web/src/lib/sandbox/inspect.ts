/* eslint-disable @typescript-eslint/no-explicit-any -- port of untyped Node.js code that inspects arbitrary values */
/**
 * Node.js-like formatting of `console` output, so that code run in the browser prints
 * what the lessons show. Adapted from Node.js `lib/internal/util/inspect.js` and
 * `lib/internal/cli_table.js` (MIT licence, © Node.js contributors), reduced to the
 * default options of `console.log`.
 *
 * The function is self-contained on purpose: the sandbox serialises it with
 * `toString()` and runs it inside a worker. It must not reference anything outside.
 */
export function createInspector() {
  interface Context {
    seen: unknown[];
    indentationLvl: number;
    currentDepth: number;
    depth: number;
    breakLength: number;
    compact: number;
    maxArrayLength: number;
    circular?: Map<unknown, number>;
    /** Rewrites a V8 stack trace for display; identity by default. */
    stack: (error: Error) => string;
  }
  type Braces = [string, string];
  const kObjectType = 0;
  const kArrayType = 1;
  const kArrayExtrasType = 2;
  const keyStr = /^[a-zA-Z_][a-zA-Z_0-9]*$/;
  const kMinLineLength = 16;
  const objectToString = (value: unknown) =>
    Object.prototype.toString.call(value);

  const escapeChar = (code: number) => {
    const named: Record<number, string> = {
      8: '\\b',
      9: '\\t',
      10: '\\n',
      12: '\\f',
      13: '\\r',
      92: '\\\\',
    };
    return (
      named[code] ?? `\\x${code.toString(16).toUpperCase().padStart(2, '0')}`
    );
  };

  function strEscape(str: string) {
    let quote = "'";
    if (str.includes("'")) {
      if (!str.includes('"')) quote = '"';
      else if (!str.includes('`') && !str.includes('${')) quote = '`';
    }
    let result = '';
    for (let i = 0; i < str.length; i++) {
      const point = str.charCodeAt(i);
      if (
        (quote === "'" && point === 39) ||
        point === 92 ||
        point < 32 ||
        (point > 126 && point < 160)
      ) {
        result += point === 39 ? "\\'" : escapeChar(point);
      } else if (point >= 0xd800 && point <= 0xdfff) {
        const next = str.charCodeAt(i + 1);
        if (point <= 0xdbff && next >= 0xdc00 && next <= 0xdfff) {
          result += str[i]! + str[i + 1]!;
          i++;
        } else result += `\\u${point.toString(16)}`;
      } else result += str[i];
    }
    return `${quote}${result}${quote}`;
  }

  const formatNumber = (value: number) =>
    Object.is(value, -0) ? '-0' : `${value}`;

  function formatPrimitive(ctx: Context, value: unknown): string {
    if (typeof value === 'string') {
      if (
        value.length > kMinLineLength &&
        value.length > ctx.breakLength - ctx.indentationLvl - 4
      )
        return value
          .split(/(?<=\n)/)
          .map((line) => strEscape(line))
          .join(` +\n${' '.repeat(ctx.indentationLvl + 2)}`);
      return strEscape(value);
    }
    if (typeof value === 'number') return formatNumber(value);
    if (typeof value === 'bigint') return `${value}n`;
    if (typeof value === 'symbol') return value.toString();
    return `${value}`;
  }

  function getConstructorName(value: object): string | null {
    let obj: any = value;
    while (obj) {
      const descriptor = Object.getOwnPropertyDescriptor(obj, 'constructor');
      if (
        descriptor &&
        typeof descriptor.value === 'function' &&
        descriptor.value.name !== '' &&
        value instanceof descriptor.value
      )
        return String(descriptor.value.name);
      obj = Object.getPrototypeOf(obj);
    }
    return Object.getPrototypeOf(value) === null ? null : 'Object';
  }

  function getPrefix(
    constructor: string | null,
    tag: string,
    fallback: string,
    size = '',
  ) {
    if (constructor === null) {
      if (tag !== '' && fallback !== tag)
        return `[${fallback}${size}: null prototype] [${tag}] `;
      return `[${fallback}${size}: null prototype] `;
    }
    let result = `${constructor}${size} `;
    if (tag !== '') {
      const position = constructor.indexOf(tag);
      if (position === -1) result += `[${tag}] `;
      else {
        const end = position + tag.length;
        if (
          end !== constructor.length &&
          constructor[end] === constructor[end]!.toLowerCase()
        )
          result += `[${tag}] `;
      }
    }
    return result;
  }

  function getKeys(value: object) {
    const keys: PropertyKey[] = Object.keys(value);
    for (const symbol of Object.getOwnPropertySymbols(value))
      if (Object.prototype.propertyIsEnumerable.call(value, symbol))
        keys.push(symbol);
    return keys;
  }

  function getFunctionBase(
    value: (...args: unknown[]) => unknown,
    constructor: string | null,
    tag: string,
  ) {
    const source = Function.prototype.toString.call(value);
    if (source.startsWith('class') && source.endsWith('}')) {
      const hasName = Object.prototype.hasOwnProperty.call(value, 'name');
      let base = `class ${(hasName && value.name) || '(anonymous)'}`;
      if (constructor !== 'Function' && constructor !== null)
        base += ` [${constructor}]`;
      if (tag !== '' && constructor !== tag) base += ` [${tag}]`;
      const superName = (Object.getPrototypeOf(value) as { name?: string })
        ?.name;
      if (superName) base += ` extends ${superName}`;
      return `[${base}]`;
    }
    const kind = objectToString(value).slice(8, -1);
    const type = kind.endsWith('Function') ? kind : 'Function';
    let base = `[${type}`;
    if (constructor === null) base += ' (null prototype)';
    base += value.name === '' ? ' (anonymous)' : `: ${value.name}`;
    base += ']';
    if (constructor !== type && constructor !== null) base += ` ${constructor}`;
    if (tag !== '' && constructor !== tag) base += ` [${tag}]`;
    return base;
  }

  const remainingText = (remaining: number) =>
    `... ${remaining} more item${remaining > 1 ? 's' : ''}`;

  function formatValue(
    ctx: Context,
    value: unknown,
    recurseTimes: number,
  ): string {
    if (typeof value !== 'object' && typeof value !== 'function')
      return formatPrimitive(ctx, value);
    if (value === null) return 'null';
    if (ctx.seen.includes(value)) {
      ctx.circular ??= new Map();
      let index = ctx.circular.get(value);
      if (index === undefined) {
        index = ctx.circular.size + 1;
        ctx.circular.set(value, index);
      }
      return `[Circular *${index}]`;
    }
    return formatRaw(ctx, value, recurseTimes);
  }

  function formatError(ctx: Context, error: Error, keys: PropertyKey[]) {
    for (const hidden of ['stack', 'message'])
      if (keys.includes(hidden)) keys.splice(keys.indexOf(hidden), 1);
    if ('cause' in error && !keys.includes('cause')) keys.push('cause');
    let stack = ctx.stack(error);
    if (ctx.indentationLvl !== 0)
      stack = stack.replaceAll('\n', `\n${' '.repeat(ctx.indentationLvl)}`);
    return stack;
  }

  function formatRaw(ctx: Context, value: any, recurseTimes: number): string {
    const constructor = getConstructorName(value);
    let tag = '';
    try {
      tag = value[Symbol.toStringTag];
    } catch {
      // Ignore a throwing getter, as Node.js does.
    }
    if (
      typeof tag !== 'string' ||
      (tag !== '' &&
        Object.prototype.propertyIsEnumerable.call(value, Symbol.toStringTag))
    )
      tag = '';
    let base = '';
    let braces: Braces = ['{', '}'];
    let keys: PropertyKey[];
    let formatter: (
      ctx: Context,
      value: any,
      recurseTimes: number,
    ) => string[] = () => [];
    let extrasType = kObjectType;
    const kind = objectToString(value);

    if (Array.isArray(value)) {
      const prefix =
        constructor !== 'Array' || tag !== ''
          ? getPrefix(constructor, tag, 'Array', `(${value.length})`)
          : '';
      keys = getKeys(value).filter(
        (key) => typeof key !== 'string' || !/^(0|[1-9][0-9]*)$/.test(key),
      );
      braces = [`${prefix}[`, ']'];
      if (value.length === 0 && keys.length === 0) return `${braces[0]}]`;
      extrasType = kArrayExtrasType;
      formatter = formatArray;
    } else if (value instanceof Set) {
      const prefix = getPrefix(constructor, tag, 'Set', `(${value.size})`);
      keys = getKeys(value);
      if (value.size === 0 && keys.length === 0) return `${prefix}{}`;
      braces = [`${prefix}{`, '}'];
      formatter = formatSet;
    } else if (value instanceof Map) {
      const prefix = getPrefix(constructor, tag, 'Map', `(${value.size})`);
      keys = getKeys(value);
      if (value.size === 0 && keys.length === 0) return `${prefix}{}`;
      braces = [`${prefix}{`, '}'];
      formatter = formatMap;
    } else if (ArrayBuffer.isView(value) && !(value instanceof DataView)) {
      const typed = value as unknown as ArrayLike<number | bigint>;
      keys = getKeys(value).filter(
        (key) => typeof key !== 'string' || !/^(0|[1-9][0-9]*)$/.test(key),
      );
      const prefix = getPrefix(constructor, tag, '', `(${typed.length})`);
      braces = [`${prefix}[`, ']'];
      if (typed.length === 0 && keys.length === 0) return `${braces[0]}]`;
      extrasType = kArrayExtrasType;
      formatter = (c, v) => {
        const length = Math.min(c.maxArrayLength, v.length);
        const output: string[] = [];
        for (let i = 0; i < length; i++) output.push(formatPrimitive(c, v[i]));
        if (v.length > length) output.push(remainingText(v.length - length));
        return output;
      };
    } else {
      keys = getKeys(value);
      if (typeof value === 'function') {
        base = getFunctionBase(value, constructor, tag);
        if (keys.length === 0) return base;
      } else if (constructor === 'Object') {
        if (kind === '[object Arguments]') braces[0] = '[Arguments] {';
        else if (tag !== '')
          braces[0] = `${getPrefix(constructor, tag, 'Object')}{`;
        if (keys.length === 0) return `${braces[0]}}`;
      } else if (kind === '[object RegExp]') {
        base = RegExp.prototype.toString.call(value);
        const prefix = getPrefix(constructor, tag, 'RegExp');
        if (prefix !== 'RegExp ') base = `${prefix}${base}`;
        if (keys.length === 0 || recurseTimes > ctx.depth) return base;
      } else if (kind === '[object Date]') {
        base = Number.isNaN(value.getTime())
          ? Date.prototype.toString.call(value)
          : Date.prototype.toISOString.call(value);
        const prefix = getPrefix(constructor, tag, 'Date');
        if (prefix !== 'Date ') base = `${prefix}${base}`;
        if (keys.length === 0) return base;
      } else if (value instanceof Error || kind === '[object Error]') {
        base = formatError(ctx, value, keys);
        if (keys.length === 0) return base;
      } else if (value instanceof Promise) {
        // The state of a promise cannot be read from JavaScript.
        braces[0] = `${getPrefix(constructor, tag, 'Promise')}{`;
        formatter = () => ['<pending>'];
      } else if (value instanceof WeakMap || value instanceof WeakSet) {
        const name = value instanceof WeakMap ? 'WeakMap' : 'WeakSet';
        braces[0] = `${getPrefix(constructor, tag, name)}{`;
        formatter = () => ['<items unknown>'];
      } else if (
        typeof value.valueOf === 'function' &&
        ['[object Number]', '[object String]', '[object Boolean]'].includes(
          kind,
        )
      ) {
        const type = kind.slice(8, -1);
        const primitive = value.valueOf();
        if (type === 'String')
          keys = keys.filter(
            (key) => typeof key !== 'string' || !/^(0|[1-9][0-9]*)$/.test(key),
          );
        base = `[${type}`;
        if (type !== constructor)
          base +=
            constructor === null ? ' (null prototype)' : ` (${constructor})`;
        base += `: ${formatPrimitive({ ...ctx, breakLength: Infinity }, primitive)}]`;
        if (tag !== '' && tag !== constructor) base += ` [${tag}]`;
        if (keys.length === 0) return base;
      } else {
        const prefix = getPrefix(constructor, tag, 'Object');
        if (keys.length === 0) return `${prefix}{}`;
        braces[0] = `${prefix}{`;
      }
    }

    if (recurseTimes > ctx.depth) {
      let name = getPrefix(constructor, tag, 'Object').slice(0, -1);
      if (Array.isArray(value))
        name = getPrefix(constructor, tag, 'Array').slice(0, -1);
      return constructor !== null ? `[${name}]` : name;
    }
    recurseTimes += 1;
    ctx.seen.push(value);
    ctx.currentDepth = recurseTimes;
    const output = formatter(ctx, value, recurseTimes);
    for (const key of keys)
      output.push(formatProperty(ctx, value, recurseTimes, key, extrasType));
    const index = ctx.circular?.get(value);
    if (index !== undefined) {
      const reference = `<ref *${index}>`;
      base = base === '' ? reference : `${reference} ${base}`;
    }
    ctx.seen.pop();
    return reduceToSingleString(
      ctx,
      output,
      base,
      braces,
      extrasType,
      recurseTimes,
      value,
    );
  }

  function formatArray(ctx: Context, value: unknown[], recurseTimes: number) {
    const length = Math.min(ctx.maxArrayLength, value.length);
    const output: string[] = [];
    let i = 0;
    while (i < length && output.length < length) {
      if (!Object.prototype.hasOwnProperty.call(value, i)) {
        let holes = 1;
        while (
          i + holes < value.length &&
          !Object.prototype.hasOwnProperty.call(value, i + holes)
        )
          holes++;
        output.push(`<${holes} empty item${holes > 1 ? 's' : ''}>`);
        i += holes;
      } else {
        output.push(formatProperty(ctx, value, recurseTimes, i, kArrayType));
        i++;
      }
    }
    if (i < value.length) output.push(remainingText(value.length - i));
    return output;
  }

  function formatSet(ctx: Context, value: Set<unknown>, recurseTimes: number) {
    const output: string[] = [];
    ctx.indentationLvl += 2;
    for (const entry of value) {
      if (output.length >= ctx.maxArrayLength) break;
      output.push(formatValue(ctx, entry, recurseTimes));
    }
    ctx.indentationLvl -= 2;
    if (value.size > output.length)
      output.push(remainingText(value.size - output.length));
    return output;
  }

  function formatMap(
    ctx: Context,
    value: Map<unknown, unknown>,
    recurseTimes: number,
  ) {
    const output: string[] = [];
    ctx.indentationLvl += 2;
    for (const [key, entry] of value) {
      if (output.length >= ctx.maxArrayLength) break;
      output.push(
        `${formatValue(ctx, key, recurseTimes)} => ${formatValue(ctx, entry, recurseTimes)}`,
      );
    }
    ctx.indentationLvl -= 2;
    if (value.size > output.length)
      output.push(remainingText(value.size - output.length));
    return output;
  }

  function formatProperty(
    ctx: Context,
    value: any,
    recurseTimes: number,
    key: PropertyKey,
    type: number,
  ) {
    let str: string;
    const desc = Object.getOwnPropertyDescriptor(value, key) ?? {
      value: value[key],
      enumerable: true,
    };
    if (desc.value !== undefined) {
      ctx.indentationLvl += 2;
      str = formatValue(ctx, desc.value, recurseTimes);
      ctx.indentationLvl -= 2;
    } else if (desc.get !== undefined)
      str = desc.set !== undefined ? '[Getter/Setter]' : '[Getter]';
    else if (desc.set !== undefined) str = '[Setter]';
    else str = 'undefined';
    if (type === kArrayType) return str;
    let name: string;
    if (typeof key === 'symbol') name = key.toString();
    else if (keyStr.test(String(key)))
      name = key === '__proto__' ? "['__proto__']" : String(key);
    else name = strEscape(String(key));
    if (desc.enumerable === false) name = `[${name}]`;
    return `${name}: ${str}`;
  }

  function groupArrayElements(ctx: Context, output: string[], value: any) {
    let totalLength = 0;
    let maxLength = 0;
    let outputLength = output.length;
    if (ctx.maxArrayLength < output.length) outputLength--;
    const separatorSpace = 2;
    const dataLen: number[] = [];
    for (let i = 0; i < outputLength; i++) {
      const len = output[i]!.length;
      dataLen[i] = len;
      totalLength += len + separatorSpace;
      if (maxLength < len) maxLength = len;
    }
    const actualMax = maxLength + separatorSpace;
    if (
      actualMax * 3 + ctx.indentationLvl < ctx.breakLength &&
      (totalLength / actualMax > 5 || maxLength <= 6)
    ) {
      const averageBias = Math.sqrt(actualMax - totalLength / output.length);
      const biasedMax = Math.max(actualMax - 3 - averageBias, 1);
      const columns = Math.min(
        Math.round(Math.sqrt(2.5 * biasedMax * outputLength) / biasedMax),
        Math.floor((ctx.breakLength - ctx.indentationLvl) / actualMax),
        ctx.compact * 4,
        15,
      );
      if (columns <= 1) return output;
      const tmp: string[] = [];
      const maxLineLength: number[] = [];
      for (let i = 0; i < columns; i++) {
        let lineMaxLength = 0;
        for (let j = i; j < output.length; j += columns)
          if (dataLen[j]! > lineMaxLength) lineMaxLength = dataLen[j]!;
        maxLineLength.push(lineMaxLength + separatorSpace);
      }
      let padStart = true;
      if (value !== undefined)
        for (let i = 0; i < output.length; i++)
          if (typeof value[i] !== 'number' && typeof value[i] !== 'bigint') {
            padStart = false;
            break;
          }
      for (let i = 0; i < outputLength; i += columns) {
        const max = Math.min(i + columns, outputLength);
        let str = '';
        let j = i;
        for (; j < max - 1; j++) {
          const cell = `${output[j]}, `;
          str += padStart
            ? cell.padStart(maxLineLength[j - i]!, ' ')
            : cell.padEnd(maxLineLength[j - i]!, ' ');
        }
        str += padStart
          ? output[j]!.padStart(maxLineLength[j - i]! - separatorSpace, ' ')
          : output[j];
        tmp.push(str);
      }
      if (ctx.maxArrayLength < output.length) tmp.push(output[outputLength]!);
      return tmp;
    }
    return output;
  }

  function isBelowBreakLength(
    ctx: Context,
    output: string[],
    start: number,
    base: string,
  ) {
    let totalLength = output.length + start;
    if (totalLength + output.length > ctx.breakLength) return false;
    for (const entry of output) {
      totalLength += entry.length;
      if (totalLength > ctx.breakLength) return false;
    }
    return base === '' || !base.includes('\n');
  }

  function reduceToSingleString(
    ctx: Context,
    output: string[],
    base: string,
    braces: Braces,
    extrasType: number,
    recurseTimes: number,
    value: unknown,
  ) {
    const entries = output.length;
    if (extrasType === kArrayExtrasType && entries > 6)
      output = groupArrayElements(ctx, output, value);
    if (
      ctx.currentDepth - recurseTimes < ctx.compact &&
      entries === output.length
    ) {
      const start =
        output.length +
        ctx.indentationLvl +
        braces[0].length +
        base.length +
        10;
      if (isBelowBreakLength(ctx, output, start, base)) {
        const joined = output.join(', ');
        if (!joined.includes('\n'))
          return `${base ? `${base} ` : ''}${braces[0]} ${joined} ${braces[1]}`;
      }
    }
    const indentation = `\n${' '.repeat(ctx.indentationLvl)}`;
    return `${base ? `${base} ` : ''}${braces[0]}${indentation}  ${output.join(`,${indentation}  `)}${indentation}${braces[1]}`;
  }

  let stackFormatter = (error: Error) => {
    const stack = typeof error.stack === 'string' ? error.stack : '';
    return stack || `[${Error.prototype.toString.call(error)}]`;
  };

  function inspect(value: unknown, options: { depth?: number } = {}) {
    return formatValue(
      {
        seen: [],
        indentationLvl: 0,
        currentDepth: 0,
        depth: options.depth ?? 2,
        breakLength: 80,
        compact: 3,
        maxArrayLength: 100,
        stack: stackFormatter,
      },
      value,
      0,
    );
  }

  /** `console.log` arguments, format specifiers included, as one string. */
  function format(...args: unknown[]) {
    const first = args[0];
    let a = 0;
    let str = '';
    let join = '';
    if (typeof first === 'string') {
      if (args.length === 1) return first;
      let lastPos = 0;
      let tempStr: string;
      for (let i = 0; i < first.length - 1; i++) {
        if (first.charCodeAt(i) !== 37) continue;
        const next = first[++i];
        if (a + 1 !== args.length) {
          switch (next) {
            case 's': {
              const arg = args[++a];
              tempStr =
                typeof arg === 'number'
                  ? formatNumber(arg)
                  : typeof arg === 'bigint'
                    ? `${arg}n`
                    : typeof arg !== 'object' || arg === null
                      ? String(arg)
                      : inspect(arg, { depth: 0 });
              break;
            }
            case 'j':
              try {
                tempStr = JSON.stringify(args[++a]) ?? 'undefined';
              } catch {
                tempStr = '[Circular]';
              }
              break;
            case 'd': {
              const arg = args[++a];
              tempStr =
                typeof arg === 'bigint'
                  ? `${arg}n`
                  : typeof arg === 'symbol'
                    ? 'NaN'
                    : formatNumber(Number(arg));
              break;
            }
            case 'O':
            case 'o':
              tempStr = inspect(args[++a], { depth: next === 'o' ? 4 : 2 });
              break;
            case 'i': {
              const arg = args[++a];
              tempStr =
                typeof arg === 'bigint'
                  ? `${arg}n`
                  : typeof arg === 'symbol'
                    ? 'NaN'
                    : formatNumber(Number.parseInt(String(arg)));
              break;
            }
            case 'f': {
              const arg = args[++a];
              tempStr =
                typeof arg === 'symbol'
                  ? 'NaN'
                  : formatNumber(Number.parseFloat(String(arg)));
              break;
            }
            case 'c':
              a += 1;
              tempStr = '';
              break;
            case '%':
              str += first.slice(lastPos, i);
              lastPos = i + 1;
              continue;
            default:
              continue;
          }
          if (lastPos !== i - 1) str += first.slice(lastPos, i - 1);
          str += tempStr;
          lastPos = i + 1;
        } else if (next === '%') {
          str += first.slice(lastPos, i);
          lastPos = i + 1;
        }
      }
      if (lastPos !== 0) {
        a++;
        join = ' ';
        if (lastPos < first.length) str += first.slice(lastPos);
      }
    }
    while (a < args.length) {
      const value = args[a];
      str += join + (typeof value !== 'string' ? inspect(value) : value);
      join = ' ';
      a++;
    }
    return str;
  }

  function renderTable(head: string[], columns: string[][]) {
    const widths = head.map((h) => h.length);
    const longest = Math.max(...columns.map((column) => column.length));
    const rows: string[][] = [];
    for (let i = 0; i < head.length; i++)
      for (let j = 0; j < longest; j++) {
        rows[j] ??= [];
        const cell = (rows[j]![i] = columns[i]![j] ?? '');
        widths[i] = Math.max(widths[i] ?? 0, cell.length);
      }
    const row = (cells: string[]) =>
      `│ ${cells.map((cell, i) => cell + ' '.repeat(widths[i]! - cell.length)).join(' │ ')} │`;
    const divider = widths.map((w) => '─'.repeat(w + 2));
    return [
      `┌${divider.join('┬')}┐`,
      row(head),
      `├${divider.join('┼')}┤`,
      ...rows.map(row),
      `└${divider.join('┴')}┘`,
    ].join('\n');
  }

  /** `console.table`; falls back to `format` for primitives, as Node.js does. */
  function table(data: unknown, properties?: string[]): string {
    if (data === null || typeof data !== 'object') return format(data);
    const cell = (v: unknown) =>
      formatValue(
        {
          seen: [],
          indentationLvl: 0,
          currentDepth: 0,
          depth:
            v !== null &&
            typeof v === 'object' &&
            !Array.isArray(v) &&
            Object.keys(v).length > 2
              ? -1
              : 0,
          breakLength: Infinity,
          compact: 3,
          maxArrayLength: 3,
          stack: stackFormatter,
        },
        v,
        0,
      );
    const index = (length: number) => Array.from({ length }, (_, i) => cell(i));
    if (data instanceof Map) {
      const keys: string[] = [];
      const values: string[] = [];
      for (const [k, v] of data) {
        keys.push(cell(k));
        values.push(cell(v));
      }
      return renderTable(
        ['(iteration index)', 'Key', 'Values'],
        [index(keys.length), keys, values],
      );
    }
    if (data instanceof Set) {
      const values = [...data].map(cell);
      return renderTable(
        ['(iteration index)', 'Values'],
        [index(values.length), values],
      );
    }
    const map: Record<string, string[]> = Object.create(null);
    let hasPrimitives = false;
    const primitives: string[] = [];
    const indexKeys = Object.keys(data);
    indexKeys.forEach((indexKey, i) => {
      const item = (data as Record<string, any>)[indexKey];
      const primitive =
        item === null ||
        (typeof item !== 'function' && typeof item !== 'object');
      if (properties === undefined && primitive) {
        hasPrimitives = true;
        primitives[i] = cell(item);
      } else {
        for (const key of properties ?? Object.keys(item)) {
          map[key] ??= [];
          map[key]![i] =
            (primitive && properties) ||
            !Object.prototype.hasOwnProperty.call(item, key)
              ? ''
              : cell(item[key]);
        }
      }
    });
    const head = Object.keys(map);
    const columns = Object.values(map);
    if (hasPrimitives) {
      head.push('Values');
      columns.push(primitives);
    }
    head.unshift('(index)');
    columns.unshift(indexKeys);
    return renderTable(head, columns);
  }

  return {
    inspect,
    format,
    table,
    /** Replaces how error stacks are shown (the sandbox hides its own frames). */
    setStackFormatter(formatter: (error: Error) => string) {
      stackFormatter = formatter;
    },
  };
}
export type Inspector = ReturnType<typeof createInspector>;
