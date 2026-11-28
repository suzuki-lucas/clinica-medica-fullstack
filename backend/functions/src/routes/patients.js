const { Router } = require('express');
const { PatientController } = require('../controllers/PatientController');
const { asyncHandler } = require('../utils/asyncHandler');

const patientsRouter = Router();
const controller = new PatientController();

patientsRouter.post('/', asyncHandler(controller.create.bind(controller)));
patientsRouter.get('/', asyncHandler(controller.findAll.bind(controller)));
patientsRouter.get('/:id', asyncHandler(controller.findById.bind(controller)));

// TODO: PATCH e DELETE ficam para a próxima entrega

module.exports = { patientsRouter };