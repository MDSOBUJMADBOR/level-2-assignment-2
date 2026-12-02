export interface FieldError { field: string; message: string }

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly errors?: FieldError[];
  constructor(statusCode: number, message: string, errors?: FieldError[]) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    this.name = "AppError";
    Object.setPrototypeOf(this, new.target.prototype);
    Error.captureStackTrace(this, this.constructor);
  }
}

export const validationError = (field: string, message: string): AppError =>
  new AppError(400, "Validation Error", [{ field, message }]);