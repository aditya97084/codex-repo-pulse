export interface Styler {
  bold: (s: string) => string;
  dim: (s: string) => string;
  green: (s: string) => string;
  yellow: (s: string) => string;
  red: (s: string) => string;
  cyan: (s: string) => string;
  magenta: (s: string) => string;
}

function wrap(code: string, enabled: boolean): (s: string) => string {
  if (!enabled) {
    return (s) => s;
  }
  return (s) => `\x1b[${code}m${s}\x1b[0m`;
}

export function createStyler(useColor: boolean): Styler {
  return {
    bold: wrap('1', useColor),
    dim: wrap('2', useColor),
    green: wrap('32', useColor),
    yellow: wrap('33', useColor),
    red: wrap('31', useColor),
    cyan: wrap('36', useColor),
    magenta: wrap('35', useColor),
  };
}

export function shouldUseColor(forceDisable = false): boolean {
  if (forceDisable) return false;
  if ('NO_COLOR' in process.env) return false;
  if (process.env.FORCE_COLOR === '1') return true;
  return Boolean(process.stdout.isTTY);
}

const SPARK_CHARS = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'] as const;

export function renderSparkline(values: number[]): string {
  if (values.length === 0) return '';
  const max = Math.max(...values);
  if (max === 0) {
    return SPARK_CHARS[0].repeat(values.length);
  }
  return values
    .map((v) => {
      if (v <= 0) return SPARK_CHARS[0];
      const idx = Math.min(
        SPARK_CHARS.length - 1,
        Math.max(1, Math.round((v / max) * (SPARK_CHARS.length - 1))),
      );
      return SPARK_CHARS[idx];
    })
    .join('');
}

export function renderBar(score: number, maxScore: number, width = 18): string {
  const ratio = maxScore > 0 ? Math.max(0, Math.min(1, score / maxScore)) : 0;
  const filled = Math.round(ratio * width);
  return '█'.repeat(filled) + '░'.repeat(width - filled);
}
