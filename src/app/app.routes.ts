import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./pages/login/login').then(m => m.Login)
  },
  {
    path: 'register',
    loadComponent: () => import('./pages/register/register').then(m => m.Register)
  },
  {
    path: 'stock-items',
    loadComponent: () => import('./pages/stock-items/stock-items').then(m => m.StockItems),
    canActivate: [authGuard]
  },
  {
    path: 'map-editor',
    loadComponent: () => import('./pages/map-editor/map-editor').then(m => m.MapEditor),
    canActivate: [authGuard]
  },
  {
    path: '',
    redirectTo: 'stock-items',
    pathMatch: 'full'
  },
  {
    path: '**',
    redirectTo: 'stock-items'
  }
];
