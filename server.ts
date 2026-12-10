import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type {NextFunction, Request, Response} from 'express';
import {createServer as createViteServer} from 'vite';

interface ClaimedBootstrapCredential {
  saltHex: string;
  hashHex: string;
  claimedBy: string;
  claimedAt: string;
}

interface ServerAuditLog {
  id: string;
  actorName: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  severity: 'info' | 'warning' | 'critical';
  source: 'server';
  createdAt: string;
}

interface AdminTokenPayload {
  sub: string;
  actorName: string;
  role: 'super_admin';
  iat: number;
  exp: number;
  jti: string;
}

const PORT = 3000;
const TOKEN_TTL_MS = 1000 * 60 * 60 * 4; // 4 hours
const RATE_WINDOW_MS = 1000 * 60 * 5; // 5 minutes
const MAX_FAILED_ATTEMPTS = 5;

const SESSION_SIGNING_KEY =
  process.env.SESSION_SIGNING_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

let claimedCredential: ClaimedBootstrapCredential | null = null;
const revokedTokenIds = new Set<string>();
const failedAttemptTracker = new Map<string, number[]>();
const serverAuditLogs: ServerAuditLog[] = [];

function getEnvBootstrapKey(): string {
  return (process.env.ADMIN_BOOTSTRAP_KEY || '').trim();
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (failedAttemptTracker.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  failedAttemptTracker.set(ip, recent);
  return recent.length >= MAX_FAILED_ATTEMPTS;
}

function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const recent = (failedAttemptTracker.get(ip) || []).filter((ts) => now - ts < RATE_WINDOW_MS);
  recent.push(now);
  failedAttemptTracker.set(ip, recent);
}

function clearFailedAttempts(ip: string): void {
  failedAttemptTracker.delete(ip);
}

function hashPasscodeScrypt(passcode: string, saltHex?: string): {saltHex: string; hashHex: string} {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64);
  return {saltHex: salt, hashHex: derived.toString('hex')};
}

function safeEqualStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function safeEqualHex(aHex: string, bHex: string): boolean {
  const bufA = Buffer.from(aHex, 'hex');
  const bufB = Buffer.from(bHex, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signAdminToken(payload: AdminTokenPayload): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyAdminToken(token: string): AdminTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(body).digest('base64url');
  if (!safeEqualStrings(sig, expectedSig)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as AdminTokenPayload;
    if (decoded.role !== 'super_admin' || !decoded.exp || decoded.exp < Date.now()) {
      return null;
    }
    if (revokedTokenIds.has(decoded.jti)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

function appendServerAudit(entry: Omit<ServerAuditLog, 'id' | 'source' | 'createdAt'>): ServerAuditLog {
  const log: ServerAuditLog = {
    ...entry,
    id: `srv-log-${crypto.randomUUID()}`,
    source: 'server',
    createdAt: new Date().toISOString(),
  };
  serverAuditLogs.unshift(log);
  if (serverAuditLogs.length > 500) {
    serverAuditLogs.length = 500;
  }
  return log;
}

function requireSuperAdminBearer(req: Request, res: Response, next: NextFunction): void {
  const auth = req.headers.authorization || '';
  const match = auth.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    res.status(401).json({error: 'Super Admin verification required.'});
    return;
  }
  const verified = verifyAdminToken(match[1].trim());
  if (!verified) {
    res.status(403).json({error: 'Invalid or expired Super Admin session.'});
    return;
  }
  (req as Request & {adminSession?: AdminTokenPayload}).adminSession = verified;
  next();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({limit: '1mb'}));

  // Public bootstrap status (never leaks secrets or hashes)
  app.get('/api/admin/bootstrap/status', (req, res) => {
    const envConfigured = Boolean(getEnvBootstrapKey());
    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    const session = match ? verifyAdminToken(match[1].trim()) : null;

    res.json({
      mode: envConfigured ? 'env_key' : claimedCredential ? 'claimed' : 'unclaimed',
      requiresInitialClaim: !envConfigured && !claimedCredential,
      verified: Boolean(session),
      expiresAt: session ? new Date(session.exp).toISOString() : null,
      claimedBy: claimedCredential?.claimedBy || null,
      claimedAt: claimedCredential?.claimedAt || null,
    });
  });

  // One-time atomic first-run bootstrap setup when ADMIN_BOOTSTRAP_KEY is unset
  app.post('/api/admin/bootstrap/claim', (req, res) => {
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      res.status(429).json({error: 'Too many attempts. Please wait 5 minutes and try again.'});
      return;
    }

    if (getEnvBootstrapKey()) {
      res.status(409).json({
        error: 'Bootstrap key is already configured via server environment. Please verify with that key.',
      });
      return;
    }

    if (claimedCredential) {
      res.status(409).json({
        error: 'Bootstrap credentials have already been claimed. Enter your existing Super Admin passcode.',
      });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    const actorName =
      typeof req.body?.actorName === 'string' && req.body.actorName.trim()
        ? req.body.actorName.trim().slice(0, 80)
        : 'Vannak Admin';

    if (passcode.length < 8 || passcode.length > 128) {
      res.status(400).json({error: 'Bootstrap passcode must be between 8 and 128 characters.'});
      return;
    }

    const {saltHex, hashHex} = hashPasscodeScrypt(passcode);
    claimedCredential = {
      saltHex,
      hashHex,
      claimedBy: actorName,
      claimedAt: new Date().toISOString(),
    };
    clearFailedAttempts(ip);

    const token = signAdminToken({
      sub: 'prof-admin-1',
      actorName,
      role: 'super_admin',
      iat: Date.now(),
      exp: Date.now() + TOKEN_TTL_MS,
      jti: crypto.randomUUID(),
    });

    const auditEntry = appendServerAudit({
      actorName,
      action: 'ADMIN_BOOTSTRAP_CLAIMED',
      targetType: 'system_auth',
      targetId: 'super_admin_bootstrap',
      details: 'First-run Super Admin bootstrap credential claimed and scrypt-hashed on server',
      severity: 'critical',
    });

    res.status(201).json({
      ok: true,
      token,
      expiresAt: new Date(Date.now() + TOKEN_TTL_MS).toISOString(),
      auditEntry,
    });
  });

  // Verify Super Admin bootstrap credentials and issue in-memory Bearer token
  app.post('/api/admin/auth/verify', (req, res) => {
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      res.status(429).json({error: 'Too many failed verification attempts. Wait 5 minutes before retrying.'});
      return;
    }

    const envKey = getEnvBootstrapKey();
    if (!envKey && !claimedCredential) {
      res.status(412).json({
        error: 'Bootstrap credentials have not been claimed yet. Complete first-run setup first.',
      });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    const actorName =
      typeof req.body?.actorName === 'string' && req.body.actorName.trim()
        ? req.body.actorName.trim().slice(0, 80)
        : 'Vannak Admin';

    if (!passcode) {
      res.status(400).json({error: 'Bootstrap passcode is required.'});
      return;
    }

    let valid = false;
    if (envKey) {
      valid = safeEqualStrings(passcode, envKey);
    } else if (claimedCredential) {
      const candidate = hashPasscodeScrypt(passcode, claimedCredential.saltHex);
      valid = safeEqualHex(candidate.hashHex, claimedCredential.hashHex);
    }

    if (!valid) {
      recordFailedAttempt(ip);
      const failLog = appendServerAudit({
        actorName,
        action: 'ADMIN_AUTH_FAILED',
        targetType: 'system_auth',
        targetId: 'super_admin_bootstrap',
        details: `Failed Super Admin credential verification from ${ip}`,
        severity: 'warning',
      });
      res.status(401).json({error: 'Invalid Super Admin bootstrap credentials.', auditEntry: failLog});
      return;
    }

    clearFailedAttempts(ip);
    const expiresAt = Date.now() + TOKEN_TTL_MS;
    const token = signAdminToken({
      sub: 'prof-admin-1',
      actorName,
      role: 'super_admin',
      iat: Date.now(),
      exp: expiresAt,
      jti: crypto.randomUUID(),
    });

    const auditEntry = appendServerAudit({
      actorName,
      action: 'ADMIN_AUTH_VERIFIED',
      targetType: 'system_auth',
      targetId: 'super_admin_bootstrap',
      details: `Super Admin session verified (${envKey ? 'env bootstrap key' : 'scrypt claimed credential'})`,
      severity: 'info',
    });

    res.json({
      ok: true,
      token,
      expiresAt: new Date(expiresAt).toISOString(),
      auditEntry,
    });
  });

  // Revoke active Super Admin Bearer token on lock/logout
  app.post('/api/admin/auth/logout', requireSuperAdminBearer, (req, res) => {
    const session = (req as Request & {adminSession?: AdminTokenPayload}).adminSession;
    if (session?.jti) {
      revokedTokenIds.add(session.jti);
    }
    const auditEntry = appendServerAudit({
      actorName: session?.actorName || 'Super Admin',
      action: 'ADMIN_SESSION_LOCKED',
      targetType: 'system_auth',
      targetId: 'super_admin_bootstrap',
      details: 'Super Admin console manually locked and Bearer token revoked',
      severity: 'info',
    });
    res.json({ok: true, auditEntry});
  });

  // Protected Super Admin Audit Logs endpoints
  app.get('/api/admin/audit-logs', requireSuperAdminBearer, (_req, res) => {
    res.json({logs: serverAuditLogs});
  });

  app.post('/api/admin/audit-logs', requireSuperAdminBearer, (req, res) => {
    const session = (req as Request & {adminSession?: AdminTokenPayload}).adminSession!;
    const action = typeof req.body?.action === 'string' ? req.body.action.trim().slice(0, 80) : '';
    const targetType =
      typeof req.body?.targetType === 'string' ? req.body.targetType.trim().slice(0, 60) : 'system';
    const targetId =
      typeof req.body?.targetId === 'string' ? req.body.targetId.trim().slice(0, 120) : 'global';
    const details =
      typeof req.body?.details === 'string' ? req.body.details.trim().slice(0, 500) : '';
    const severity =
      req.body?.severity === 'critical' || req.body?.severity === 'warning' ? req.body.severity : 'info';

    if (!action) {
      res.status(400).json({error: 'Audit action name is required.'});
      return;
    }

    const entry = appendServerAudit({
      actorName: session.actorName,
      action,
      targetType,
      targetId,
      details,
      severity,
    });
    res.status(201).json({ok: true, entry});
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SUPER MINI SHOP server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
