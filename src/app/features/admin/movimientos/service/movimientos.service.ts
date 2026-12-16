import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { BaseHttpService } from '@app/shared/services/base-http.service';
import { map, Observable } from 'rxjs';
import {
  Movimiento,
  MovimientoData,
  MovimientoResponse,
} from '../dto/response/movimiento.response';
import { ApiResponse } from '@app/shared/response/api-response-ok';
import { CrearMovimientoDto } from '../dto/create-movimiento.dto';
import { EditarMovimientoDto } from '../dto/update-movimiento.dto';
import { CategoriaMovResponse } from '../dto/response/categoria.response';
import { CuentaMovResponse } from '../dto/response/cuentas.response';
import { DateService } from '@app/shared/services/date.service';
import { Workbook } from 'exceljs';
import * as fs from 'file-saver';
import { getDate } from '@app/shared/utils/getDate';
import { capitalizeFirstLetter } from '@app/shared/utils/capitalize';

export interface FiltrosMovimientos {
  texto?: string;
  cuentaId?: string;
  categoriaId?: string;
  tipo?: string;
  estado?: string;
}

export interface PaginacionMovimientos {
  page: number;
  limit: number;
}

export interface ResumenMensual {
  ingresosPagados: number;
  egresosPagados: number;
  neto: number;
  pendientesMes: number;
  transferenciasMes?: number;
  variacionPorcentual?: number;
}

export interface MovimientosMensuales {
  movimientos: Movimiento[];
  meta: MovimientoData['meta'];
  resumen: ResumenMensual;
}

export interface NuevoMovimiento {
  fecha: string;
  concepto: string;
  movimiento: number;
  tipo: string;
  categoria_id: string;
  cuenta_id: string;
  estado: string;
  nota?: string;
}

export interface NuevaTransferencia {
  cuentaOrigenId: string;
  cuentaDestinoId: string;
  importe: number;
  fecha: string;
  concepto?: string;
}

@Injectable({ providedIn: 'root' })
export class MovimientosService extends BaseHttpService {
  private readonly httpClient = inject(HttpClient);
  private dateService = inject(DateService);
  private workbook!: Workbook;

  getMovimientosMensuales(
    mes: string,
    paginacion: PaginacionMovimientos = { page: 1, limit: 10 },
    filtros: FiltrosMovimientos = {}
  ): Observable<MovimientosMensuales> {
    let params = new HttpParams()
      .set('mes', mes)
      .set('page', String(paginacion.page))
      .set('limit', String(paginacion.limit));

    if (filtros.texto) params = params.set('texto', filtros.texto);
    if (filtros.cuentaId) params = params.set('cuentaId', filtros.cuentaId);
    if (filtros.categoriaId) {
      params = params.set('categoriaId', filtros.categoriaId);
    }
    if (filtros.tipo) params = params.set('tipo', filtros.tipo);
    if (filtros.estado) params = params.set('estado', filtros.estado);

    return this.httpClient
      .get<ApiResponse<MovimientosMensuales>>(`${this.apiUrl}/movimientos`, {
        params,
      })
      .pipe(
        map(respuesta => ({
          movimientos: respuesta.data?.movimientos ?? [],
          meta: respuesta.data?.meta,
          resumen:
            respuesta.data?.resumen ??
            ({
              ingresosPagados: 0,
              egresosPagados: 0,
              neto: 0,
              pendientesMes: 0,
            } as ResumenMensual),
        }))
      );
  }

  getResumenMensual(mes: string): Observable<ResumenMensual> {
    return this.httpClient
      .get<ApiResponse<ResumenMensual> | ResumenMensual>(
        `${this.apiUrl}/movimientos/resumen`,
        { params: new HttpParams().set('mes', mes) }
      )
      .pipe(map(respuesta => (respuesta as ApiResponse<ResumenMensual>).data ?? (respuesta as ResumenMensual)));
  }

  crearMovimiento(body: NuevoMovimiento): Observable<ApiResponse<string>> {
    return this.httpClient.post<ApiResponse<string>>(
      `${this.apiUrl}/movimientos`,
      body
    );
  }

  editarMovimiento(
    id: string,
    body: Partial<NuevoMovimiento>
  ): Observable<ApiResponse<string>> {
    return this.httpClient.put<ApiResponse<string>>(
      `${this.apiUrl}/movimientos/${id}`,
      body
    );
  }

  eliminarMovimiento(id: string): Observable<ApiResponse<string>> {
    return this.httpClient.delete<ApiResponse<string>>(
      `${this.apiUrl}/movimientos/${id}`
    );
  }

  marcarComoPagado(id: string): Observable<ApiResponse<string>> {
    return this.httpClient.patch<ApiResponse<string>>(
      `${this.apiUrl}/movimientos/${id}`,
      { estado: 'pagado' }
    );
  }

  crearTransferencia(
    body: NuevaTransferencia
  ): Observable<ApiResponse<string>> {
    return this.httpClient.post<ApiResponse<string>>(
      `${this.apiUrl}/transferencias`,
      body
    );
  }

  getMovements(page: number, limit: number): Observable<MovimientoData> {
    return this.http
      .get<MovimientoResponse>(
        `${this.apiUrl}/movimientos?page=${page}&limit=${limit}`
      )
      .pipe(
        map(({ data: { movimientos, meta } }: MovimientoResponse) => {
          const movimientosResp = movimientos.map((movimiento: Movimiento) => ({
            ...movimiento,
            fecha: new Date(movimiento.fecha),
          }));

          return {
            movimientos: movimientosResp,
            meta: meta,
          };
        })
      );
  }

  private buildListParams(options?: {
    q?: string;
    page?: number;
    limit?: number;
  }): HttpParams {
    const page = Math.min(25, Math.max(1, Math.trunc(options?.page ?? 1)));
    const limit = Math.min(50, Math.max(1, Math.trunc(options?.limit ?? 50)));
    let params = new HttpParams()
      .set('page', String(page))
      .set('limit', String(limit));

    const q = options?.q?.trim().slice(0, 100);
    if (q) {
      params = params.set('q', q);
    }
    return params;
  }

  getAllAccounts(options?: {
    q?: string;
    page?: number;
    limit?: number;
  }): Observable<CuentaMovResponse> {
    return this.http.get<CuentaMovResponse>(`${this.apiUrl}/cuentas`, {
      params: this.buildListParams(options),
    });
  }

  getAllCategories(options?: {
    q?: string;
    page?: number;
    limit?: number;
  }): Observable<CategoriaMovResponse> {
    return this.http.get<CategoriaMovResponse>(`${this.apiUrl}/categorias`, {
      params: this.buildListParams(options),
    });
  }

  getMovement(id: string): Observable<ApiResponse<Movimiento>> {
    return this.http.get<ApiResponse<Movimiento>>(
      `${this.apiUrl}/movimientos/${id}`
    );
  }

  createMovement(body: CrearMovimientoDto): Observable<ApiResponse<string>> {
    return this.http.post<ApiResponse<string>>(
      `${this.apiUrl}/movimientos`,
      body
    );
  }

  updateMovement(
    id: string,
    body: EditarMovimientoDto
  ): Observable<ApiResponse<string>> {
    return this.http.put<ApiResponse<string>>(
      `${this.apiUrl}/movimientos/${id}`,
      body
    );
  }

  deleteMovement(id: string): Observable<ApiResponse<string>> {
    return this.http.delete<ApiResponse<string>>(
      `${this.apiUrl}/movimientos/${id}`
    );
  }

  downloadExcel(
    nameSheet: string,
    title: string,
    movimientos: Movimiento[]
  ): void {
    this.workbook = new Workbook();

    this.workbook.creator = 'Fabrizio Dev';
    this.workbook.lastModifiedBy = 'Fabrizio Ferroni';
    this.workbook.created = new Date();
    this.workbook.modified = new Date();
    this.workbook.lastPrinted = new Date();
    this.workbook.company = 'Fabrizio Dev';
    this.workbook.title = title;
    this.workbook.manager = 'Fabrizio Dev';
    this.workbook.subject = `Reporte de todos los ${nameSheet}`;

    this.createDoc(nameSheet, title, movimientos);

    this.workbook.xlsx.writeBuffer().then(file => {
      const blob = new Blob([file]);
      fs.saveAs(blob, `movimientos_${getDate()}.xlsx`);
    });
  }

  private createDoc(
    nameSheet: string,
    title: string,
    movimientos: Movimiento[]
  ): void {
    const sheet = this.workbook.addWorksheet(nameSheet);
    sheet.getColumn('A').width = 50;
    sheet.getColumn('B').width = 15;
    sheet.getColumn('C').width = 20;
    sheet.getColumn('D').width = 21;
    sheet.getColumn('E').width = 21;
    sheet.getColumn('F').width = 25;
    sheet.getColumn('G').width = 25;

    sheet.columns.forEach(c => {
      c.alignment = {
        vertical: 'middle',
        horizontal: 'left',
        wrapText: true,
        shrinkToFit: true,
      };
    });

    const nombresArray = [
      'Concepto',
      '¿Cobrado? / ¿Pagado?',
      'Tipo',
      'Movimiento',
      'Fecha',
      'Categoria',
      'Cuenta',
    ];

    const cabeceraRow = sheet.getRow(1);
    cabeceraRow.values = nombresArray;
    cabeceraRow.font = { bold: true, size: 12 };

    cabeceraRow.eachCell(cell => {
      cell.border = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' },
      };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: '538DD5' },
      };
      cell.font = { color: { argb: 'FFFFFF' }, bold: true };
    });

    const rowsToInsert = sheet.getRows(2, movimientos.length)!;

    for (let i = 0; i < rowsToInsert.length; i++) {
      const itemData = movimientos[i];
      const row = rowsToInsert[i];
      row.values = [
        itemData.concepto ? capitalizeFirstLetter(itemData.concepto) : '-',
        itemData.estado ? (itemData.estado === 0 ? 'No' : 'Si') : 'No',
        itemData.tipo ? itemData.tipo : '-',
        itemData.movimiento ? itemData.movimiento : '0',
        itemData.fecha
          ? this.dateService.formatDatabaseDateD(itemData.fecha, 'dd/MM/yyyy')
          : '-',
        itemData.categoria.nombre ? itemData.categoria.nombre : '-',
        itemData.cuenta.nombre ? itemData.cuenta.nombre : '-',
      ];
      row.eachCell(cell => {
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' },
        };
      });
    }
  }
}
