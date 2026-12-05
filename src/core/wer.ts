export interface WerReport {
  wer: number;
  werPercent: number;
  substitutions: number;
  deletions: number;
  insertions: number;
  refWords: number;
}

function normalizeForWer(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Computes Word Error Rate (WER) using Levenshtein edit distance on normalized words.
 */
export function computeWer(reference: string, hypothesis: string): WerReport {
  const ref = normalizeForWer(reference);
  const hyp = normalizeForWer(hypothesis);

  if (ref.length === 0) {
    const wer = hyp.length === 0 ? 0 : 1;
    return {
      wer,
      werPercent: Number((wer * 100).toFixed(2)),
      substitutions: 0,
      deletions: 0,
      insertions: hyp.length,
      refWords: 0,
    };
  }

  const m = ref.length;
  const n = hyp.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  const ops: ('ok' | 'sub' | 'del' | 'ins')[][] = Array.from({ length: m + 1 }, () =>
    Array(n + 1).fill('ok')
  );

  for (let i = 1; i <= m; i++) {
    dp[i][0] = i;
    ops[i][0] = 'del';
  }
  for (let j = 1; j <= n; j++) {
    dp[0][j] = j;
    ops[0][j] = 'ins';
  }

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (ref[i - 1] === hyp[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
        ops[i][j] = 'ok';
      } else {
        const sub = dp[i - 1][j - 1] + 1;
        const del = dp[i - 1][j] + 1;
        const ins = dp[i][j - 1] + 1;
        const best = Math.min(sub, del, ins);
        dp[i][j] = best;
        ops[i][j] = best === sub ? 'sub' : best === del ? 'del' : 'ins';
      }
    }
  }

  let i = m;
  let j = n;
  let substitutions = 0;
  let deletions = 0;
  let insertions = 0;
  while (i > 0 || j > 0) {
    const op = ops[i][j];
    if (op === 'ok') {
      i--;
      j--;
    } else if (op === 'sub') {
      substitutions++;
      i--;
      j--;
    } else if (op === 'del') {
      deletions++;
      i--;
    } else {
      insertions++;
      j--;
    }
  }

  const wer = dp[m][n] / m;
  return {
    wer: Number(wer.toFixed(4)),
    werPercent: Number((wer * 100).toFixed(2)),
    substitutions,
    deletions,
    insertions,
    refWords: m,
  };
}
