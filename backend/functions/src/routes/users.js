const { Router } = require('express');
const { UserController } = require('../controllers/UserController');
const { authMiddleware } = require('../middlewares/auth');
const { authorize } = require('../middlewares/authorize');

const usersRouter = Router();
const userController = new UserController();

// Tudo abaixo exige token válido e cargo de recepcionista
usersRouter.use(authMiddleware);
usersRouter.use(authorize('receptionist'));

usersRouter.get('/', userController.findAll.bind(userController));
usersRouter.get('/:id', userController.findById.bind(userController));
usersRouter.patch('/:id', userController.update.bind(userController));
usersRouter.delete('/:id', userController.delete.bind(userController));

module.exports = { usersRouter };