const { Router } = require('express');
const { DoctorController } = require('../controllers/DoctorController');
const { asyncHandler } = require('../utils/asyncHandler');

const doctorsRouter = Router();
const controller = new DoctorController();

doctorsRouter.post('/', asyncHandler(controller.create.bind(controller)));
doctorsRouter.get('/', asyncHandler(controller.findAll.bind(controller)));

doctorsRouter.patch('/:id/user-link', asyncHandler(controller.updateUserLink.bind(controller)));

doctorsRouter.get('/:id', asyncHandler(controller.findById.bind(controller)));

doctorsRouter.patch('/:id', asyncHandler(controller.update.bind(controller)));
doctorsRouter.delete('/:id', asyncHandler(controller.delete.bind(controller)));

module.exports = { doctorsRouter };
