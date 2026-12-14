class AppError extends Error {
  constructor(code, message, details) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.details = details;
  }
}

class ValidationError extends AppError {
  constructor(message) {
    super('INVALID_INPUT', message);
    this.name = 'ValidationError';
  }
}

function toPublicError(err) {
  if (err instanceof AppError) {
    return { code: err.code, message: err.message, details: err.details };
  }
  return {
    code: 'INTERNAL',
    message: 'Erreur interne. Consultez le journal pour le détail.',
  };
}

module.exports = { AppError, ValidationError, toPublicError };
