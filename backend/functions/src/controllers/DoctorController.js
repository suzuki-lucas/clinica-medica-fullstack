const { DoctorService } = require('../services/DoctorService');

class DoctorController {
  constructor(service = new DoctorService()) {
    this.service = service;
  }

  async create(req, res) {
    const doctor = await this.service.create(req.body);
    return res.status(201).json({ data: doctor });
  }

  async findAll(req, res) {
    const doctors = await this.service.findAll(req.query);
    return res.status(200).json({ data: doctors, count: doctors.length });
  }

  async findById(req, res) {
    const doctor = await this.service.findById(req.params.id);
    return res.status(200).json({ data: doctor });
  }

  /*
   * PRÓXIMA ENTREGA: UPDATE, VÍNCULO DE USUÁRIO E DELETE
   *
  async update(req, res) {
    const doctor = await this.service.update(req.params.id, req.body);
    return res.status(200).json({ data: doctor });
  }

  async updateUserLink(req, res) {
    const doctor = await this.service.updateUserLink(req.params.id, req.body);
    return res.status(200).json({ data: doctor });
  }

  async delete(req, res) {
    await this.service.delete(req.params.id);
    return res.status(204).send();
  }
  */
}

module.exports = { DoctorController };
