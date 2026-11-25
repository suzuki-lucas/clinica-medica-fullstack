const { auth } = require('../config/firebase');
const { UserRepository } = require('../repositories/UserRepository');
const { AppError } = require('../errors/AppError');

const ROLES = ['receptionist', 'doctor'];

class UserService {
  constructor() {
    this.userRepository = new UserRepository();
  }

  validateName(name) {
    const value = typeof name === 'string' ? name.trim() : '';
    if (value.length < 2 || value.length > 120) {
      throw new AppError(400, 'INVALID_NAME', 'Nome deve ter entre 2 e 120 caracteres');
    }
    return value;
  }

  // Usado pelo authMiddleware. Retorna null se o perfil não existir.
  async findProfile(uid) {
    return this.userRepository.findById(uid);
  }

  // Cria SOMENTE o perfil. A conta (email/senha) já existe no Firebase Auth.
  async create({ id, name, role }) {
    if (!id) {
      throw new AppError(400, 'INVALID_ID', 'id (uid) é obrigatório');
    }
    const cleanName = this.validateName(name);
    if (!ROLES.includes(role)) {
      throw new AppError(400, 'INVALID_ROLE', `Role deve ser: ${ROLES.join(' ou ')}`);
    }

    let authUser;
    try {
      authUser = await auth.getUser(id);
    } catch {
      throw new AppError(404, 'AUTH_USER_NOT_FOUND', 'Conta não encontrada no Firebase Authentication');
    }
    if (!authUser.email) {
      throw new AppError(400, 'INVALID_EMAIL', 'Conta do Firebase sem email');
    }

    try {
      return await this.userRepository.create({
        id: authUser.uid,
        name: cleanName,
        email: authUser.email.toLowerCase(),
        role,
      });
    } catch (error) {
      if (error.code === 6) { // ALREADY_EXISTS do Firestore
        throw new AppError(409, 'USER_ALREADY_EXISTS', 'Já existe perfil para esta conta');
      }
      throw error;
    }
  }

  async findAll() {
    return this.userRepository.findAll();
  }

  async findById(id) {
    const user = await this.userRepository.findById(id);
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'Usuário não encontrado');
    }
    return user;
  }

  // Whitelist: só "name" pode mudar. role, email, doctorId e datas não entram.
  async update(id, data = {}) {
    const keys = Object.keys(data);
    if (keys.length !== 1 || keys[0] !== 'name') {
      throw new AppError(400, 'INVALID_FIELDS', 'Apenas o campo name pode ser alterado');
    }
    const name = this.validateName(data.name);
    await this.findById(id);
    return this.userRepository.update(id, { name });
  }

  // Remove só o perfil. A conta do Auth permanece (sem perfil, ela recebe 403).
  async delete(id, loggedUserId) {
    if (id === loggedUserId) {
      throw new AppError(409, 'CANNOT_DELETE_SELF', 'Você não pode excluir o próprio perfil');
    }
    const user = await this.findById(id);
    if (user.doctorId) {
      throw new AppError(409, 'USER_LINKED_TO_DOCTOR', 'Usuário vinculado a um médico. Remova o vínculo antes');
    }
    await this.userRepository.delete(id);
  }
}

module.exports = { UserService, ROLES };