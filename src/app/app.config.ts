import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { initBackButton } from './core/native';
import { routes } from './app.routes';
import { FoodsService } from './core/foods.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    // the food base (3.9 MB) loads after the first screen is drawn; lookups refresh when it is in
    provideAppInitializer(() => {
      void inject(FoodsService).load();
      initBackButton(inject(Router));
    }),
  ],
};
