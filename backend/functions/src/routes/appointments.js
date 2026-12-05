const { Router } = require('express');
const { AppointmentController } = require('../controllers/AppointmentController');
const { asyncHandler } = require('../utils/asyncHandler');

const appointmentsRouter = Router();
const controller = new AppointmentController();

appointmentsRouter.post('/', asyncHandler(controller.create.bind(controller)));
appointmentsRouter.get('/', asyncHandler(controller.findAll.bind(controller)));

appointmentsRouter.patch('/:id/status', asyncHandler(controller.changeStatus.bind(controller)));
appointmentsRouter.patch('/:id/cancel', asyncHandler(controller.cancel.bind(controller)));

appointmentsRouter.get('/:id', asyncHandler(controller.findById.bind(controller)));

// PRÓXIMA ENTREGA:
// appointmentsRouter.patch('/:id', asyncHandler(controller.update.bind(controller)));

module.exports = { appointmentsRouter };