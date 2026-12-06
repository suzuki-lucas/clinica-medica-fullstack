const { PatientService } = require('../services/PatientService');

class PatientController {
  constructor(service = new PatientService()) {
    this.service = service;
  }

  async create(req, res) {
    const patient = await this.service.create(req.body);
    return res.status(201).json({ data: patient });
  }

  async findAll(req, res) {
    const patients = await this.service.findAll(req.query);
    return res.status(200).json({ data: patients, count: patients.length });
  }

  async findById(req, res) {
    const patient = await this.service.findById(req.params.id);
    return res.status(200).json({ data: patient });
  }

  async update(req, res) {
    const patient = await this.service.update(req.params.id, req.body);
    return res.status(200).json({ data: patient });
  }

  async delete(req, res) {
    await this.service.delete(req.params.id);
    return res.status(204).send();
  }

}

module.exports = { PatientController };