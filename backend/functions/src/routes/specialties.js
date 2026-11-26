const { Router } = require('express');
const { SpecialtyController } = require('../controllers/SpecialtyController');
const { asyncHandler } = require('../utils/asyncHandler');

const specialtiesRouter = Router();
const controller = new SpecialtyController();

specialtiesRouter.post('/', asyncHandler(controller.create.bind(controller)));
specialtiesRouter.get('/', asyncHandler(controller.findAll.bind(controller)));
specialtiesRouter.get('/:id', asyncHandler(controller.findById.bind(controller)));
specialtiesRouter.patch('/:id', asyncHandler(controller.update.bind(controller)));
specialtiesRouter.delete('/:id', asyncHandler(controller.delete.bind(controller)));

module.exports = { specialtiesRouter };