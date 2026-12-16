import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import {
  PaginatedSelectPage,
  PaginatedSelectQuery,
  SearchablePaginatedSelectComponent,
} from './searchable-paginated-select.component';

describe('SearchablePaginatedSelectComponent (TDD)', () => {
  let component: SearchablePaginatedSelectComponent;
  let fixture: ComponentFixture<SearchablePaginatedSelectComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SearchablePaginatedSelectComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(SearchablePaginatedSelectComponent);
    component = fixture.componentInstance;
    component.pageSize = 20;
    component.debounceMs = 300;
  });

  it('aplica debounce de 300ms al escribir, reinicia a page=1 y reemplaza la lista', fakeAsync(() => {
    const calls: PaginatedSelectQuery[] = [];
    component.fetchPage = (params) => {
      calls.push(params);
      if (params.q === 'visa') {
        return of({
          items: [{ id: '2', label: 'Visa Oro' }],
          hasNextPage: false,
        });
      }
      return of({
        items: [{ id: '1', label: 'Efectivo' }],
        hasNextPage: true,
      });
    };

    fixture.detectChanges();
    component.toggleOpen();
    tick();
    expect(calls.length).toBe(1);
    expect(component.items.map(i => i.label)).toEqual(['Efectivo']);

    component.onSearchInput('v');
    tick(100);
    component.onSearchInput('vi');
    tick(100);
    component.onSearchInput('visa');
    tick(299);
    expect(calls.length).toBe(1);

    tick(1);
    expect(calls.length).toBe(2);
    expect(calls[1]).toEqual({ q: 'visa', page: 1, limit: 20 });
    expect(component.items.map(i => i.label)).toEqual(['Visa Oro']);
  }));

  it('carga la siguiente página al hacer scroll cuando hasNextPage=true y no pide más cuando hasNextPage=false', fakeAsync(() => {
    const calls: PaginatedSelectQuery[] = [];
    component.fetchPage = (params) => {
      calls.push(params);
      if (params.page === 1) {
        return of({
          items: [{ id: '1', label: 'Cuenta 1' }],
          hasNextPage: true,
        });
      }
      return of({
        items: [{ id: '2', label: 'Cuenta 2' }],
        hasNextPage: false,
      });
    };

    fixture.detectChanges();
    component.toggleOpen();
    tick();
    expect(component.items.length).toBe(1);

    const mockScrollEvent = {
      target: { scrollTop: 180, clientHeight: 120, scrollHeight: 300 },
    } as unknown as Event;

    component.onListScroll(mockScrollEvent);
    tick();
    expect(calls.length).toBe(2);
    expect(calls[1]).toEqual({ q: '', page: 2, limit: 20 });
    expect(component.items.map(i => i.label)).toEqual(['Cuenta 1', 'Cuenta 2']);

    // hasNextPage ahora es false: otro scroll no debe disparar más peticiones
    component.onListScroll(mockScrollEvent);
    tick();
    expect(calls.length).toBe(2);
  }));

  it('muestra estado de carga y "Sin resultados" cuando la respuesta llega vacía', fakeAsync(() => {
    const pending$ = new Subject<PaginatedSelectPage>();
    component.fetchPage = () => pending$.asObservable();

    fixture.detectChanges();
    component.toggleOpen();
    fixture.detectChanges();

    expect(component.loading).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Cargando...');

    pending$.next({ items: [], hasNextPage: false });
    pending$.complete();
    tick();
    fixture.detectChanges();

    expect(component.loading).toBeFalse();
    expect(fixture.nativeElement.textContent).toContain('Sin resultados');
  }));

  it('descarta respuestas viejas de búsquedas anteriores para no pisar la búsqueda actual', fakeAsync(() => {
    const firstSearch$ = new Subject<PaginatedSelectPage>();
    const secondSearch$ = new Subject<PaginatedSelectPage>();

    component.fetchPage = (params) => {
      if (params.q === 'primera') return firstSearch$.asObservable();
      if (params.q === 'segunda') return secondSearch$.asObservable();
      return of({ items: [], hasNextPage: false });
    };

    fixture.detectChanges();
    component.toggleOpen();
    tick();

    component.onSearchInput('primera');
    tick(300);

    component.onSearchInput('segunda');
    tick(300);

    // Responde primero la segunda búsqueda
    secondSearch$.next({
      items: [{ id: '2', label: 'Resultado Segunda' }],
      hasNextPage: false,
    });
    secondSearch$.complete();
    tick();

    // Luego llega tarde la primera búsqueda: NO debe pisar la actual
    firstSearch$.next({
      items: [{ id: '1', label: 'Resultado Primera (viejo)' }],
      hasNextPage: true,
    });
    firstSearch$.complete();
    tick();

    expect(component.items.map(i => i.label)).toEqual(['Resultado Segunda']);
    expect(component.hasNextPage).toBeFalse();
  }));
});
