/* eslint-disable @typescript-eslint/no-explicit-any */
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MovimientosService } from './movimientos.service';
import { DateService } from '@app/shared/services/date.service';

describe('MovimientosService (contratos API v1)', () => {
  let service: MovimientosService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        MovimientosService,
        { provide: DateService, useValue: {} },
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(MovimientosService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lista movimientos por mes con filtros y paginación en servidor (FR-04)', () => {
    service.getMovimientosMensuales('2026-12', { page: 2, limit: 10 }, { texto: 'alqui', cuentaId: 'c1', categoriaId: 'cat1', tipo: 'Egreso', estado: 'pagado' }).subscribe();
    const req = http.expectOne(r => r.url.includes('/movimientos') && r.params.get('mes') === '2026-12');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('limit')).toBe('10');
    expect(req.request.params.get('texto')).toBe('alqui');
    expect(req.request.params.get('cuentaId')).toBe('c1');
    expect(req.request.params.get('categoriaId')).toBe('cat1');
    expect(req.request.params.get('tipo')).toBe('Egreso');
    expect(req.request.params.get('estado')).toBe('pagado');
    req.flush({ data: { movimientos: [], meta: { page: 2, limit: 10, totalItems: 0 }, resumen: { ingresosPagados: 0, egresosPagados: 0, neto: 0, pendientesMes: 0 } } });
  });

  it('crea movimiento con importe positivo y estado (FR-03)', () => {
    service.crearMovimiento({ tipo: 'Egreso', estado: 'pagado', fecha: '2026-12-05', concepto: 'Super', movimiento: 100, cuenta_id: 'cta1', categoria_id: 'cat1' } as any).subscribe();
    const req = http.expectOne(r => r.url.includes('/movimientos') && r.method === 'POST');
    expect(req.request.body.movimiento).toBe(100);
    expect(req.request.body.estado).toBe('pagado');
    req.flush({ status_code: 201, data: 'ok' });
  });

  it('marca pendiente como pagado (AC-03.2)', () => {
    service.marcarComoPagado('m2').subscribe();
    const req = http.expectOne(r => r.url.includes('/movimientos/m2') && (r.method === 'PATCH' || r.method === 'PUT'));
    expect(req.request.body).toEqual(jasmine.objectContaining({ estado: 'pagado' }));
    req.flush({ status_code: 200, data: 'ok' });
  });

  it('crea transferencia entre cuentas propias (FR-05)', () => {
    (service as any).crearTransferencia({ cuentaOrigenId: 'a', cuentaDestinoId: 'b', importe: 300, fecha: '2026-12-05', concepto: 'Ahorro' }).subscribe();
    const req = http.expectOne(r => r.url.includes('/transferencias') && r.method === 'POST');
    expect(req.request.body.cuentaOrigenId).toBe('a');
    expect(req.request.body.cuentaDestinoId).toBe('b');
    expect(req.request.body.importe).toBe(300);
    req.flush({ status_code: 201, data: 'ok' });
  });

  it('lista cuentas usando GET /cuentas (sin /listar) con q, page y limit <= 50', () => {
    service.getAllAccounts({ q: 'banco', page: 2, limit: 20 }).subscribe();
    const req = http.expectOne(r => r.url === `${service.apiUrl}/cuentas`);
    expect(req.request.method).toBe('GET');
    expect(req.request.url).not.toContain('/listar');
    expect(req.request.params.get('q')).toBe('banco');
    expect(req.request.params.get('page')).toBe('2');
    const limit = Number(req.request.params.get('limit'));
    expect(limit).toBe(20);
    expect(limit).toBeLessThanOrEqual(50);
    req.flush({ status_code: 200, message: 'ok', data: { cuentas: [], meta: { itemsPerPage: 20, totalItems: 0, currentPage: 2, totalPages: 1, hasNextPage: false, hasPreviousPage: true } } });
  });

  it('lista cuentas por defecto con page=1 y limit=50 (nunca > 50)', () => {
    service.getAllAccounts().subscribe();
    const req = http.expectOne(r => r.url === `${service.apiUrl}/cuentas`);
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('limit')).toBe('50');
    expect(req.request.params.has('q')).toBeFalse();
    req.flush({ status_code: 200, message: 'ok', data: { cuentas: [] } });
  });

  it('lista categorías usando GET /categorias (sin /listar) con q, page y limit <= 50', () => {
    service.getAllCategories({ q: 'comida', page: 3, limit: 25 }).subscribe();
    const req = http.expectOne(r => r.url === `${service.apiUrl}/categorias`);
    expect(req.request.method).toBe('GET');
    expect(req.request.url).not.toContain('/listar');
    expect(req.request.params.get('q')).toBe('comida');
    expect(req.request.params.get('page')).toBe('3');
    const limit = Number(req.request.params.get('limit'));
    expect(limit).toBe(25);
    expect(limit).toBeLessThanOrEqual(50);
    req.flush({ status_code: 200, message: 'ok', data: { categorias: [], meta: { itemsPerPage: 25, totalItems: 0, currentPage: 3, totalPages: 1, hasNextPage: false, hasPreviousPage: true } } });
  });

  it('lista categorías por defecto con page=1 y limit=50 (nunca > 50)', () => {
    service.getAllCategories().subscribe();
    const req = http.expectOne(r => r.url === `${service.apiUrl}/categorias`);
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('limit')).toBe('50');
    expect(req.request.params.has('q')).toBeFalse();
    req.flush({ status_code: 200, message: 'ok', data: { categorias: [] } });
  });
});
