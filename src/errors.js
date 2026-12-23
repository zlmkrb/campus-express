export class AppError extends Error {
  constructor(status, message, code = 'ERROR') {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
  }
}

export const badRequest = (message) => new AppError(400, message, 'BAD_REQUEST');
export const unauthorized = (message = '请先登录') => new AppError(401, message, 'UNAUTHORIZED');
export const forbidden = (message = '无权执行此操作') => new AppError(403, message, 'FORBIDDEN');
export const notFound = (message = '数据不存在') => new AppError(404, message, 'NOT_FOUND');
export const conflict = (message) => new AppError(409, message, 'CONFLICT');
