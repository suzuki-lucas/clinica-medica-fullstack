const { Router } = require('express');
const { DoctorController } = require('../controllers/DoctorController');
const { asyncHandler } = require('../utils/asyncHandler');

const doctorsRouter = Router();
const controller = new DoctorController();

doctorsRouter.post('/', asyncHandler(controller.create.bind(controller)));
doctorsRouter.get('/', asyncHandler(controller.findAll.bind(controller)));

// PRÓXIMA ENTREGA: declarar /:id/user-link antes de /:id por clareza
// doctorsRouter.patch('/:id/user-link', asyncHandler(controller.updateUserLink.bind(controller)));

doctorsRouter.get('/:id', asyncHandler(controller.findById.bind(controller)));

// PRÓXIMA ENTREGA:
// doctorsRouter.patch('/:id', asyncHandler(controller.update.bind(controller)));
// doctorsRouter.delete('/:id', asyncHandler(controller.delete.bind(controller)));

module.exports = { doctorsRouter };
