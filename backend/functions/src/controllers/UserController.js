const { UserService } = require('../services/UserService');

class UserController {
  constructor() {
    this.userService = new UserService();
  }

  // GET /api/me: o perfil já foi carregado pelo authMiddleware
  async me(req, res, next) {
    try {
      return res.status(200).json({ data: req.user });
    } catch (error) {
      return next(error);
    }
  }

  async findAll(req, res, next) {
    try {
      const data = await this.userService.findAll();
      return res.status(200).json({ data, count: data.length });
    } catch (error) {
      return next(error);
    }
  }

  async findById(req, res, next) {
    try {
      const data = await this.userService.findById(req.params.id);
      return res.status(200).json({ data });
    } catch (error) {
      return next(error);
    }
  }

  async update(req, res, next) {
    try {
      const data = await this.userService.update(req.params.id, req.body);
      return res.status(200).json({ data });
    } catch (error) {
      return next(error);
    }
  }

  async delete(req, res, next) {
    try {
      await this.userService.delete(req.params.id, req.user.uid);
      return res.status(204).send();
    } catch (error) {
      return next(error);
    }
  }
}

module.exports = { UserController };