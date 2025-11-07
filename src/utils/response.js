'use strict';

function createSuccess(data, meta) {
  return { success: true, data, meta: meta || null };
}

function createError(code, message, details) {
  return { success: false, error: { code, message, details: details || null } };
}

module.exports = {
  createSuccess,
  createError
};


