const { AppointmentService } = require('../services/AppointmentService');

class AppointmentController {
  constructor(service = new AppointmentService()) {
    this.service = service;
  }

  async create(req, res) {
    const appointment = await this.service.create(req.body, req.user);
    return res.status(201).json({ data: appointment });
  }

  async findAll(req, res) {
    const appointments = await this.service.findAll(req.query, req.user);
    return res.status(200).json({ data: appointments, count: appointments.length });
  }

  async findById(req, res) {
    const appointment = await this.service.findById(req.params.id, req.user);
    return res.status(200).json({ data: appointment });
  }

  async changeStatus(req, res) {
    const appointment = await this.service.changeStatus(req.params.id, req.body, req.user);
    return res.status(200).json({ data: appointment });
  }

  async cancel(req, res) {
    const appointment = await this.service.cancel(req.params.id, req.user);
    return res.status(200).json({ data: appointment });
  }

  /*
   * PRÓXIMA ENTREGA: UPDATE E CANCELAMENTO
   *
  async update(req, res) {
    const appointment = await this.service.update(req.params.id, req.body, req.user);
    return res.status(200).json({ data: appointment });
  }
  */
}

module.exports = { AppointmentController };
