import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', redirectTo: 'books', pathMatch: 'full' },
  {
    path: 'books',
    loadComponent: () => import('./pages/books/books').then((m) => m.Books),
  },
  {
    path: 'store',
    loadComponent: () => import('./pages/store/store').then((m) => m.Store),
    data: { title: 'Tienda', headerIcon: 'pi-shopping-cart' },
  },
  { 
    path: 'backup', 
    loadComponent: () => import('./pages/backup/backup').then(m => m.Backup),
    data: {title: 'Respaldo', headerIcon: 'pi-database'}
  },
  {
    path: 'reader/:id',
    loadComponent: () =>
      import('./pages/book-reader/book-reader').then((m) => m.BookReader),
    data: { title: 'Lector' },
  },
];