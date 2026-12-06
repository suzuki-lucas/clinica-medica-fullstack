const STATUSES = ['scheduled', 'confirmed', 'checked_in', 'in_progress', 'completed', 'cancelled', 'no_show'];

const TRANSITIONS = {
  scheduled: ['confirmed', 'cancelled', 'no_show'],
  confirmed: ['checked_in', 'cancelled', 'no_show'],
  checked_in: ['in_progress', 'cancelled'],
  in_progress: ['completed'],
  completed: [],
  cancelled: [],
  no_show: [],
};

const DOCTOR_ALLOWED = ['in_progress', 'completed'];

const RELEASE_SLOT = ['cancelled', 'no_show'];

const EDITABLE_STATUSES = ['scheduled', 'confirmed'];

module.exports = { STATUSES, TRANSITIONS, DOCTOR_ALLOWED, RELEASE_SLOT, EDITABLE_STATUSES };