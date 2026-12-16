import { CommonModule } from '@angular/common';
import {
  Component,
  EventEmitter,
  forwardRef,
  Input,
  OnDestroy,
  OnInit,
  Output,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  Observable,
  of,
  Subject,
  Subscription,
  switchMap,
} from 'rxjs';

export interface PaginatedSelectOption {
  id: string;
  label: string;
}

export interface PaginatedSelectQuery {
  q: string;
  page: number;
  limit: number;
}

export interface PaginatedSelectPage {
  items: PaginatedSelectOption[];
  hasNextPage: boolean;
}

@Component({
  selector: 'app-searchable-paginated-select',
  standalone: true,
  imports: [CommonModule],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => SearchablePaginatedSelectComponent),
      multi: true,
    },
  ],
  template: `
    <div class="relative w-full">
      <button
        type="button"
        [id]="inputId"
        [disabled]="disabled"
        (click)="toggleOpen()"
        class="p-inputtext p-component w-full text-left flex items-center justify-between cursor-pointer"
        [attr.aria-expanded]="open">
        <span class="truncate">{{ selectedLabel || placeholder }}</span>
        <i class="pi pi-angle-down ml-2 text-sm" aria-hidden="true"></i>
      </button>

      <div
        *ngIf="open"
        class="absolute left-0 right-0 mt-1 bg-white border border-gray-300 rounded shadow-lg z-50">
        <div class="p-2 border-b border-gray-200">
          <input
            type="text"
            class="p-inputtext p-component w-full text-sm"
            [placeholder]="searchPlaceholder"
            [value]="searchTerm"
            maxlength="100"
            (input)="onSearchInput($any($event.target).value)"
            autocomplete="off" />
        </div>

        <ul
          role="listbox"
          class="max-h-56 overflow-y-auto m-0 p-1 list-none"
          (scroll)="onListScroll($event)">
          <li
            *ngFor="let item of items; trackBy: trackById"
            role="option"
            tabindex="0"
            [attr.aria-selected]="item.id === selectedValue"
            (click)="selectItem(item)"
            (keydown.enter)="selectItem(item)"
            class="px-3 py-2 text-sm cursor-pointer rounded hover:bg-gray-100"
            [class.font-semibold]="item.id === selectedValue">
            {{ item.label }}
          </li>

          <li
            *ngIf="loading || loadingMore"
            class="px-3 py-2 text-sm text-gray-500 text-center">
            {{ loadingMessage }}
          </li>

          <li
            *ngIf="!loading && !loadingMore && items.length === 0"
            class="px-3 py-2 text-sm text-gray-500 text-center">
            {{ emptyMessage }}
          </li>
        </ul>
      </div>
    </div>
  `,
})
export class SearchablePaginatedSelectComponent
  implements ControlValueAccessor, OnInit, OnDestroy
{
  @Input() inputId = '';
  @Input() placeholder = 'Seleccionar...';
  @Input() searchPlaceholder = 'Buscar...';
  @Input() emptyMessage = 'Sin resultados';
  @Input() loadingMessage = 'Cargando...';
  @Input() pageSize = 20;
  @Input() debounceMs = 300;
  @Input() fetchPage!: (
    params: PaginatedSelectQuery
  ) => Observable<PaginatedSelectPage>;
  @Output() selectionChange = new EventEmitter<string | null>();

  open = false;
  disabled = false;
  loading = false;
  loadingMore = false;
  items: PaginatedSelectOption[] = [];
  searchTerm = '';
  currentPage = 1;
  hasNextPage = false;
  selectedValue: string | null = null;
  selectedLabel = '';

  private readonly search$ = new Subject<string>();
  private readonly subs = new Subscription();
  private loadMoreSub?: Subscription;
  private requestVersion = 0;
  private initialized = false;

  private onChange: (value: string | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  ngOnInit(): void {
    const searchSub = this.search$
      .pipe(
        debounceTime(this.debounceMs),
        distinctUntilChanged(),
        switchMap((term) => {
          this.loadMoreSub?.unsubscribe();
          this.loadingMore = false;
          this.requestVersion += 1;
          const version = this.requestVersion;
          this.currentPage = 1;
          this.hasNextPage = false;
          this.loading = true;

          return this.fetchPage({
            q: term,
            page: 1,
            limit: this.effectiveLimit,
          }).pipe(
            catchError(() => of({ items: [], hasNextPage: false })),
            switchMap((page) => of({ page, version }))
          );
        })
      )
      .subscribe(({ page, version }) => {
        if (version !== this.requestVersion) {
          return;
        }
        this.items = page.items;
        this.hasNextPage = page.hasNextPage;
        this.loading = false;
        this.syncSelectedLabel();
      });

    this.subs.add(searchSub);
  }

  ngOnDestroy(): void {
    this.loadMoreSub?.unsubscribe();
    this.subs.unsubscribe();
  }

  get effectiveLimit(): number {
    return Math.min(50, Math.max(1, Math.trunc(this.pageSize || 20)));
  }

  toggleOpen(): void {
    if (this.disabled) return;
    this.open = !this.open;
    if (this.open && !this.initialized) {
      this.initialized = true;
      this.loadFirstPage('');
    }
    if (!this.open) {
      this.onTouched();
    }
  }

  onSearchInput(value: string): void {
    this.searchTerm = value.slice(0, 100);
    this.search$.next(this.searchTerm);
  }

  onListScroll(event: Event): void {
    if (!this.hasNextPage || this.loading || this.loadingMore) {
      return;
    }
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const nearBottom =
      target.scrollTop + target.clientHeight >= target.scrollHeight - 24;
    if (!nearBottom) return;

    const nextPage = this.currentPage + 1;
    const version = this.requestVersion;
    this.loadingMore = true;

    this.loadMoreSub?.unsubscribe();
    this.loadMoreSub = this.fetchPage({
      q: this.searchTerm,
      page: nextPage,
      limit: this.effectiveLimit,
    })
      .pipe(catchError(() => of({ items: [], hasNextPage: false })))
      .subscribe((page) => {
        if (version !== this.requestVersion) {
          return;
        }
        this.items = [...this.items, ...page.items];
        this.currentPage = nextPage;
        this.hasNextPage = page.hasNextPage;
        this.loadingMore = false;
        this.syncSelectedLabel();
      });
  }

  selectItem(item: PaginatedSelectOption): void {
    this.selectedValue = item.id;
    this.selectedLabel = item.label;
    this.onChange(item.id);
    this.onTouched();
    this.selectionChange.emit(item.id);
    this.open = false;
  }

  trackById(_index: number, item: PaginatedSelectOption): string {
    return item.id;
  }

  writeValue(value: string | null): void {
    this.selectedValue = value ?? null;
    if (!this.selectedValue) {
      this.selectedLabel = '';
      return;
    }
    this.syncSelectedLabel();
  }

  registerOnChange(fn: (value: string | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled = isDisabled;
  }

  private loadFirstPage(term: string): void {
    this.loadMoreSub?.unsubscribe();
    this.loadingMore = false;
    this.requestVersion += 1;
    const version = this.requestVersion;
    this.currentPage = 1;
    this.hasNextPage = false;
    this.loading = true;

    this.loadMoreSub = this.fetchPage({
      q: term,
      page: 1,
      limit: this.effectiveLimit,
    })
      .pipe(catchError(() => of({ items: [], hasNextPage: false })))
      .subscribe((page) => {
        if (version !== this.requestVersion) {
          return;
        }
        this.items = page.items;
        this.hasNextPage = page.hasNextPage;
        this.loading = false;
        this.syncSelectedLabel();
      });
  }

  private syncSelectedLabel(): void {
    if (!this.selectedValue) return;
    const found = this.items.find((i) => i.id === this.selectedValue);
    if (found) {
      this.selectedLabel = found.label;
    }
  }
}
