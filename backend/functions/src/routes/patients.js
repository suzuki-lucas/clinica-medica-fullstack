const { Router } = require('express');
const { PatientController } = require('../controllers/PatientController');
const { asyncHandler } = require('../utils/asyncHandler');

const patientsRouter = Router();
const controller = new PatientController();

patientsRouter.post('/', asyncHandler(controller.create.bind(controller)));
patientsRouter.get('/', asyncHandler(controller.findAll.bind(controller)));
patientsRouter.get('/:id', asyncHandler(controller.findById.bind(controller)));

patientsRouter.patch('/:id', asyncHandler(controller.update.bind(controller)));
patientsRouter.delete('/:id', asyncHandler(controller.delete.bind(controller)));

module.exports = { patientsRouter };