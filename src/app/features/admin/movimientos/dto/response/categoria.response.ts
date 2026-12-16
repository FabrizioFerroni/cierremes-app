import { Categoria } from '@app/features/admin/categorias/response/categoria.response';
import { ApiResponse } from '@app/shared/response/api-response-ok';
import { ListPaginationMeta } from './cuentas.response';

export interface CategoriaMovData {
  categorias: Categoria[];
  meta?: ListPaginationMeta;
}
export type CategoriaMovResponse = ApiResponse<CategoriaMovData>;
