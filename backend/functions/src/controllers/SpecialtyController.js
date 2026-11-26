const { SpecialtyService } = require('../services/SpecialtyService');

class SpecialtyController {
  constructor(service = new SpecialtyService()) {
    this.service = service;
  }

  async create(req, res) {
    const specialty = await this.service.create(req.body);
    return res.status(201).json({ data: specialty });
  }

  async findAll(req, res) {
    const specialties = await this.service.findAll(req.query);
    return res.status(200).json({ data: specialties, count: specialties.length });
  }

  async findById(req, res) {
    const specialty = await this.service.findById(req.params.id);
    return res.status(200).json({ data: specialty });
  }

  async update(req, res) {
    const specialty = await this.service.update(req.params.id, req.body);
    return res.status(200).json({ data: specialty });
  }

  async delete(req, res) {
    await this.service.delete(req.params.id);
    return res.status(204).send();
  }
}

module.exports = { SpecialtyController };