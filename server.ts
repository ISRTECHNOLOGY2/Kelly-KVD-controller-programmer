import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isProd = process.env.NODE_ENV === 'production';

function resolvePort(): number {
  const portArgIndex = process.argv.findIndex((arg) => arg === '--port' || arg === '-p');
  if (portArgIndex !== -1 && process.argv[portArgIndex + 1]) {
    const parsed = Number(process.argv[portArgIndex + 1]);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  if (Number.isFinite(envPort) && envPort > 0 && (isProd || envPort !== nginxPort)) {
    return envPort;
  }
  return Number(process.env.DEFAULT_APP_PORT) || 3000;
}

const PORT = resolvePort();

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/kvd/self-learn', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable deep AI optimization.',
      });
      return;
    }

    const { goal, currentParams, learnedMetrics, recentSessions } = req.body ?? {};
    if (!currentParams || typeof currentParams !== 'object') {
      res.status(400).json({ error: 'currentParams is required.' });
      return;
    }

    const { GoogleGenAI, Type } = await import('@google/genai');
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const promptPayload = {
      optimizationGoal: String(goal || 'Balanced Street'),
      currentParams,
      learnedMetrics: learnedMetrics ?? {},
      recentSessions: Array.isArray(recentSessions) ? recentSessions.slice(0, 5) : [],
    };

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Analyze this Kelly Jaguar KVD trapezoidal motor controller telemetry and current tuning profile, then produce an adaptive self-learning parameter optimization.\n\nInput Data:\n${JSON.stringify(promptPayload, null, 2)}`,
        config: {
          systemInstruction:
            'You are an expert EV drivetrain and Kelly Jaguar KVD trapezoidal motor controller calibration engineer supporting 48V to 72V nominal battery systems. ' +
            'Given real telemetry observations (pack internal resistance, voltage sag, thermal slopes, motor efficiency curve, sensorless transitions) ' +
            'and the rider goal, recommend safe, physically grounded parameter refinements within strict bounds: ' +
            'nominalVoltage (48-72V), maxMotorCurrentPct (20-100), maxBatteryCurrentPct (15-100), accelRampRate (10-100), decelRampRate (10-100), ' +
            'regenBrakePct (0-100), fieldWeakeningPct (0-45), speedLimitKmh (15-180), underVoltageCutoff (36-70), overVoltageCutoff (50-92), ' +
            'sensorlessStartCurrentPct (20-95), backEmfCrossoverRpm (150-900). ' +
            'Always return 5 throttleCurve points at throttlePct [0, 20, 45, 75, 100] with monotonic outputPct between 0 and 100. Keep text concise and technical.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              rationale: { type: Type.STRING },
              recommendedProfileName: { type: Type.STRING },
              adjustments: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    param: { type: Type.STRING },
                    previousValue: { type: Type.NUMBER },
                    recommendedValue: { type: Type.NUMBER },
                    reason: { type: Type.STRING },
                  },
                  required: ['param', 'previousValue', 'recommendedValue', 'reason'],
                },
              },
              recommendedCurve: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    throttlePct: { type: Type.INTEGER },
                    outputPct: { type: Type.INTEGER },
                  },
                  required: ['throttlePct', 'outputPct'],
                },
              },
              parameterPatch: {
                type: Type.OBJECT,
                properties: {
                  maxMotorCurrentPct: { type: Type.NUMBER },
                  maxBatteryCurrentPct: { type: Type.NUMBER },
                  accelRampRate: { type: Type.NUMBER },
                  decelRampRate: { type: Type.NUMBER },
                  regenBrakePct: { type: Type.NUMBER },
                  fieldWeakeningPct: { type: Type.NUMBER },
                  speedLimitKmh: { type: Type.NUMBER },
                  sensorlessStartCurrentPct: { type: Type.NUMBER },
                  backEmfCrossoverRpm: { type: Type.INTEGER },
                },
                required: [
                  'maxMotorCurrentPct',
                  'maxBatteryCurrentPct',
                  'accelRampRate',
                  'decelRampRate',
                  'regenBrakePct',
                  'fieldWeakeningPct',
                  'speedLimitKmh',
                  'sensorlessStartCurrentPct',
                  'backEmfCrossoverRpm',
                ],
              },
            },
            required: [
              'summary',
              'rationale',
              'recommendedProfileName',
              'adjustments',
              'recommendedCurve',
              'parameterPatch',
            ],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      res.status(502).json({ error: msg });
    }
  });

  if (!isProd) {
    const { createServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ...(disableHmr ? { hmr: false, ws: false } : {}),
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Jaguar KVD server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
