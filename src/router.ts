export type RouteTier = 'CACHE' | 'LOCAL_OLLAMA' | 'FRONTIER_API';

export interface RouteDecision {
  tier: RouteTier;
  targetModel: string;
  complexityScore: number;
  reason: string;
  estimatedCostUsd: number;
  baselineFrontierCostUsd: number;
}

const COMPLEX_MARKERS =
  /\b(architect|distributed|prove|theorem|trade-?off|security audit|refactor|kubernetes|deadlock|race condition|algorithm)\b/i;
const SIMPLE_MARKERS = /\b(format|summarize|translate|json|csv|extract|classify|bullet|hello)\b/i;

/**
 * Classifies prompt complexity in <1ms and routes simple/formatting tasks
 * to local Ollama (or lightweight models) while reserving frontier APIs for deep reasoning.
 */
export function selectModelRoute(prompt: string, requestedModel = 'auto'): RouteDecision {
  const tokensApprox = Math.ceil(prompt.length / 4);
  let complexity = 0.25;

  if (tokensApprox > 250) complexity += 0.35;
  else if (tokensApprox > 80) complexity += 0.15;

  if (COMPLEX_MARKERS.test(prompt)) complexity += 0.4;
  if (/```[\s\S]+```/.test(prompt)) complexity += 0.25;
  if (SIMPLE_MARKERS.test(prompt) && !COMPLEX_MARKERS.test(prompt)) complexity -= 0.15;

  complexity = parseFloat(Math.min(Math.max(complexity, 0.05), 1.0).toFixed(3));
  const baselineFrontierCostUsd = parseFloat((((tokensApprox + 150) / 1000) * 0.015).toFixed(6));

  if (complexity < 0.55) {
    return {
      tier: 'LOCAL_OLLAMA',
      targetModel: requestedModel !== 'auto' && requestedModel.startsWith('ollama/') ? requestedModel : 'ollama/llama3.2',
      complexityScore: complexity,
      reason: 'Low/medium complexity formatting or extraction task routed to local Ollama ($0 API cost)',
      estimatedCostUsd: 0,
      baselineFrontierCostUsd,
    };
  }

  return {
    tier: 'FRONTIER_API',
    targetModel: requestedModel !== 'auto' ? requestedModel : 'gpt-4o',
    complexityScore: complexity,
    reason: 'High-complexity reasoning/architecture task routed to frontier model',
    estimatedCostUsd: baselineFrontierCostUsd,
    baselineFrontierCostUsd,
  };
}
