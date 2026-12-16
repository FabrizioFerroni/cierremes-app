import { Cuenta } from '@app/features/admin/cuentas/dto/response/cuenta.response';
import { ApiResponse } from '@app/shared/response/api-response-ok';

export interface ListPaginationMeta {
  itemsPerPage: number;
  totalItems: number;
  currentPage: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface CuentaMovData {
  cuentas: Cuenta[];
  meta?: ListPaginationMeta;
}
export type CuentaMovResponse = ApiResponse<CuentaMovData>;
