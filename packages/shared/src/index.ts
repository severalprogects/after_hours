/** Неуспешное завершение ожидаемой операции содержит код, понятный клиенту. */
export type Result<T, E> = { success: true; data: T } | { success: false; error: E };
export type * from './race';
