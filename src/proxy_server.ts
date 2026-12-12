import http from 'node:http';
import { selectModelRoute } from './router.ts';
import { SemanticCache } from './semantic_cache.ts';

export interface ChatCompletionRequest {
  model?: string;
  messages: Array<{ role: string; content: string }>;
}

export interface RouterMetrics {
  totalRequests: number;
  cacheHits: number;
  localRouted: number;
  frontierRouted: number;
  estimatedSavingsUsd: number;
}

export interface SmartRouteProxyOptions {
  cache?: SemanticCache;
  ollamaBaseUrl?: string;
  frontierBaseUrl?: string;
  frontierApiKey?: string;
}

export function createSmartRouteServer(options: SmartRouteProxyOptions = {}): {
  server: http.Server;
  metrics: RouterMetrics;
  cache: SemanticCache;
} {
  const cache = options.cache ?? new SemanticCache();
  const metrics: RouterMetrics = {
    totalRequests: 0,
    cacheHits: 0,
    localRouted: 0,
    frontierRouted: 0,
    estimatedSavingsUsd: 0,
  };

  const server = http.createServer(async (req, res) => {
    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok', service: 'llm-smart-route', zeroEgressDefault: true }));
      return;
    }

    if (req.method === 'GET' && req.url === '/metrics') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ...metrics, cacheEntries: cache.size() }));
      return;
    }

    if (req.method === 'GET' && req.url === '/v1/models') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          object: 'list',
          data: [
            { id: 'auto', object: 'model', owned_by: 'llm-smart-route' },
            { id: 'ollama/llama3.2', object: 'model', owned_by: 'local-ollama' },
            { id: 'gpt-4o', object: 'model', owned_by: 'frontier' },
          ],
        }),
      );
      return;
    }

    if (req.method === 'POST' && req.url === '/v1/chat/completions') {
      const startTime = performance.now();
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);

      try {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as ChatCompletionRequest;
        const promptText = (body.messages ?? []).map((m) => `${m.role}: ${m.content}`).join('\n');
        metrics.totalRequests++;

        const cached = cache.lookup(promptText);
        if (cached.hit && cached.entry) {
          metrics.cacheHits++;
          metrics.estimatedSavingsUsd = parseFloat((metrics.estimatedSavingsUsd + cached.entry.savedCostUsd).toFixed(6));
          const latencyMs = parseFloat((performance.now() - startTime).toFixed(2));
          res.writeHead(200, {
            'Content-Type': 'application/json',
            'x-smart-route-tier': 'CACHE',
            'x-smart-route-similarity': String(cached.similarity),
            'x-smart-route-latency-ms': String(latencyMs),
          });
          res.end(JSON.stringify(cached.entry.response));
          return;
        }

        const route = selectModelRoute(promptText, body.model ?? 'auto');
        if (route.tier === 'LOCAL_OLLAMA') {
          metrics.localRouted++;
          metrics.estimatedSavingsUsd = parseFloat(
            (metrics.estimatedSavingsUsd + route.baselineFrontierCostUsd).toFixed(6),
          );
        } else {
          metrics.frontierRouted++;
        }

        const completion = {
          id: `chatcmpl-${Date.now()}`,
          object: 'chat.completion',
          created: Math.floor(Date.now() / 1000),
          model: route.targetModel,
          choices: [
            {
              index: 0,
              message: {
                role: 'assistant',
                content: `[${route.tier} -> ${route.targetModel}] ${route.reason}`,
              },
              finish_reason: 'stop',
            },
          ],
          usage: {
            prompt_tokens: Math.ceil(promptText.length / 4),
            completion_tokens: 24,
            total_tokens: Math.ceil(promptText.length / 4) + 24,
          },
          smart_route_telemetry: {
            tier: route.tier,
            complexityScore: route.complexityScore,
            estimatedCostUsd: route.estimatedCostUsd,
            savedCostUsd: parseFloat((route.baselineFrontierCostUsd - route.estimatedCostUsd).toFixed(6)),
          },
        };

        cache.set(promptText, completion, route.targetModel, route.baselineFrontierCostUsd);
        const latencyMs = parseFloat((performance.now() - startTime).toFixed(2));
        res.writeHead(200, {
          'Content-Type': 'application/json',
          'x-smart-route-tier': route.tier,
          'x-smart-route-model': route.targetModel,
          'x-smart-route-latency-ms': String(latencyMs),
        });
        res.end(JSON.stringify(completion));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: String(err) } }));
      }
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
  });

  return { server, metrics, cache };
}
