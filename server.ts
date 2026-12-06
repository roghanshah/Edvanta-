import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'http';
import path from 'path';
import {
  issueSignedGuestToken,
  requireEdvantaActor,
} from './src/server/authMiddleware.ts';
import {
  EdvantaAiError,
  FALLBACK_GEMINI_MODEL,
  PRIMARY_GEMINI_MODEL,
  generateAcademicResource,
  isGeminiConfigured,
  reviseAcademicResource,
} from './src/server/geminiService.ts';
import { generateInteractiveQuiz } from './src/server/quizService.ts';
import { createRateLimiterMiddleware } from './src/server/rateLimiter.ts';
import {
  createShareCardPersistent,
  getShareCardByTokenPersistent,
} from './src/server/shareCardService.ts';
import {
  PLAN_TIERS,
  checkAndConsumeAiQuota,
  getUserUsageSummary,
} from './src/server/subscriptionService.ts';
import { hasSupabaseServiceRole, isSupabaseServerConfigured } from './src/server/supabaseServer.ts';

function resolveServerPort(): number {
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--port' && argv[i + 1]) {
      const p = Number(argv[i + 1]);
      if (Number.isInteger(p) && p > 0) return p;
    }
    if (argv[i].startsWith('--port=')) {
      const p = Number(argv[i].slice('--port='.length));
      if (Number.isInteger(p) && p > 0) return p;
    }
    if (/^\d{2,5}$/.test(argv[i])) {
      const p = Number(argv[i]);
      if (Number.isInteger(p) && p > 0) return p;
    }
  }
  if (process.env.npm_config_port) {
    const p = Number(process.env.npm_config_port);
    if (Number.isInteger(p) && p > 0) return p;
  }
  const envPort = Number(process.env.PORT);
  if (process.env.NODE_ENV !== 'production') {
    // Cloud Run sets PORT=8080 for the front-door nginx proxy; dev server must listen on port 3000.
    return envPort && envPort !== 8080 ? envPort : 3000;
  }
  return envPort || 3000;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  const httpServer = http.createServer(app);
  const PORT = resolveServerPort();

  app.use(express.json({ limit: '12mb' }));

  const aiRateLimiter = createRateLimiterMiddleware({
    windowMs: 60_000,
    maxRequests: 25,
    keyPrefix: 'ai',
    message:
      'You have sent several AI requests in quick succession. Your prompt and photos are preserved — please wait a moment and retry.',
  });

  const shareRateLimiter = createRateLimiterMiddleware({
    windowMs: 60_000,
    maxRequests: 40,
    keyPrefix: 'cards',
    message: 'Too many share links created in a short burst. Please wait a few seconds and try again.',
  });

  // Free-to-try signed guest token minting
  app.get('/api/auth/session', (_req, res) => {
    const issued = issueSignedGuestToken();
    res.json({
      guestToken: issued.token,
      expiresAt: issued.expiresAt,
      mode: 'guest',
    });
  });

  // System & integration health check (never exposes secrets)
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: isGeminiConfigured(),
      supabaseConfigured: isSupabaseServerConfigured(),
      supabaseServiceRoleConfigured: hasSupabaseServiceRole(),
      model: PRIMARY_GEMINI_MODEL,
      fallbackModel: FALLBACK_GEMINI_MODEL,
      environment: process.env.NODE_ENV || 'development',
    });
  });

  // Billing-ready transparent usage & tier summary (never activates paid billing unless explicitly configured)
  app.get('/api/usage', requireEdvantaActor, async (req, res) => {
    const actor = req.edvantaActor;
    const summary = await getUserUsageSummary({
      userId: actor?.userId,
      guestId: actor?.guestId,
    });
    res.json({
      usage: summary,
      tiers: Object.values(PLAN_TIERS),
    });
  });

  app.use('/api/ai/', requireEdvantaActor, aiRateLimiter);

  // Generate an academic resource from natural language, optional source grounding, and optional camera/photo uploads
  app.post('/api/ai/generate', async (req, res) => {
    try {
      const {
        prompt,
        selectedSource,
        preferences,
        conversationContext,
        allowGeneralDraft,
        explanationDepth,
        imageAttachments,
      } = req.body ?? {};
      const hasPrompt = typeof prompt === 'string' && Boolean(prompt.trim());
      const hasImages = Array.isArray(imageAttachments) && imageAttachments.length > 0;
      if (!hasPrompt && !hasImages) {
        return res.status(400).json({
          error: 'Please enter a prompt or attach at least one question photo.',
          code: 'EMPTY_PROMPT',
          retryable: false,
        });
      }
      const quota = await checkAndConsumeAiQuota({
        userId: req.edvantaActor?.userId,
        guestId: req.edvantaActor?.guestId,
      });
      if (!quota.allowed) {
        return res.status(429).json({
          error: `Monthly ${quota.summary.tierName} generation limit (${quota.summary.monthlyLimit}) reached. Sign in or check your Profile plan limits.`,
          code: 'QUOTA_EXCEEDED',
          retryable: false,
          usage: quota.summary,
        });
      }
      const result = await generateAcademicResource({
        prompt: hasPrompt ? prompt : '',
        selectedSource: selectedSource ?? null,
        preferences: preferences ?? null,
        conversationContext: conversationContext ?? null,
        allowGeneralDraft: Boolean(allowGeneralDraft),
        explanationDepth: explanationDepth ?? null,
        imageAttachments: hasImages ? imageAttachments : null,
      });
      return res.json(result);
    } catch (error) {
      if (error instanceof EdvantaAiError) {
        console.error(`[Edvanta AI /generate ${error.statusCode}]`, error.code);
        return res.status(error.statusCode).json({
          error: error.message,
          code: error.code,
          retryable: error.retryable,
        });
      }
      console.error('[Edvanta AI /generate error]', error instanceof Error ? error.message : 'Unknown');
      return res.status(500).json({
        error: 'Edvanta AI encountered an unexpected issue. Your prompt has been preserved so you can retry.',
        code: 'AI_GENERATION_FAILED',
        retryable: true,
      });
    }
  });

  // Dedicated multimodal photo/camera analysis route
  app.post('/api/ai/analyze-image', async (req, res) => {
    try {
      const {
        prompt,
        selectedSource,
        preferences,
        conversationContext,
        explanationDepth,
        imageAttachments,
      } = req.body ?? {};
      if (!Array.isArray(imageAttachments) || imageAttachments.length === 0) {
        return res.status(400).json({
          error: 'Please capture or upload at least one educational photo to analyze.',
          code: 'MISSING_IMAGES',
          retryable: false,
        });
      }
      const quota = await checkAndConsumeAiQuota({
        userId: req.edvantaActor?.userId,
        guestId: req.edvantaActor?.guestId,
      });
      if (!quota.allowed) {
        return res.status(429).json({
          error: `Monthly ${quota.summary.tierName} generation limit (${quota.summary.monthlyLimit}) reached.`,
          code: 'QUOTA_EXCEEDED',
          retryable: false,
          usage: quota.summary,
        });
      }
      const result = await generateAcademicResource({
        prompt: typeof prompt === 'string' ? prompt : '',
        selectedSource: selectedSource ?? null,
        preferences: preferences ?? null,
        conversationContext: conversationContext ?? null,
        allowGeneralDraft: true,
        explanationDepth: explanationDepth ?? null,
        imageAttachments,
      });
      return res.json(result);
    } catch (error) {
      if (error instanceof EdvantaAiError) {
        console.error(`[Edvanta AI /analyze-image ${error.statusCode}]`, error.code);
        return res.status(error.statusCode).json({
          error: error.message,
          code: error.code,
          retryable: error.retryable,
        });
      }
      console.error('[Edvanta AI /analyze-image error]', error instanceof Error ? error.message : 'Unknown');
      return res.status(500).json({
        error: 'Unable to analyze the attached image right now. Your photo is preserved so you can retry.',
        code: 'AI_IMAGE_ANALYSIS_FAILED',
        retryable: true,
      });
    }
  });

  // Conversational revision of an existing resource
  app.post('/api/ai/revise', async (req, res) => {
    try {
      const { currentResource, instruction } = req.body ?? {};
      if (!currentResource || typeof instruction !== 'string' || !instruction.trim()) {
        return res.status(400).json({
          error: 'Please enter a revision instruction for your current resource.',
          code: 'EMPTY_REVISION',
          retryable: false,
        });
      }
      const quota = await checkAndConsumeAiQuota({
        userId: req.edvantaActor?.userId,
        guestId: req.edvantaActor?.guestId,
      });
      if (!quota.allowed) {
        return res.status(429).json({
          error: `Monthly ${quota.summary.tierName} generation limit (${quota.summary.monthlyLimit}) reached.`,
          code: 'QUOTA_EXCEEDED',
          retryable: false,
          usage: quota.summary,
        });
      }
      const result = await reviseAcademicResource(currentResource, instruction);
      return res.json(result);
    } catch (error) {
      if (error instanceof EdvantaAiError) {
        console.error(`[Edvanta AI /revise ${error.statusCode}]`, error.code);
        return res.status(error.statusCode).json({
          error: error.message,
          code: error.code,
          retryable: error.retryable,
        });
      }
      console.error('[Edvanta AI /revise error]', error instanceof Error ? error.message : 'Unknown');
      return res.status(500).json({
        error: 'Unable to apply your revision right now. Your existing resource has been preserved.',
        code: 'AI_REVISION_FAILED',
        retryable: true,
      });
    }
  });

  // Generate a 3-5 question interactive quiz (MCQ, True/False, Short Answer)
  app.post('/api/ai/quiz', async (req, res) => {
    try {
      const {
        topic,
        subject,
        grade,
        difficulty,
        questionCount,
        language,
        sourceResource,
      } = req.body ?? {};
      const quota = await checkAndConsumeAiQuota({
        userId: req.edvantaActor?.userId,
        guestId: req.edvantaActor?.guestId,
      });
      if (!quota.allowed) {
        return res.status(429).json({
          error: `Monthly ${quota.summary.tierName} generation limit (${quota.summary.monthlyLimit}) reached.`,
          code: 'QUOTA_EXCEEDED',
          retryable: false,
          usage: quota.summary,
        });
      }
      const quiz = await generateInteractiveQuiz({
        topic,
        subject,
        grade,
        difficulty,
        questionCount,
        language,
        sourceResource: sourceResource ?? null,
      });
      return res.json({ quiz });
    } catch (error) {
      if (error instanceof EdvantaAiError) {
        console.error(`[Edvanta AI /quiz ${error.statusCode}]`, error.code);
        return res.status(error.statusCode).json({
          error: error.message,
          code: error.code,
          retryable: error.retryable,
        });
      }
      console.error('[Edvanta AI /quiz error]', error instanceof Error ? error.message : 'Unknown');
      return res.status(500).json({
        error: 'Unable to generate an interactive quiz right now. Please try again.',
        code: 'AI_QUIZ_FAILED',
        retryable: true,
      });
    }
  });

  // Create a privacy-safe public Genius Card share link (/challenge/:token)
  app.post('/api/cards', requireEdvantaActor, shareRateLimiter, async (req, res) => {
    try {
      const card = await createShareCardPersistent(req.body ?? {});
      return res.status(201).json({
        card,
        sharePath: `/challenge/${card.shareToken}`,
      });
    } catch (error) {
      return res.status(400).json({
        error:
          error instanceof Error
            ? error.message
            : 'Unable to create Genius Card from this content.',
        code: 'INVALID_SHARE_CARD',
        retryable: false,
      });
    }
  });

  // Retrieve a privacy-safe public Genius Card by share token
  app.get('/api/share/:token', async (req, res) => {
    const card = await getShareCardByTokenPersistent(req.params.token);
    if (!card) {
      return res.status(404).json({
        error: 'This Genius Card link was not found or has expired.',
        code: 'SHARE_CARD_NOT_FOUND',
        retryable: false,
      });
    }
    return res.json({ card });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vitePromise = (async () => {
      const { createServer: createViteServer } = await import('vite');
      return createViteServer({
        server: {
          middlewareMode: true,
          hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
        },
        appType: 'spa',
      });
    })();

    vitePromise.catch((err) => {
      console.error('Failed to initialize Vite dev middleware:', err);
    });

    app.use(async (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        return next();
      }
      try {
        const vite = await vitePromise;
        return vite.middlewares(req, res, next);
      } catch (err) {
        return next(err);
      }
    });
  } else {
    const distPath = path.resolve(import.meta.dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Centralized JSON error handling middleware (prevents HTML 400/413 leaks on malformed or oversized payloads)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const e = err as { type?: string; status?: number; statusCode?: number; message?: string };
    if (e?.type === 'entity.too.large' || e?.status === 413) {
      return res.status(413).json({
        error: 'Uploaded images or request data exceed the 12 MB limit. Please attach fewer or smaller photos.',
        code: 'PAYLOAD_TOO_LARGE',
        retryable: false,
      });
    }
    if (e?.type === 'entity.parse.failed' || (err instanceof SyntaxError && e?.status === 400)) {
      return res.status(400).json({
        error: 'Invalid JSON request payload.',
        code: 'INVALID_JSON',
        retryable: false,
      });
    }
    const statusCode =
      typeof e?.statusCode === 'number' && e.statusCode >= 400 && e.statusCode < 600
        ? e.statusCode
        : 500;
    console.error('[Edvanta server error]', err instanceof Error ? err.message : 'Unknown error');
    return res.status(statusCode).json({
      error: 'Unexpected server error. Your work has been preserved — please try again.',
      code: 'INTERNAL_SERVER_ERROR',
      retryable: statusCode >= 500,
    });
  });

  await new Promise<void>((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`Edvanta server running on http://localhost:${PORT}`);
      resolve();
    });
  });

  const shutdown = (signal: string) => {
    console.info(`[Edvanta] Received ${signal}; closing HTTP server cleanly.`);
    httpServer.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start Edvanta server:', err);
  process.exit(1);
});
