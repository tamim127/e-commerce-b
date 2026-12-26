/** List endpoints return this shape. `page` is 1-based; pageSize is capped at 100 by the validation pipe. */
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
