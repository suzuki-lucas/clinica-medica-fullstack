const { auth } = require('../config/firebase');
const { AppError } = require('../errors/AppError');
const { UserService, ROLES } = require('../services/UserService');

const userService = new UserService();

async function verifyToken(token) {
  try {
    return await auth.verifyIdToken(token);
  } catch (error) {
    if (error.code === 'auth/user-disabled') {
      throw new AppError(403, 'USER_DISABLED', 'Conta desativada');
    }
    throw new AppError(401, 'INVALID_TOKEN', 'Token inválido ou expirado');
  }
}

const profileCache = new Map();
const CACHE_MS = 60 * 1000;

async function getProfile(uid) {
  const hit = profileCache.get(uid);
  if (hit && hit.expires > Date.now()) return hit.profile;
  const profile = await userService.findProfile(uid);
  if (profile) profileCache.set(uid, { profile, expires: Date.now() + CACHE_MS });
  return profile;
}

async function authMiddleware(req, res, next) {
  try {
    const [scheme, token] = (req.headers.authorization || '').split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new AppError(401, 'TOKEN_MISSING', 'Token não informado');
    }

    const decoded = await verifyToken(token);

    const profile = await getProfile(decoded.uid);
    if (!profile) {
      throw new AppError(403, 'PROFILE_NOT_FOUND', 'Usuário sem perfil no sistema');
    }
    if (!ROLES.includes(profile.role)) {
      throw new AppError(403, 'INVALID_ROLE', 'Perfil com role inválida');
    }

    req.user = {
      uid: decoded.uid,
      email: decoded.email || profile.email,
      name: profile.name,
      role: profile.role,
      doctorId: profile.doctorId,
    };
    return next();
  } catch (error) {
    return next(error);
  }
}

module.exports = { authMiddleware };