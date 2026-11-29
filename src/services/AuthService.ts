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

/**
 * Serviço POO de autenticação, registro seguro com bcrypt (saltRounds = 12)
 * e controle de sessão em memória no Main Process (RNF04).
 */
export class AuthService {
  public static readonly SALT_ROUNDS = 12;

  private readonly userRepository: IUserAuthRepository;
  private readonly validationService: ValidationService;
  private currentSession: AuthSession | null = null;

  public constructor(
    userRepository: IUserAuthRepository,
    validationService: ValidationService = new ValidationService()
  ) {
    this.userRepository = userRepository;
    this.validationService = validationService;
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
    const userRecord = await this.userRepository.findByUsernameOrEmail(validated.identifier);

    if (!userRecord) {
      throw new AuthError('Usuário ou senha inválidos.');
    }

    const isPasswordValid = await bcrypt.compare(validated.password, userRecord.passwordHash);
    if (!isPasswordValid) {
      throw new AuthError('Usuário ou senha inválidos.');
    }

    const safeUser = new UserModel(userRecord).toDTO();
    return this.establishSession(safeUser);
  }

  public logout(token?: string): void {
    if (!this.currentSession) {
      return;
    }
    if (token === undefined || token === this.currentSession.token) {
      this.currentSession = null;
    }
  }

  public getCurrentUser(token?: string): UserDTO | null {
    if (!this.currentSession) {
      return null;
    }
    if (token !== undefined && token !== this.currentSession.token) {
      return null;
    }
    return { ...this.currentSession.user };
  }

  public getCurrentSession(): AuthSession | null {
    if (!this.currentSession) {
      return null;
    }
    return {
      user: { ...this.currentSession.user },
      token: this.currentSession.token
    };
  }

  public requireAuthenticatedUser(token?: string): UserDTO {
    const user = this.getCurrentUser(token);
    if (!user) {
      throw new AuthError('Usuário não autenticado. Faça login para continuar.');
    }
    return user;
  }

  private establishSession(user: UserDTO): AuthSession {
    const token = crypto.randomBytes(32).toString('hex');
    const session: AuthSession = {
      user: { ...user },
      token
    };
    this.currentSession = session;
    return {
      user: { ...session.user },
      token: session.token
    };
  }
}
