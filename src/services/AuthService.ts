import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { UserModel } from '../models/DomainModels';
import { AuthSession, LoginInput, RegisterInput, UserDTO, UserRole } from '../shared/types';
import { ValidationService } from './ValidationService';

export interface UserAuthRecord extends UserDTO {
  passwordHash: string;
}

export interface CreateUserAuthInput {
  username: string;
  email: string;
  passwordHash: string;
  role: UserRole;
}

/**
 * Contrato de repositório necessário para autenticação (baixo acoplamento via DI).
 */
export interface IUserAuthRepository {
  findByUsernameOrEmail(identifier: string): Promise<UserAuthRecord | null>;
  findById(id: number): Promise<UserDTO | UserAuthRecord | null>;
  create(input: CreateUserAuthInput): Promise<UserDTO | UserAuthRecord>;
}

/**
 * Erro específico para falhas de autenticação e autorização.
 */
export class AuthError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = 'AuthError';
    Object.setPrototypeOf(this, AuthError.prototype);
  }
}

interface LoginAttemptState {
  attempts: number;
  windowStart: number;
  lockedUntil: number;
}

export interface AuthServiceOptions {
  maxFailedAttempts?: number;
  attemptWindowMs?: number;
  lockoutDurationMs?: number;
  sessionTtlMs?: number;
}

/**
 * Serviço POO de autenticação, registro seguro com bcrypt (saltRounds = 12),
 * proteção básica contra força bruta (rate limit / lockout), comparação em tempo
 * constante e controle de sessão com expiração em memória no Main Process (RNF04).
 */
export class AuthService {
  public static readonly SALT_ROUNDS = 12;
  private static readonly DEFAULT_MAX_FAILED_ATTEMPTS = 5;
  private static readonly DEFAULT_ATTEMPT_WINDOW_MS = 60 * 1000;
  private static readonly DEFAULT_LOCKOUT_DURATION_MS = 60 * 1000;
  private static readonly DEFAULT_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
  // Hash bcrypt dummy (cost 12) para mitigar enumeração por timing quando o usuário não existe
  private static readonly DUMMY_PASSWORD_HASH =
    '$2a$12$CwTycUXWue0Thq9StjUM0uJ8lK2j1y6qP6cY7rX8sT9uV0wX1yZ2a';

  private readonly userRepository: IUserAuthRepository;
  private readonly validationService: ValidationService;
  private readonly maxFailedAttempts: number;
  private readonly attemptWindowMs: number;
  private readonly lockoutDurationMs: number;
  private readonly sessionTtlMs: number;
  private readonly loginAttempts = new Map<string, LoginAttemptState>();
  private currentSession: AuthSession | null = null;
  private currentSessionExpiresAt = 0;

  public constructor(
    userRepository: IUserAuthRepository,
    validationService: ValidationService = new ValidationService(),
    options: AuthServiceOptions = {}
  ) {
    this.userRepository = userRepository;
    this.validationService = validationService;
    this.maxFailedAttempts =
      options.maxFailedAttempts ?? AuthService.DEFAULT_MAX_FAILED_ATTEMPTS;
    this.attemptWindowMs = options.attemptWindowMs ?? AuthService.DEFAULT_ATTEMPT_WINDOW_MS;
    this.lockoutDurationMs =
      options.lockoutDurationMs ?? AuthService.DEFAULT_LOCKOUT_DURATION_MS;
    this.sessionTtlMs = options.sessionTtlMs ?? AuthService.DEFAULT_SESSION_TTL_MS;
  }

  public async register(input: RegisterInput): Promise<AuthSession> {
    const validated = this.validationService.validateRegisterInput(input);

    const existingByUsername = await this.userRepository.findByUsernameOrEmail(validated.username);
    if (existingByUsername) {
      throw new AuthError('Nome de usuário já está em uso.');
    }

    const existingByEmail = await this.userRepository.findByUsernameOrEmail(validated.email);
    if (existingByEmail) {
      throw new AuthError('E-mail já está cadastrado.');
    }

    const passwordHash = await bcrypt.hash(validated.password, AuthService.SALT_ROUNDS);
    const createdUser = await this.userRepository.create({
      username: validated.username,
      email: validated.email,
      passwordHash,
      role: validated.role
    });

    const safeUser = new UserModel(createdUser).toDTO();
    return this.establishSession(safeUser);
  }

  public async login(input: LoginInput): Promise<AuthSession> {
    const validated = this.validationService.validateLoginInput(input);
    const attemptKey = validated.identifier.trim().toLowerCase();
    this.assertNotLockedOut(attemptKey);

    const userRecord = await this.userRepository.findByUsernameOrEmail(validated.identifier);

    if (!userRecord) {
      await bcrypt.compare(validated.password, AuthService.DUMMY_PASSWORD_HASH);
      this.recordFailedAttempt(attemptKey);
      throw new AuthError('Usuário ou senha inválidos.');
    }

    const isPasswordValid = await bcrypt.compare(validated.password, userRecord.passwordHash);
    if (!isPasswordValid) {
      this.recordFailedAttempt(attemptKey);
      throw new AuthError('Usuário ou senha inválidos.');
    }

    this.loginAttempts.delete(attemptKey);
    const safeUser = new UserModel(userRecord).toDTO();
    return this.establishSession(safeUser);
  }

  public logout(token?: string): void {
    if (!this.currentSession) {
      return;
    }
    if (token === undefined || this.tokensMatch(token, this.currentSession.token)) {
      this.currentSession = null;
      this.currentSessionExpiresAt = 0;
    }
  }

  public getCurrentUser(token?: string): UserDTO | null {
    if (!this.hasValidSession()) {
      return null;
    }
    if (token !== undefined && !this.tokensMatch(token, this.currentSession!.token)) {
      return null;
    }
    return { ...this.currentSession!.user };
  }

  public getCurrentSession(): AuthSession | null {
    if (!this.hasValidSession()) {
      return null;
    }
    return {
      user: { ...this.currentSession!.user },
      token: this.currentSession!.token
    };
  }

  public requireAuthenticatedUser(token?: string): UserDTO {
    const user = this.getCurrentUser(token);
    if (!user) {
      throw new AuthError('Usuário não autenticado ou sessão expirada. Faça login para continuar.');
    }
    return user;
  }

  private hasValidSession(): boolean {
    if (!this.currentSession) {
      return false;
    }
    if (Date.now() > this.currentSessionExpiresAt) {
      this.currentSession = null;
      this.currentSessionExpiresAt = 0;
      return false;
    }
    return true;
  }

  private tokensMatch(provided: string, expected: string): boolean {
    if (typeof provided !== 'string' || provided.length !== expected.length) {
      return false;
    }
    const bufA = Buffer.from(provided, 'utf8');
    const bufB = Buffer.from(expected, 'utf8');
    if (bufA.length !== bufB.length) {
      return false;
    }
    return crypto.timingSafeEqual(bufA, bufB);
  }

  private assertNotLockedOut(attemptKey: string): void {
    const state = this.loginAttempts.get(attemptKey);
    if (!state) {
      return;
    }
    const now = Date.now();
    if (state.lockedUntil > now) {
      const remainingSec = Math.max(1, Math.ceil((state.lockedUntil - now) / 1000));
      throw new AuthError(
        `Muitas tentativas de login falhas. Aguarde ${remainingSec}s antes de tentar novamente.`
      );
    }
    if (now - state.windowStart > this.attemptWindowMs && state.lockedUntil <= now) {
      this.loginAttempts.delete(attemptKey);
    }
  }

  private recordFailedAttempt(attemptKey: string): void {
    const now = Date.now();
    const existing = this.loginAttempts.get(attemptKey);
    if (!existing || now - existing.windowStart > this.attemptWindowMs) {
      const lockedUntil = this.maxFailedAttempts <= 1 ? now + this.lockoutDurationMs : 0;
      this.loginAttempts.set(attemptKey, {
        attempts: 1,
        windowStart: now,
        lockedUntil
      });
      return;
    }

    const attempts = existing.attempts + 1;
    this.loginAttempts.set(attemptKey, {
      attempts,
      windowStart: existing.windowStart,
      lockedUntil: attempts >= this.maxFailedAttempts ? now + this.lockoutDurationMs : 0
    });
  }

  private establishSession(user: UserDTO): AuthSession {
    const token = crypto.randomBytes(32).toString('hex');
    const session: AuthSession = {
      user: { ...user },
      token
    };
    this.currentSession = session;
    this.currentSessionExpiresAt = Date.now() + this.sessionTtlMs;
    return {
      user: { ...session.user },
      token: session.token
    };
  }
}
